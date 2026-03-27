import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { getDb } from '@/lib/db';

const REQUIRED_COLUMNS = ['colaborador', 'cliente', 'projeto', 'horas'];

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

    // Normalize column names: lowercase, trim, remove accents
    const normalize = (s: string) =>
      s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    const headers = Object.keys(rawRows[0]);
    const colMap: Record<string, string> = {};
    for (const h of headers) {
      const norm = normalize(h);
      for (const req of REQUIRED_COLUMNS) {
        if (norm.includes(req)) {
          colMap[req] = h;
        }
      }
    }

    const missing = REQUIRED_COLUMNS.filter((c) => !colMap[c]);
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Colunas obrigatórias não encontradas: ${missing.join(', ')}` },
        { status: 400 }
      );
    }

    // Optional columns
    for (const opt of ['mes', 'ano', 'cargo', 'bu', 'estrutura', 'tipo_fat']) {
      const found = headers.find((h) => normalize(h).includes(opt));
      if (found) colMap[opt] = found;
    }

    const now = new Date();
    const defaultMes = Number(formData.get('mes')) || now.getMonth() + 1;
    const defaultAno = Number(formData.get('ano')) || now.getFullYear();

    const insert = db.prepare(`
      INSERT INTO rateios (mes, ano, colaborador, bu_id, cliente, projeto, cargo, estrutura, tipo_fat, horas_geral, horas_proj)
      VALUES (@mes, @ano, @colaborador, @bu_id, @cliente, @projeto, @cargo, @estrutura, @tipo_fat, @horas_geral, @horas_proj)
    `);

    // Lookup BU by name
    const findBu = db.prepare('SELECT id FROM bus WHERE nome = ? LIMIT 1');

    let count = 0;
    const errors: string[] = [];

    const insertAll = db.transaction(() => {
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        try {
          const colaborador = String(row[colMap['colaborador']] || '').trim();
          const cliente = String(row[colMap['cliente']] || '').trim();
          const projeto = String(row[colMap['projeto']] || '').trim();
          const horas = parseFloat(String(row[colMap['horas']] || '0')) || 0;

          if (!colaborador) {
            errors.push(`Linha ${i + 2}: colaborador vazio`);
            continue;
          }

          const mes = colMap['mes'] ? (parseInt(String(row[colMap['mes']])) || defaultMes) : defaultMes;
          const ano = colMap['ano'] ? (parseInt(String(row[colMap['ano']])) || defaultAno) : defaultAno;
          const cargo = colMap['cargo'] ? String(row[colMap['cargo']] || '') : '';
          const estrutura = colMap['estrutura'] ? String(row[colMap['estrutura']] || '') : '';
          const tipo_fat = colMap['tipo_fat'] ? String(row[colMap['tipo_fat']] || '') : '';

          let bu_id = 1; // default
          if (colMap['bu']) {
            const buName = String(row[colMap['bu']] || '').trim();
            const buRow = findBu.get(buName) as { id: number } | undefined;
            if (buRow) bu_id = buRow.id;
          }

          insert.run({
            mes,
            ano,
            colaborador,
            bu_id,
            cliente,
            projeto,
            cargo,
            estrutura,
            tipo_fat,
            horas_geral: horas,
            horas_proj: horas,
          });
          count++;
        } catch (err) {
          errors.push(`Linha ${i + 2}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    });

    insertAll();

    // Log
    db.prepare(`
      INSERT INTO log_processamento (modulo, acao, arquivo_nome, linhas_processadas, status, erro_detalhes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'timesheet',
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
      `).run('timesheet', 'importacao', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
