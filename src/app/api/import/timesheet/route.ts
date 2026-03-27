import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getDb } from '@/lib/db';

// ──────────────────────────────────────────────────────────
// POST /api/import/timesheet
// Importa Timesheet Consolidado conforme documento técnico:
// - Lê aba "Timesheet Consolidado" (ou primeira aba)
// - Converte horas HH:MM → decimal
// - Agrupa por Colaborador + Projeto Ajustado antes de calcular
// - Aplica De-Para para normalizar clientes/projetos/BU
// - Resolve DT-1/DT-2 via tabela depara_dt
// - Classifica Estrutura COV D / COV I por lista de Líderes
// - Calcula Ociosidade = horasGeral − Σ(horasProj)
// - Detecta nomes não mapeados e retorna para o usuário
// ──────────────────────────────────────────────────────────

/** Converte "HH:MM" ou "HH:MM:SS" → horas decimais. Se já for número, retorna como está. */
function parseHoras(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  const s = String(val).trim();

  // HH:MM ou HH:MM:SS format
  const match = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (match) {
    const h = parseInt(match[1]);
    const m = parseInt(match[2]);
    const sec = match[3] ? parseInt(match[3]) : 0;
    return h + m / 60 + sec / 3600;
  }

  // Already a number (possibly from Excel)
  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}

function normalize(s: string): string {
  return s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export async function POST(request: NextRequest) {
  const db = getDb();

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: 'buffer' });

    // Tentar ler aba "Timesheet Consolidado" primeiro, senão usar a primeira aba
    let sheetName = workbook.SheetNames.find(
      (name) => normalize(name).includes('timesheet') && normalize(name).includes('consolid')
    );
    if (!sheetName) sheetName = workbook.SheetNames[0];

    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    if (rawRows.length === 0) {
      return NextResponse.json({ error: 'Planilha vazia' }, { status: 400 });
    }

    // ── Mapear colunas por normalização de nomes ──
    const headers = Object.keys(rawRows[0]);
    const colMap: Record<string, string> = {};

    for (const h of headers) {
      const norm = normalize(h);
      if (norm.includes('colaborador') || norm.includes('developer')) colMap['colaborador'] = h;
      if (norm.includes('cliente')) colMap['cliente'] = h;
      if (norm.includes('projeto')) colMap['projeto'] = h;
      if (norm.includes('totalhorasgeral') || (norm.includes('total') && norm.includes('horas') && norm.includes('geral'))) colMap['horas_geral'] = h;
      if (norm.includes('totalhorasporprojeto') || (norm.includes('horas') && norm.includes('projeto'))) colMap['horas_proj'] = h;
      if (!colMap['horas_proj'] && norm === 'horas') colMap['horas_proj'] = h;
      if (norm.includes('valortotalprojeto') || norm.includes('remuneracao') || norm.includes('remuneração')) colMap['remuneracao'] = h;
      if (norm.includes('plano') && norm.includes('saude')) colMap['plano_saude'] = h;
      if (norm.includes('cargo')) colMap['cargo'] = h;
      if (norm.includes('businessunit') || norm === 'bu') colMap['bu'] = h;
      if (norm.includes('estrutura')) colMap['estrutura'] = h;
      if (norm.includes('tipo') && norm.includes('fat')) colMap['tipo_fat'] = h;
      if (norm.includes('mes') && !norm.includes('meses')) colMap['mes'] = h;
      if (norm.includes('ano')) colMap['ano'] = h;
    }

    // Campos mínimos obrigatórios
    if (!colMap['colaborador']) {
      return NextResponse.json({ error: 'Coluna "colaborador" obrigatória não encontrada' }, { status: 400 });
    }
    if (!colMap['horas_proj'] && !colMap['horas_geral']) {
      return NextResponse.json({ error: 'Coluna de horas obrigatória não encontrada (horas, TotalHorasPorProjeto)' }, { status: 400 });
    }

    const now = new Date();
    const defaultMes = Number(formData.get('mes')) || now.getMonth() + 1;
    const defaultAno = Number(formData.get('ano')) || now.getFullYear();

    // ── Carregar tabelas de referência ──
    const findBu = db.prepare('SELECT id FROM bus WHERE nome = ? LIMIT 1');
    const allDepara = db.prepare('SELECT * FROM depara WHERE ativo = 1').all() as Array<{
      cliente_de: string; projeto_de: string; cliente_para: string; projeto_para: string; bu_id: number;
      tipo_faturamento: string;
    }>;
    const allDeparaDt = db.prepare('SELECT * FROM depara_dt WHERE vigente_ate IS NULL OR vigente_ate >= date(?)').all(
      `${defaultAno}-${String(defaultMes).padStart(2, '0')}-01`
    ) as Array<{ colaborador: string; lider_bu: string; bu_id: number }>;
    const lideresBu = db.prepare("SELECT DISTINCT lider_bu FROM colaboradores WHERE lider_bu IS NOT NULL AND lider_bu != ''").all() as Array<{ lider_bu: string }>;
    const lideresSet = new Set(lideresBu.map(l => normalize(l.lider_bu)));

    // Indexar De-Para por projeto_de normalizado
    const deparaByProjeto = new Map<string, typeof allDepara[0]>();
    const deparaByCliente = new Map<string, typeof allDepara[0]>();
    for (const d of allDepara) {
      deparaByProjeto.set(normalize(d.projeto_de), d);
      deparaByCliente.set(normalize(d.cliente_de), d);
    }

    // Indexar DT por colaborador normalizado
    const dtByColab = new Map<string, typeof allDeparaDt[0]>();
    for (const d of allDeparaDt) {
      dtByColab.set(normalize(d.colaborador), d);
    }

    // ── Parse todas as linhas e agrupar por Colaborador + Projeto ──
    interface ParsedRow {
      colaborador: string;
      cliente: string;
      projeto: string;
      horas_geral: number;
      horas_proj: number;
      remuneracao: number;
      plano_saude: number;
      cargo: string;
      bu_name: string;
      estrutura: string;
      tipo_fat: string;
      quant_linhas: number;
    }

    const groupKey = (colab: string, proj: string) => `${normalize(colab)}||${normalize(proj)}`;
    const grouped = new Map<string, ParsedRow>();
    const naoMapeados: Array<{ linha: number; tipo: string; nome: string }> = [];

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const colaborador = String(row[colMap['colaborador']] || '').trim();
      if (!colaborador) continue;

      const clienteRaw = colMap['cliente'] ? String(row[colMap['cliente']] || '').trim() : '';
      const projetoRaw = colMap['projeto'] ? String(row[colMap['projeto']] || '').trim() : '';
      const horasGeral = colMap['horas_geral'] ? parseHoras(row[colMap['horas_geral']]) : 0;
      const horasProj = colMap['horas_proj'] ? parseHoras(row[colMap['horas_proj']]) : (horasGeral || 0);
      const remuneracao = colMap['remuneracao'] ? (parseFloat(String(row[colMap['remuneracao']] || '0')) || 0) : 0;
      const planoSaude = colMap['plano_saude'] ? (parseFloat(String(row[colMap['plano_saude']] || '0')) || 0) : 0;
      const cargo = colMap['cargo'] ? String(row[colMap['cargo']] || '').trim() : '';
      const buRaw = colMap['bu'] ? String(row[colMap['bu']] || '').trim() : '';
      const estruturaRaw = colMap['estrutura'] ? String(row[colMap['estrutura']] || '').trim() : '';
      const tipoFatRaw = colMap['tipo_fat'] ? String(row[colMap['tipo_fat']] || '').trim() : '';

      // ── Aplicar De-Para ──
      let clienteAjustado = clienteRaw;
      let projetoAjustado = projetoRaw;
      let buName = buRaw;
      let tipoFat = tipoFatRaw;
      let buId: number | null = null;

      const deparaMatch = deparaByProjeto.get(normalize(projetoRaw)) || deparaByCliente.get(normalize(clienteRaw));
      if (deparaMatch) {
        clienteAjustado = deparaMatch.cliente_para;
        projetoAjustado = deparaMatch.projeto_para;
        buId = deparaMatch.bu_id;
        tipoFat = tipoFat || deparaMatch.tipo_faturamento || '';
      } else if (projetoRaw || clienteRaw) {
        // Nome não mapeado — registrar para o usuário
        naoMapeados.push({ linha: i + 2, tipo: 'projeto/cliente', nome: `${clienteRaw} / ${projetoRaw}` });
      }

      // ── Resolver DT-1/DT-2 ──
      // Se a BU vier como "DIGITAL TRANSFORMATION 1" ou "DIGITAL TRANSFORMATION 2",
      // consultar depara_dt pelo nome do colaborador para resolver a sub-BU
      const buNorm = normalize(buName);
      if (buNorm.includes('digital transformation') || buNorm.includes('dt 1') || buNorm.includes('dt 2') || buNorm.includes('dt-1') || buNorm.includes('dt-2')) {
        const dtMatch = dtByColab.get(normalize(colaborador));
        if (dtMatch) {
          buId = dtMatch.bu_id;
        }
      }

      // Resolver buId pelo nome se ainda não resolvido
      if (!buId && buName) {
        const buRow = findBu.get(buName) as { id: number } | undefined;
        if (buRow) buId = buRow.id;
      }
      if (!buId) buId = 1; // fallback

      // Resolver BU name from buId
      const buNameResolved = buId
        ? (db.prepare('SELECT nome FROM bus WHERE id = ?').get(buId) as { nome: string } | undefined)?.nome || buName
        : buName;

      // ── Classificar Estrutura COV D / COV I ──
      let estrutura = estruturaRaw;
      if (!estrutura) {
        // Se o colaborador é um líder de BU → COV I, senão → COV D
        const colabNorm = normalize(colaborador);
        // Verificar se o nome do colaborador contém um nome de líder
        const isLider = lideresSet.has(colabNorm) ||
          Array.from(lideresSet).some(l => colabNorm.includes(l) || l.includes(colabNorm));
        estrutura = isLider ? 'COV I' : 'COV D';
      }

      // ── Agrupar por Colaborador + Projeto Ajustado (REGRA CRÍTICA) ──
      const key = groupKey(colaborador, projetoAjustado);
      const existing = grouped.get(key);

      if (existing) {
        // Somar horas, remuneração, plano de saúde e incrementar quant_linhas
        existing.horas_proj += horasProj;
        existing.remuneracao += remuneracao;
        existing.plano_saude += planoSaude;
        existing.quant_linhas += 1;
        // horasGeral: usar o valor fornecido (é o mesmo para todas as linhas do colaborador)
        if (horasGeral > 0) existing.horas_geral = horasGeral;
      } else {
        grouped.set(key, {
          colaborador,
          cliente: clienteAjustado,
          projeto: projetoAjustado,
          horas_geral: horasGeral,
          horas_proj: horasProj,
          remuneracao,
          plano_saude: planoSaude,
          cargo,
          bu_name: buNameResolved,
          estrutura,
          tipo_fat: tipoFat,
          quant_linhas: 1,
        });
      }
    }

    // ── Calcular horas_geral real por colaborador ──
    // Se horasGeral veio da planilha, usar. Senão, somar horas_proj de todos os projetos
    const horasGeralPorColab = new Map<string, number>();
    const horasProjSomaPorColab = new Map<string, number>();

    for (const row of grouped.values()) {
      const colabKey = normalize(row.colaborador);
      horasProjSomaPorColab.set(colabKey, (horasProjSomaPorColab.get(colabKey) || 0) + row.horas_proj);
      // Se horasGeral veio da planilha (>0), guardar o maior valor
      if (row.horas_geral > 0) {
        const current = horasGeralPorColab.get(colabKey) || 0;
        if (row.horas_geral > current) horasGeralPorColab.set(colabKey, row.horas_geral);
      }
    }

    // Para colaboradores sem horasGeral explícito, usar soma de horas_proj
    for (const [colabKey, somaProj] of horasProjSomaPorColab) {
      if (!horasGeralPorColab.has(colabKey)) {
        horasGeralPorColab.set(colabKey, somaProj);
      }
    }

    // ── Inserir no banco ──
    const insert = db.prepare(`
      INSERT INTO rateios (mes, ano, colaborador, bu_id, cliente, projeto, cargo, estrutura, tipo_fat,
        horas_geral, horas_proj, quant_linhas, remuneracao, plano_saude_val)
      VALUES (@mes, @ano, @colaborador, @bu_id, @cliente, @projeto, @cargo, @estrutura, @tipo_fat,
        @horas_geral, @horas_proj, @quant_linhas, @remuneracao, @plano_saude_val)
    `);

    let count = 0;
    const errors: string[] = [];
    const ociosidade: Array<{ colaborador: string; horas_ociosas: number }> = [];

    const insertAll = db.transaction(() => {
      // Inserir linhas agrupadas
      for (const row of grouped.values()) {
        try {
          const colabKey = normalize(row.colaborador);
          const horasGeral = horasGeralPorColab.get(colabKey) || row.horas_proj;

          const buRow = findBu.get(row.bu_name) as { id: number } | undefined;
          const buId = buRow?.id || 1;

          insert.run({
            mes: defaultMes,
            ano: defaultAno,
            colaborador: row.colaborador,
            bu_id: buId,
            cliente: row.cliente,
            projeto: row.projeto,
            cargo: row.cargo,
            estrutura: row.estrutura,
            tipo_fat: row.tipo_fat,
            horas_geral: horasGeral,
            horas_proj: row.horas_proj,
            quant_linhas: row.quant_linhas,
            remuneracao: row.remuneracao,
            plano_saude_val: row.plano_saude,
          });
          count++;
        } catch (err) {
          errors.push(`${row.colaborador}/${row.projeto}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    });

    insertAll();

    // ── Calcular Ociosidade por colaborador (P8) ──
    const colabsProcessados = new Set<string>();
    for (const row of grouped.values()) {
      const colabKey = normalize(row.colaborador);
      if (colabsProcessados.has(colabKey)) continue;
      colabsProcessados.add(colabKey);

      const horasGeral = horasGeralPorColab.get(colabKey) || 0;
      const somaProjetos = horasProjSomaPorColab.get(colabKey) || 0;
      const horasOciosas = horasGeral - somaProjetos;

      if (horasOciosas > 0.01) {
        ociosidade.push({ colaborador: row.colaborador, horas_ociosas: Math.round(horasOciosas * 100) / 100 });
      }
    }

    // Log de processamento
    db.prepare(`
      INSERT INTO log_processamento (mes, ano, modulo, acao, arquivo_nome, linhas_processadas, status, erro_detalhes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      defaultMes, defaultAno,
      'timesheet', 'importacao', file.name, count,
      errors.length > 0 || naoMapeados.length > 0 ? 'PARCIAL' : 'OK',
      errors.length > 0 ? errors.slice(0, 50).join('\n') : null
    );

    return NextResponse.json({
      success: true,
      aba_lida: sheetName,
      linhas_brutas: rawRows.length,
      linhas_agrupadas: count,
      erros: errors.length,
      detalhes_erros: errors.slice(0, 20),
      nao_mapeados: naoMapeados.slice(0, 100),
      ociosidade,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    try {
      db.prepare(`
        INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
        VALUES (?, ?, ?, ?)
      `).run('timesheet', 'importacao', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
