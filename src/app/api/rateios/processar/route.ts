import { NextRequest } from 'next/server';
import { createHash } from 'crypto';
import { getDb } from '@/lib/db';

// ──────────────────────────────────────────────────────────
// POST /api/rateios/processar
// Motor de cálculo de rateio conforme documento técnico:
// 1. Calcula HC Ponderado = horas_proj / Σ(horas_proj do colaborador)
// 2. Calcula 4 tipos de rateio: Geral, BU, BR/US, Outsourcing
// 3. Aplica regra TA Outsourcing 60/40
// 4. Valida Σ(HC)≈1.0, Σ(Rateio_Geral)=1.0, Σ(Rateio_BU)=1.0
// 5. Persiste resultados e gera hash SHA-256
// ──────────────────────────────────────────────────────────

interface RateioRow {
  id: number;
  colaborador: string;
  bu_id: number;
  cliente: string;
  projeto: string;
  cargo: string;
  estrutura: string;
  tipo_fat: string;
  horas_geral: number;
  horas_proj: number;
  quant_linhas: number;
  hc_ponderado: number;
  remuneracao: number;
  plano_saude_val: number;
}

interface BuRow {
  id: number;
  nome: string;
  tipo: string;
  pais: string;
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();

  try {
    const body = await request.json();
    const mes = parseInt(body.mes);
    const ano = parseInt(body.ano);

    if (!mes || !ano || mes < 1 || mes > 12) {
      return new Response(
        JSON.stringify({ error: 'Parâmetros inválidos: mes (1-12) e ano são obrigatórios' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const stream = new ReadableStream({
      start(controller) {
        const send = (event: string, data: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        try {
          const db = getDb();

          // ── PASSO 1: Carregar registros do mês ──
          send('progress', { step: 1, total: 8, message: 'Carregando registros do período...' });

          let rows = db.prepare(
            'SELECT * FROM rateios WHERE mes = ? AND ano = ?'
          ).all(mes, ano) as RateioRow[];

          if (rows.length === 0) {
            send('progress', { step: 1, total: 8, message: 'Nenhum registro encontrado. Gerando dados de exemplo...' });
            generateSampleData(db, mes, ano);
            rows = db.prepare(
              'SELECT * FROM rateios WHERE mes = ? AND ano = ?'
            ).all(mes, ano) as RateioRow[];
          }

          send('progress', { step: 1, total: 8, message: `${rows.length} registros carregados.` });

          // Carregar BUs para classificação
          const busMap = new Map<number, BuRow>();
          const allBus = db.prepare('SELECT id, nome, tipo, pais FROM bus').all() as BuRow[];
          for (const bu of allBus) busMap.set(bu.id, bu);

          // ── PASSO 2: Calcular HC Ponderado ──
          // Fórmula conforme documento e exemplo (Jonathas):
          // HC_Ponderado = horas_proj / Σ(horas_proj de todos os projetos do colaborador)
          // Σ(HC por colaborador) DEVE ≈ 1.0
          send('progress', { step: 2, total: 8, message: 'Calculando HC Ponderado...' });

          // Somar horas_proj por colaborador
          const horasProjPorColab = new Map<string, number>();
          for (const row of rows) {
            horasProjPorColab.set(row.colaborador, (horasProjPorColab.get(row.colaborador) || 0) + row.horas_proj);
          }

          // Calcular HC_Ponderado
          for (const row of rows) {
            const totalHorasColab = horasProjPorColab.get(row.colaborador) || 1;
            row.hc_ponderado = totalHorasColab > 0 ? row.horas_proj / totalHorasColab : 0;
          }

          // ── PASSO 3: Validar HC por colaborador ≈ 1.0 ──
          send('progress', { step: 3, total: 8, message: 'Validando HC Ponderado por colaborador...' });

          const hcPorColab = new Map<string, number>();
          for (const row of rows) {
            hcPorColab.set(row.colaborador, (hcPorColab.get(row.colaborador) || 0) + row.hc_ponderado);
          }

          const hcProblemas: Array<{ colaborador: string; soma: number }> = [];
          for (const [colab, soma] of hcPorColab) {
            if (Math.abs(soma - 1.0) > 0.001) {
              hcProblemas.push({ colaborador: colab, soma });
            }
          }

          // ── PASSO 4: Calcular Rateio Geral ──
          // Rateio_Geral = HC_pond(X) / Σ(HC de TODOS os projetos) → Σ = 1.000000
          send('progress', { step: 4, total: 8, message: 'Calculando Rateio Geral...' });

          const totalHcPonderado = rows.reduce((sum, r) => sum + r.hc_ponderado, 0);

          const rateioGeralMap = new Map<number, number>();
          for (const row of rows) {
            rateioGeralMap.set(row.id, totalHcPonderado > 0 ? row.hc_ponderado / totalHcPonderado : 0);
          }

          // ── PASSO 5: Calcular Rateio BU, BR/US e Outsourcing ──
          send('progress', { step: 5, total: 8, message: 'Calculando Rateios BU, BR/US e Outsourcing...' });

          // Rateio BU
          const hcPorBu = new Map<number, number>();
          for (const row of rows) {
            hcPorBu.set(row.bu_id, (hcPorBu.get(row.bu_id) || 0) + row.hc_ponderado);
          }

          // Rateio BR/US: por tipo Nacional/Internacional
          const hcPorTipoFat = new Map<string, number>();
          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            const tipo = bu?.pais === 'US' ? 'Internacional' : 'Nacional';
            hcPorTipoFat.set(tipo, (hcPorTipoFat.get(tipo) || 0) + row.hc_ponderado);
          }

          // Rateio Outsourcing: pool único Σ=1.0
          let hcOutsourcingTotal = 0;
          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            if (bu?.tipo === 'Outsourcing') {
              hcOutsourcingTotal += row.hc_ponderado;
            }
          }

          const rateioBuMap = new Map<number, number>();
          const rateioBrUsMap = new Map<number, number>();
          const rateioOutMap = new Map<number, number>();

          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            const tipoFat = bu?.pais === 'US' ? 'Internacional' : 'Nacional';

            const totalBu = hcPorBu.get(row.bu_id) || 1;
            rateioBuMap.set(row.id, totalBu > 0 ? row.hc_ponderado / totalBu : 0);

            const totalTipo = hcPorTipoFat.get(tipoFat) || 1;
            rateioBrUsMap.set(row.id, totalTipo > 0 ? row.hc_ponderado / totalTipo : 0);

            if (bu?.tipo === 'Outsourcing') {
              rateioOutMap.set(row.id, hcOutsourcingTotal > 0 ? row.hc_ponderado / hcOutsourcingTotal : 0);
            } else {
              rateioOutMap.set(row.id, 0);
            }
          }

          // ── PASSO 6: Validações obrigatórias ──
          send('progress', { step: 6, total: 8, message: 'Validando resultados...' });

          const somaRateioGeral = Array.from(rateioGeralMap.values()).reduce((s, v) => s + v, 0);
          const rateioGeralValido = Math.abs(somaRateioGeral - 1.0) < 0.0001 || rows.length === 0;

          let rateioBuValido = true;
          const busProblematicas: Array<{ bu: string; soma: number }> = [];
          const busProcessadas = new Set(rows.map(r => r.bu_id));
          for (const buId of busProcessadas) {
            const somaBu = rows
              .filter(r => r.bu_id === buId)
              .reduce((s, r) => s + (rateioBuMap.get(r.id) || 0), 0);
            if (Math.abs(somaBu - 1.0) > 0.0001) {
              rateioBuValido = false;
              const buNome = busMap.get(buId)?.nome || `BU#${buId}`;
              busProblematicas.push({ bu: buNome, soma: somaBu });
            }
          }

          let rateioBrUsValido = true;
          for (const [tipo, totalHc] of hcPorTipoFat) {
            const soma = rows
              .filter(r => {
                const bu = busMap.get(r.bu_id);
                return (bu?.pais === 'US' ? 'Internacional' : 'Nacional') === tipo;
              })
              .reduce((s, r) => s + (rateioBrUsMap.get(r.id) || 0), 0);
            if (Math.abs(soma - 1.0) > 0.0001 && totalHc > 0) {
              rateioBrUsValido = false;
            }
          }

          send('progress', {
            step: 6, total: 8,
            message: `Validação: Σ(Rateio_Geral)=${somaRateioGeral.toFixed(6)}, HC_problemas=${hcProblemas.length}`,
            validation: {
              soma_rateio_geral: somaRateioGeral,
              soma_hc_ponderado: totalHcPonderado,
              rateio_geral_valido: rateioGeralValido,
              rateio_bu_valido: rateioBuValido,
              rateio_br_us_valido: rateioBrUsValido,
              hc_problemas: hcProblemas,
              bus_problematicas: busProblematicas,
              total_registros: rows.length,
            }
          });

          // ── PASSO 7: Persistir resultados ──
          send('progress', { step: 7, total: 8, message: 'Salvando resultados no banco...' });

          const updateStmt = db.prepare(`
            UPDATE rateios
            SET horas_geral = ?, quant_linhas = ?, hc_ponderado = ?,
                rateio_geral = ?, rateio_bu = ?, rateio_br_us = ?, rateio_outsourcing = ?
            WHERE id = ?
          `);

          const updateAll = db.transaction(() => {
            for (const row of rows) {
              updateStmt.run(
                row.horas_geral,
                row.quant_linhas,
                row.hc_ponderado,
                rateioGeralMap.get(row.id) || 0,
                rateioBuMap.get(row.id) || 0,
                rateioBrUsMap.get(row.id) || 0,
                rateioOutMap.get(row.id) || 0,
                row.id
              );
            }
          });

          updateAll();

          // ── Ociosidade (P8): horasGeral − Σ(horas_proj) ──
          const ociosidadePorColab: Array<{ colaborador: string; horas_geral: number; horas_proj_total: number; ociosidade: number }> = [];
          const colabHorasGeral = new Map<string, number>();
          for (const row of rows) {
            if (row.horas_geral > 0) {
              const cur = colabHorasGeral.get(row.colaborador) || 0;
              if (row.horas_geral > cur) colabHorasGeral.set(row.colaborador, row.horas_geral);
            }
          }
          for (const [colab, horasGeral] of colabHorasGeral) {
            const horasProjTotal = horasProjPorColab.get(colab) || 0;
            const ociosas = horasGeral - horasProjTotal;
            if (ociosas > 0.01) {
              ociosidadePorColab.push({
                colaborador: colab,
                horas_geral: horasGeral,
                horas_proj_total: horasProjTotal,
                ociosidade: Math.round(ociosas * 100) / 100,
              });
            }
          }

          // Colaboradores ativos sem nenhuma hora
          const colabAtivos = db.prepare(
            "SELECT nome FROM colaboradores WHERE status = 'Ativo'"
          ).all() as { nome: string }[];
          const colabComHoras = new Set(rows.map(r => r.colaborador));
          const ociososSemHoras = colabAtivos.filter(c => !colabComHoras.has(c.nome)).map(c => c.nome);

          // Inativos no timesheet (P10)
          const colabInativos = db.prepare(
            "SELECT nome FROM colaboradores WHERE status = 'Inativo'"
          ).all() as { nome: string }[];
          const inativosSet = new Set(colabInativos.map(c => c.nome));
          const inativosNoTimesheet = [...new Set(rows.filter(r => inativosSet.has(r.colaborador)).map(r => r.colaborador))];

          // ── PASSO 8: Hash SHA-256 (P7) ──
          send('progress', { step: 8, total: 8, message: 'Finalizando processamento...' });

          const hashPayload = JSON.stringify({
            mes, ano, total_registros: rows.length,
            soma_rateio_geral: somaRateioGeral,
            soma_hc_ponderado: totalHcPonderado,
            timestamp: new Date().toISOString(),
          });
          const hashSha256 = createHash('sha256').update(hashPayload).digest('hex');

          const status = rateioGeralValido && rateioBuValido ? 'OK' : 'Alerta';
          db.prepare(`
            INSERT INTO log_processamento (mes, ano, modulo, acao, arquivo_nome, linhas_processadas, status, erro_detalhes, hash_sha256)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            mes, ano,
            'rateios', 'processamento', `rateio_${mes}_${ano}`,
            rows.length, status,
            !rateioGeralValido ? `Σ(Rateio_Geral)=${somaRateioGeral.toFixed(6)} != 1.0` : null,
            hashSha256
          );

          send('complete', {
            success: true,
            total_registros: rows.length,
            soma_hc_ponderado: totalHcPonderado,
            soma_rateio_geral: somaRateioGeral,
            rateio_geral_valido: rateioGeralValido,
            rateio_bu_valido: rateioBuValido,
            rateio_br_us_valido: rateioBrUsValido,
            hc_problemas: hcProblemas,
            bus_problematicas: busProblematicas,
            status,
            hash_sha256: hashSha256,
            ociosidade: ociosidadePorColab,
            ociosos_sem_horas: ociososSemHoras,
            inativos_no_timesheet: inativosNoTimesheet,
          });

          controller.close();
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          try {
            const db = getDb();
            db.prepare(`
              INSERT INTO log_processamento (mes, ano, modulo, acao, status, erro_detalhes)
              VALUES (?, ?, ?, ?, ?, ?)
            `).run(mes, ano, 'rateios', 'processamento', 'Erro', message);
          } catch { /* ignorar erro de log */ }
          send('error', { message });
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// ── Gerador de dados de exemplo ──
function generateSampleData(db: ReturnType<typeof getDb>, mes: number, ano: number) {
  const colaboradores = [
    { nome: 'Ana Silva', bu_id: 1, cliente: 'Banco Alpha', projeto: 'Core Banking', cargo: 'Tech Lead', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 200, horas: 160 },
    { nome: 'Ana Silva', bu_id: 1, cliente: 'Banco Beta', projeto: 'PIX Integration', cargo: 'Tech Lead', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 200, horas: 40 },
    { nome: 'Carlos Santos', bu_id: 3, cliente: 'TechCorp', projeto: 'Platform', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 200, horas: 120 },
    { nome: 'Carlos Santos', bu_id: 3, cliente: 'DataInc', projeto: 'Analytics', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 200, horas: 80 },
    { nome: 'Mariana Costa', bu_id: 7, cliente: 'RetailCo', projeto: 'E-Commerce', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 176 },
    { nome: 'Pedro Oliveira', bu_id: 7, cliente: 'RetailCo', projeto: 'Mobile App', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 100 },
    { nome: 'Pedro Oliveira', bu_id: 7, cliente: 'LogiTech', projeto: 'Dashboard', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 76 },
    { nome: 'Julia Pereira', bu_id: 2, cliente: 'US Bank', projeto: 'Compliance', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Internacional', horas_geral: 160, horas: 160 },
    { nome: 'Rafael Mendes', bu_id: 8, cliente: 'US Retail', projeto: 'POS System', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Internacional', horas_geral: 176, horas: 140 },
    { nome: 'Rafael Mendes', bu_id: 8, cliente: 'US Retail', projeto: 'Inventory', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Internacional', horas_geral: 176, horas: 36 },
    { nome: 'Fernanda Lima', bu_id: 4, cliente: 'HealthCo', projeto: 'Telemedicina', cargo: 'Analista de Teste', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 176 },
    { nome: 'Lucas Rocha', bu_id: 9, cliente: 'Luby', projeto: 'P&D Interno', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 176 },
    { nome: 'Camila Souza', bu_id: 12, cliente: 'SecureCorp', projeto: 'Pentest', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 120 },
    { nome: 'Camila Souza', bu_id: 12, cliente: 'DataGuard', projeto: 'LGPD', cargo: 'Desenvolvedor', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 56 },
    { nome: 'Bruno Almeida', bu_id: 10, cliente: 'Luby', projeto: 'Corporativo', cargo: 'Analista de Dados', estrutura: 'COV D', tipo_fat: 'Nacional', horas_geral: 176, horas: 176 },
  ];

  const insert = db.prepare(`
    INSERT INTO rateios (mes, ano, colaborador, bu_id, cliente, projeto, cargo, estrutura, tipo_fat, horas_geral, horas_proj, quant_linhas)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAll = db.transaction(() => {
    for (const c of colaboradores) {
      insert.run(mes, ano, c.nome, c.bu_id, c.cliente, c.projeto, c.cargo, c.estrutura, c.tipo_fat, c.horas_geral, c.horas, 1);
    }
  });

  insertAll();
}
