import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getDb } from '@/lib/db';

const REQUIRED_COLUMNS = ['cliente', 'projeto'];

// Alíquotas conforme documento técnico — Seção 2 Fonte 10
const ALIQUOTAS: Record<string, { pis: number; cofins: number; iss: number; ir: number; csll: number }> = {
  'Internacional': { pis: 0, cofins: 0, iss: 0, ir: 0, csll: 0 },                         // 0%
  'Nacional/SP': { pis: 0.0065, cofins: 0.03, iss: 0.02, ir: 0.015, csll: 0.01 },          // 8.15%
  'Nacional/Cornélio': { pis: 0.0065, cofins: 0.03, iss: 0.025, ir: 0.015, csll: 0.01 },   // 8.65%
  'Nacional/Manaus': { pis: 0.0065, cofins: 0.03, iss: 0.03, ir: 0.015, csll: 0.01 },      // 9.15%
};
const DEFAULT_ALIQUOTA = ALIQUOTAS['Nacional/SP'];

function calcularImpostos(receitaBruta: number, regime: string): number {
  const aliq = ALIQUOTAS[regime] || DEFAULT_ALIQUOTA;
  return receitaBruta * (aliq.pis + aliq.cofins + aliq.iss + aliq.ir + aliq.csll);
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

    // Tentar ler aba "Planilha2" primeiro (resumo por projeto), senão primeira aba
    let sheetName = workbook.SheetNames.find(
      (name) => name.toLowerCase().includes('planilha2')
    );
    if (!sheetName) sheetName = workbook.SheetNames[0];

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
      if (norm.includes('cliente')) colMap['cliente'] = h;
      if (norm.includes('projeto')) colMap['projeto'] = h;
      if (norm.includes('receita') && norm.includes('bruta')) colMap['receita_bruta'] = h;
      if (norm.includes('receita') && norm.includes('liquida')) colMap['receita_liquida'] = h;
      if (norm.includes('imposto')) colMap['impostos'] = h;
      if (norm.includes('tipo') && norm.includes('fat')) colMap['tipo_fat'] = h;
      if (norm.includes('regime') || (norm.includes('tipo') && norm.includes('tribut'))) colMap['regime'] = h;
      if (norm.includes('mes') && !norm.includes('meses')) colMap['mes'] = h;
      if (norm.includes('ano')) colMap['ano'] = h;
      if (norm.includes('bu')) colMap['bu'] = h;
    }

    const missing = REQUIRED_COLUMNS.filter((c) => !colMap[c]);
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Colunas obrigatórias não encontradas: ${missing.join(', ')}` },
        { status: 400 }
      );
    }

    const now = new Date();
    const defaultMes = Number(formData.get('mes')) || now.getMonth() + 1;
    const defaultAno = Number(formData.get('ano')) || now.getFullYear();

    const insert = db.prepare(`
      INSERT INTO receitas (mes, ano, cliente, projeto, bu_id, receita_bruta, impostos, receita_liquida, tipo_fat)
      VALUES (@mes, @ano, @cliente, @projeto, @bu_id, @receita_bruta, @impostos, @receita_liquida, @tipo_fat)
    `);

    const findBu = db.prepare('SELECT id FROM bus WHERE nome = ? LIMIT 1');

    let count = 0;
    const errors: string[] = [];

    const insertAll = db.transaction(() => {
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        try {
          const cliente = String(row[colMap['cliente']] || '').trim();
          const projeto = String(row[colMap['projeto']] || '').trim();

          if (!cliente || !projeto) {
            errors.push(`Linha ${i + 2}: cliente ou projeto vazio`);
            continue;
          }

          const receita_bruta = parseFloat(String(row[colMap['receita_bruta']] || '0')) || 0;
          const regime = colMap['regime'] ? String(row[colMap['regime']] || '').trim() : '';

          // Se impostos não fornecidos, calcular pelas alíquotas do regime tributário
          let impostos = colMap['impostos'] ? (parseFloat(String(row[colMap['impostos']] || '0')) || 0) : 0;
          if (!impostos && receita_bruta > 0) {
            impostos = calcularImpostos(receita_bruta, regime);
          }

          const receita_liquida = colMap['receita_liquida']
            ? (parseFloat(String(row[colMap['receita_liquida']] || '0')) || 0)
            : receita_bruta - impostos;

          // Validação: Líquido ≈ Bruto − Impostos (tolerância R$0.01)
          if (colMap['receita_liquida']) {
            const diff = Math.abs(receita_liquida - (receita_bruta - impostos));
            if (diff > 0.01) {
              errors.push(`Linha ${i + 2}: Receita Líquida diverge (diferença R$${diff.toFixed(2)})`);
            }
          }

          const mes = colMap['mes'] ? (parseInt(String(row[colMap['mes']])) || defaultMes) : defaultMes;
          const ano = colMap['ano'] ? (parseInt(String(row[colMap['ano']])) || defaultAno) : defaultAno;
          const tipo_fat = colMap['tipo_fat'] ? String(row[colMap['tipo_fat']] || '') : '';

          let bu_id = 1;
          if (colMap['bu']) {
            const buName = String(row[colMap['bu']] || '').trim();
            const buRow = findBu.get(buName) as { id: number } | undefined;
            if (buRow) bu_id = buRow.id;
          }

          insert.run({ mes, ano, cliente, projeto, bu_id, receita_bruta, impostos, receita_liquida, tipo_fat });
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
      'receitas',
      'importacao',
      file.name,
      count,
      errors.length > 0 ? 'PARCIAL' : 'OK',
      errors.length > 0 ? errors.slice(0, 50).join('\n') : null
    );

    return NextResponse.json({
      success: true,
      linhas: count,
      erros: errors.length,
      detalhes_erros: errors.slice(0, 20),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    try {
      db.prepare(`
        INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
        VALUES (?, ?, ?, ?)
      `).run('receitas', 'importacao', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
