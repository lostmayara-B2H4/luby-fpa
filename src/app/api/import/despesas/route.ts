import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getDb } from '@/lib/db';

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
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

    if (rawRows.length === 0) {
      return NextResponse.json({ error: 'Planilha vazia' }, { status: 400 });
    }

    const normalize = (s: string) =>
      s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const headers = Object.keys(rawRows[0]);
    const colMap: Record<string, string> = {};

    for (const h of headers) {
      const norm = normalize(h);
      if (norm.includes('fornecedor')) colMap['fornecedor'] = h;
      if (norm.includes('descri')) colMap['descricao'] = h;
      if (norm.includes('valor')) colMap['valor'] = h;
      if (norm.includes('mes') && !norm.includes('meses')) colMap['mes'] = h;
      if (norm.includes('ano')) colMap['ano'] = h;
      if (norm.includes('cenario') || norm.includes('cenário')) colMap['cenario'] = h;
      if (norm.includes('bu')) colMap['bu'] = h;
      if (norm.includes('conta') || norm.includes('categoria')) colMap['conta'] = h;
      if (norm.includes('criterio') || norm.includes('critério')) colMap['criterio'] = h;
      if (norm.includes('fonte')) colMap['fonte'] = h;
    }

    if (!colMap['valor']) {
      return NextResponse.json(
        { error: 'Coluna "valor" obrigatória não encontrada' },
        { status: 400 }
      );
    }

    const now = new Date();
    const defaultMes = Number(formData.get('mes')) || now.getMonth() + 1;
    const defaultAno = Number(formData.get('ano')) || now.getFullYear();

    // Load historico_classificacao_omie for auto-classification
    const historicoRows = db.prepare(`
      SELECT fornecedor, conta_id, bu_id, estrutura, categoria_omie
      FROM historico_classificacao_omie
    `).all() as Array<{
      fornecedor: string;
      conta_id: number | null;
      bu_id: number | null;
      estrutura: string | null;
      categoria_omie: string | null;
    }>;

    const historicoMap = new Map<string, typeof historicoRows[0]>();
    for (const h of historicoRows) {
      historicoMap.set(h.fornecedor.toLowerCase().trim(), h);
    }

    const insert = db.prepare(`
      INSERT INTO custos_brutos (mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor)
      VALUES (@mes, @ano, @cenario, @bu_id, @conta_id, @valor, @criterio, @fonte, @descricao, @fornecedor)
    `);

    const findBu = db.prepare('SELECT id FROM bus WHERE nome = ? LIMIT 1');
    const findConta = db.prepare('SELECT id FROM plano_contas WHERE nome = ? OR codigo = ? LIMIT 1');

    let count = 0;
    let classificados_auto = 0;
    let nao_classificados = 0;
    const errors: string[] = [];
    const naoClassificadosList: Array<{ linha: number; fornecedor: string; descricao: string; valor: number }> = [];

    const insertAll = db.transaction(() => {
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        try {
          const valor = parseFloat(String(row[colMap['valor']] || '0')) || 0;
          if (valor === 0) {
            errors.push(`Linha ${i + 2}: valor zero ou inválido`);
            continue;
          }

          const fornecedor = colMap['fornecedor'] ? String(row[colMap['fornecedor']] || '').trim() : '';
          const descricao = colMap['descricao'] ? String(row[colMap['descricao']] || '').trim() : '';
          const mes = colMap['mes'] ? (parseInt(String(row[colMap['mes']])) || defaultMes) : defaultMes;
          const ano = colMap['ano'] ? (parseInt(String(row[colMap['ano']])) || defaultAno) : defaultAno;
          const cenario = colMap['cenario'] ? String(row[colMap['cenario']] || 'Real') : 'Real';
          const criterio = colMap['criterio'] ? String(row[colMap['criterio']] || '') : '';
          const fonte = colMap['fonte'] ? String(row[colMap['fonte']] || 'Importação') : 'Importação';

          let bu_id: number | null = null;
          let conta_id: number | null = null;

          // Try to resolve BU from column
          if (colMap['bu']) {
            const buName = String(row[colMap['bu']] || '').trim();
            if (buName) {
              const buRow = findBu.get(buName) as { id: number } | undefined;
              if (buRow) bu_id = buRow.id;
            }
          }

          // Try to resolve conta from column
          if (colMap['conta']) {
            const contaName = String(row[colMap['conta']] || '').trim();
            if (contaName) {
              const contaRow = findConta.get(contaName, contaName) as { id: number } | undefined;
              if (contaRow) conta_id = contaRow.id;
            }
          }

          // Auto-classify from historico if fornecedor exists
          const historico = fornecedor ? historicoMap.get(fornecedor.toLowerCase().trim()) : undefined;
          if (historico) {
            if (!bu_id && historico.bu_id) bu_id = historico.bu_id;
            if (!conta_id && historico.conta_id) conta_id = historico.conta_id;
            classificados_auto++;
          } else if (fornecedor) {
            nao_classificados++;
            naoClassificadosList.push({ linha: i + 2, fornecedor, descricao, valor });
          }

          insert.run({
            mes,
            ano,
            cenario,
            bu_id,
            conta_id,
            valor,
            criterio,
            fonte,
            descricao,
            fornecedor,
          });
          count++;
        } catch (err) {
          errors.push(`Linha ${i + 2}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    });

    insertAll();

    db.prepare(`
      INSERT INTO log_processamento (modulo, acao, arquivo_nome, linhas_processadas, status, erro_detalhes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'despesas',
      'importacao',
      file.name,
      count,
      errors.length > 0 ? 'PARCIAL' : 'OK',
      errors.length > 0 ? errors.slice(0, 50).join('\n') : null
    );

    return NextResponse.json({
      success: true,
      linhas: count,
      classificados_auto,
      nao_classificados,
      nao_classificados_lista: naoClassificadosList.slice(0, 100),
      erros: errors.length,
      detalhes_erros: errors.slice(0, 20),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    try {
      db.prepare(`
        INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
        VALUES (?, ?, ?, ?)
      `).run('despesas', 'importacao', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
