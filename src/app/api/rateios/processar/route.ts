import { NextRequest } from 'next/server';
import { createHash } from 'crypto';
import { getDb } from '@/lib/db';

// ──────────────────────────────────────────────────────────
// POST /api/rateios/processar
// Motor de cálculo de rateio: recebe { mes, ano } e processa
// todos os registros do período, retornando progresso via SSE.
// ──────────────────────────────────────────────────────────

interface RateioRow {
  id: number;
  colaborador: string;
  bu_id: number;
  cliente: string;
  projeto: string;
  horas_geral: number;
  horas_proj: number;
  quant_linhas: number;
  hc_ponderado: number;
}

interface BuRow {
  id: number;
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
          send('progress', { step: 1, total: 6, message: 'Carregando registros do período...' });

          let rows = db.prepare(
            'SELECT * FROM rateios WHERE mes = ? AND ano = ?'
          ).all(mes, ano) as RateioRow[];

          // Se não houver registros, gerar dados de exemplo para demonstração
          if (rows.length === 0) {
            send('progress', { step: 1, total: 6, message: 'Nenhum registro encontrado. Gerando dados de exemplo...' });
            generateSampleData(db, mes, ano);
            rows = db.prepare(
              'SELECT * FROM rateios WHERE mes = ? AND ano = ?'
            ).all(mes, ano) as RateioRow[];
          }

          send('progress', { step: 1, total: 6, message: `${rows.length} registros carregados.` });

          // Carregar BUs para classificação por tipo/país
          const busMap = new Map<number, BuRow>();
          const allBus = db.prepare('SELECT id, tipo, pais FROM bus').all() as BuRow[];
          for (const bu of allBus) busMap.set(bu.id, bu);

          // ── PASSO 2: Calcular quant_linhas por colaborador e HC_Ponderado ──
          // quant_linhas = quantas linhas de timesheet cada colaborador tem no mês
          // HC_Ponderado = (horas_proj / horas_geral) * quant_linhas
          send('progress', { step: 2, total: 6, message: 'Calculando HC Ponderado...' });

          // Contar linhas por colaborador no mês
          const linhasPorColab = new Map<string, number>();
          for (const row of rows) {
            linhasPorColab.set(row.colaborador, (linhasPorColab.get(row.colaborador) || 0) + 1);
          }

          // Calcular horas_geral como total de horas do colaborador no mês
          const horasGeralPorColab = new Map<string, number>();
          for (const row of rows) {
            horasGeralPorColab.set(row.colaborador, (horasGeralPorColab.get(row.colaborador) || 0) + row.horas_proj);
          }

          // Calcular HC_Ponderado para cada registro
          for (const row of rows) {
            const quantLinhas = linhasPorColab.get(row.colaborador) || 1;
            const horasGeral = horasGeralPorColab.get(row.colaborador) || row.horas_proj;

            // Atualizar horas_geral com o total real do colaborador
            row.horas_geral = horasGeral;
            row.quant_linhas = quantLinhas;

            // HC_Ponderado: representa a fração ponderada do headcount
            // Fórmula: (horas no projeto / horas totais do colaborador) * nro de linhas
            if (horasGeral > 0) {
              row.hc_ponderado = (row.horas_proj / horasGeral) * quantLinhas;
            } else {
              row.hc_ponderado = 0;
            }
          }

          // ── PASSO 3: Calcular Rateio Geral ──
          // Rateio_Geral = HC_Ponderado_i / Σ(HC_Ponderado_total)
          // A soma de todos os rateios gerais DEVE ser igual a 1.0
          send('progress', { step: 3, total: 6, message: 'Calculando Rateio Geral...' });

          const totalHcPonderado = rows.reduce((sum, r) => sum + r.hc_ponderado, 0);

          const rateioGeralMap = new Map<number, number>();
          for (const row of rows) {
            const rateioGeral = totalHcPonderado > 0 ? row.hc_ponderado / totalHcPonderado : 0;
            rateioGeralMap.set(row.id, rateioGeral);
          }

          // ── PASSO 4: Calcular Rateio BU, BR/US e Outsourcing ──
          // Rateio_BU = HC_Ponderado_i / Σ(HC_Ponderado dentro da mesma BU)
          // Rateio_BR_US = HC_Ponderado_i / Σ(HC_Ponderado do mesmo país)
          // Rateio_Outsourcing = mesmo cálculo mas apenas para BUs tipo Outsourcing
          send('progress', { step: 4, total: 6, message: 'Calculando Rateios BU, BR/US e Outsourcing...' });

          // Agrupar HC_Ponderado por BU
          const hcPorBu = new Map<number, number>();
          for (const row of rows) {
            hcPorBu.set(row.bu_id, (hcPorBu.get(row.bu_id) || 0) + row.hc_ponderado);
          }

          // Agrupar HC_Ponderado por país (BR vs US)
          const hcPorPais = new Map<string, number>();
          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            const pais = bu?.pais || 'BR';
            hcPorPais.set(pais, (hcPorPais.get(pais) || 0) + row.hc_ponderado);
          }

          // Agrupar HC_Ponderado para BUs de outsourcing
          const hcOutsourcing = new Map<string, number>(); // por país
          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            if (bu?.tipo === 'Outsourcing') {
              const pais = bu.pais || 'BR';
              hcOutsourcing.set(pais, (hcOutsourcing.get(pais) || 0) + row.hc_ponderado);
            }
          }

          // Calcular rateios individuais
          const rateioBuMap = new Map<number, number>();
          const rateioBrUsMap = new Map<number, number>();
          const rateioOutMap = new Map<number, number>();

          for (const row of rows) {
            const bu = busMap.get(row.bu_id);
            const pais = bu?.pais || 'BR';

            // Rateio BU: proporção dentro da BU
            const totalBu = hcPorBu.get(row.bu_id) || 1;
            rateioBuMap.set(row.id, totalBu > 0 ? row.hc_ponderado / totalBu : 0);

            // Rateio BR/US: proporção dentro do país
            const totalPais = hcPorPais.get(pais) || 1;
            rateioBrUsMap.set(row.id, totalPais > 0 ? row.hc_ponderado / totalPais : 0);

            // Rateio Outsourcing: apenas para BUs de outsourcing
            if (bu?.tipo === 'Outsourcing') {
              const totalOut = hcOutsourcing.get(pais) || 1;
              rateioOutMap.set(row.id, totalOut > 0 ? row.hc_ponderado / totalOut : 0);
            } else {
              rateioOutMap.set(row.id, 0);
            }
          }

          // ── PASSO 5: Validação ──
          send('progress', { step: 5, total: 6, message: 'Validando resultados...' });

          const somaRateioGeral = Array.from(rateioGeralMap.values()).reduce((s, v) => s + v, 0);
          const somaHcPonderado = totalHcPonderado;

          // Validar que Σ(Rateio_Geral) ≈ 1.0 (tolerância de 0.001)
          const rateioGeralValido = Math.abs(somaRateioGeral - 1.0) < 0.001 || rows.length === 0;

          // Validar rateio por BU: cada BU deve somar 1.0
          let rateioBuValido = true;
          const busProcessadas = new Set(rows.map(r => r.bu_id));
          for (const buId of busProcessadas) {
            const somaBu = rows
              .filter(r => r.bu_id === buId)
              .reduce((s, r) => s + (rateioBuMap.get(r.id) || 0), 0);
            if (Math.abs(somaBu - 1.0) > 0.001) {
              rateioBuValido = false;
              break;
            }
          }

          send('progress', {
            step: 5, total: 6,
            message: `Validação: Σ(Rateio_Geral)=${somaRateioGeral.toFixed(6)}, Σ(HC)=${somaHcPonderado.toFixed(4)}`,
            validation: {
              soma_rateio_geral: somaRateioGeral,
              soma_hc_ponderado: somaHcPonderado,
              rateio_geral_valido: rateioGeralValido,
              rateio_bu_valido: rateioBuValido,
              total_registros: rows.length,
            }
          });

          // ── PASSO 6: Persistir resultados no banco ──
          send('progress', { step: 6, total: 6, message: 'Salvando resultados no banco...' });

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

          // ── PASSO 6b: Calcular Ociosidade (P8) ──
          // Ociosidade = colaboradores ativos com 0 horas no período
          const colabAtivos = db.prepare(
            "SELECT nome FROM colaboradores WHERE status = 'Ativo'"
          ).all() as { nome: string }[];
          const colabComHoras = new Set(rows.map(r => r.colaborador));
          const ociosos = colabAtivos.filter(c => !colabComHoras.has(c.nome)).map(c => c.nome);

          // ── PASSO 6c: Validar colaboradores inativos no timesheet (P10) ──
          const colabInativos = db.prepare(
            "SELECT nome FROM colaboradores WHERE status = 'Inativo'"
          ).all() as { nome: string }[];
          const inativosSet = new Set(colabInativos.map(c => c.nome));
          const inativosNoTimesheet = rows.filter(r => inativosSet.has(r.colaborador)).map(r => r.colaborador);
          const inativosUnicos = [...new Set(inativosNoTimesheet)];

          // ── Gerar hash SHA-256 do processamento (P7) ──
          const hashPayload = JSON.stringify({
            mes, ano, total_registros: rows.length,
            soma_rateio_geral: somaRateioGeral,
            soma_hc_ponderado: somaHcPonderado,
            timestamp: new Date().toISOString(),
          });
          const hashSha256 = createHash('sha256').update(hashPayload).digest('hex');

          // Registrar no log de processamento
          const status = rateioGeralValido && rateioBuValido ? 'OK' : 'Alerta';
          db.prepare(`
            INSERT INTO log_processamento (modulo, acao, arquivo_nome, linhas_processadas, status, erro_detalhes, hash_sha256)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            'rateios',
            'processamento',
            `rateio_${mes}_${ano}`,
            rows.length,
            status,
            !rateioGeralValido ? `Σ(Rateio_Geral)=${somaRateioGeral.toFixed(6)} != 1.0` : null,
            hashSha256
          );

          // ── Evento final com resultado completo ──
          send('complete', {
            success: true,
            total_registros: rows.length,
            soma_hc_ponderado: somaHcPonderado,
            soma_rateio_geral: somaRateioGeral,
            rateio_geral_valido: rateioGeralValido,
            rateio_bu_valido: rateioBuValido,
            status,
            hash_sha256: hashSha256,
            ociosos,
            inativos_no_timesheet: inativosUnicos,
          });

          controller.close();
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);

          // Tentar registrar o erro no log
          try {
            const db = getDb();
            db.prepare(`
              INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
              VALUES (?, ?, ?, ?)
            `).run('rateios', 'processamento', 'Erro', message);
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

// ──────────────────────────────────────────────────────────
// Gerador de dados de exemplo quando não há timesheet importado
// Cria registros realistas para demonstração do motor de rateio
// ──────────────────────────────────────────────────────────
function generateSampleData(db: ReturnType<typeof getDb>, mes: number, ano: number) {
  const colaboradores = [
    { nome: 'Ana Silva', bu_id: 1, cliente: 'Banco Alpha', projeto: 'Core Banking', cargo: 'Dev Senior', horas: 160 },
    { nome: 'Ana Silva', bu_id: 1, cliente: 'Banco Beta', projeto: 'PIX Integration', cargo: 'Dev Senior', horas: 40 },
    { nome: 'Carlos Santos', bu_id: 3, cliente: 'TechCorp', projeto: 'Platform', cargo: 'Tech Lead', horas: 120 },
    { nome: 'Carlos Santos', bu_id: 3, cliente: 'DataInc', projeto: 'Analytics', cargo: 'Tech Lead', horas: 80 },
    { nome: 'Mariana Costa', bu_id: 7, cliente: 'RetailCo', projeto: 'E-Commerce', cargo: 'Dev Pleno', horas: 176 },
    { nome: 'Pedro Oliveira', bu_id: 7, cliente: 'RetailCo', projeto: 'Mobile App', cargo: 'Dev Junior', horas: 100 },
    { nome: 'Pedro Oliveira', bu_id: 7, cliente: 'LogiTech', projeto: 'Dashboard', cargo: 'Dev Junior', horas: 76 },
    { nome: 'Julia Pereira', bu_id: 2, cliente: 'US Bank', projeto: 'Compliance', cargo: 'Dev Senior', horas: 160 },
    { nome: 'Rafael Mendes', bu_id: 8, cliente: 'US Retail', projeto: 'POS System', cargo: 'Dev Pleno', horas: 140 },
    { nome: 'Rafael Mendes', bu_id: 8, cliente: 'US Retail', projeto: 'Inventory', cargo: 'Dev Pleno', horas: 36 },
    { nome: 'Fernanda Lima', bu_id: 4, cliente: 'HealthCo', projeto: 'Telemedicina', cargo: 'QA Senior', horas: 176 },
    { nome: 'Lucas Rocha', bu_id: 9, cliente: 'Luby', projeto: 'P&D Interno', cargo: 'Pesquisador', horas: 176 },
    { nome: 'Camila Souza', bu_id: 12, cliente: 'SecureCorp', projeto: 'Pentest', cargo: 'Security Eng', horas: 120 },
    { nome: 'Camila Souza', bu_id: 12, cliente: 'DataGuard', projeto: 'LGPD', cargo: 'Security Eng', horas: 56 },
    { nome: 'Bruno Almeida', bu_id: 10, cliente: 'Luby', projeto: 'Corporativo', cargo: 'Financeiro', horas: 176 },
  ];

  const insert = db.prepare(`
    INSERT INTO rateios (mes, ano, colaborador, bu_id, cliente, projeto, cargo, estrutura, tipo_fat, horas_geral, horas_proj, quant_linhas)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAll = db.transaction(() => {
    for (const c of colaboradores) {
      insert.run(mes, ano, c.nome, c.bu_id, c.cliente, c.projeto, c.cargo, '', '', 0, c.horas, 0);
    }
  });

  insertAll();
}
