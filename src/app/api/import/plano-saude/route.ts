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
      if (norm.includes('colaborador') || norm.includes('nome')) colMap['colaborador'] = h;
      if (norm.includes('mes') && !norm.includes('meses')) colMap['mes'] = h;
      if (norm.includes('ano')) colMap['ano'] = h;
      if (norm.includes('tipo') && norm.includes('plano')) colMap['tipo_plano'] = h;
      if (norm.includes('valor')) colMap['valor'] = h;
    }

    if (!colMap['colaborador']) {
      return NextResponse.json(
        { error: 'Coluna "colaborador" ou "nome" obrigatória não encontrada' },
        { status: 400 }
      );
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

    // Load all colaboradores for name matching
    const colaboradores = db.prepare('SELECT id, nome FROM colaboradores').all() as Array<{ id: number; nome: string }>;
    const colabMap = new Map<string, number>();
    for (const c of colaboradores) {
      colabMap.set(normalize(c.nome), c.id);
    }

    const insert = db.prepare(`
      INSERT INTO plano_saude (colaborador_id, mes, ano, tipo_plano, valor_total)
      VALUES (?, ?, ?, ?, ?)
    `);

    let count = 0;
    const errors: string[] = [];
    const naoVinculados: Array<{ linha: number; nome: string }> = [];

    const insertAll = db.transaction(() => {
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        try {
          const nomeRaw = String(row[colMap['colaborador']] || '').trim();
          if (!nomeRaw) {
            errors.push(`Linha ${i + 2}: nome do colaborador vazio`);
            continue;
          }

          const valor = parseFloat(String(row[colMap['valor']] || '0')) || 0;
          if (valor === 0) {
            errors.push(`Linha ${i + 2}: valor zero ou inválido`);
            continue;
          }

          const mes = colMap['mes'] ? (parseInt(String(row[colMap['mes']])) || defaultMes) : defaultMes;
          const ano = colMap['ano'] ? (parseInt(String(row[colMap['ano']])) || defaultAno) : defaultAno;
          const tipoPlano = colMap['tipo_plano'] ? String(row[colMap['tipo_plano']] || '') : '';

          // Look up colaborador_id by normalized name
          const nomeNorm = normalize(nomeRaw);
          const colaboradorId = colabMap.get(nomeNorm);

          if (!colaboradorId) {
            naoVinculados.push({ linha: i + 2, nome: nomeRaw });
            continue;
          }

          insert.run(colaboradorId, mes, ano, tipoPlano, valor);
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
      'plano_saude',
      'importacao',
      file.name,
      count,
      errors.length > 0 || naoVinculados.length > 0 ? 'PARCIAL' : 'OK',
      errors.length > 0 ? errors.slice(0, 50).join('\n') : null
    );

    return NextResponse.json({
      success: true,
      linhas: count,
      erros: errors.length,
      detalhes_erros: errors.slice(0, 20),
      nao_vinculados: naoVinculados.slice(0, 100),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    try {
      db.prepare(`
        INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
        VALUES (?, ?, ?, ?)
      `).run('plano_saude', 'importacao', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
