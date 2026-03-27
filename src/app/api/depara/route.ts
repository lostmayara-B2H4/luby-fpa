import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// ── Fuzzy matching helpers (P1) ──
function normalize(s: string): string {
  return s.toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, '');
}

function levenshtein(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b[i - 1] === a[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function fuzzyScore(input: string, candidate: string): number {
  const a = normalize(input);
  const b = normalize(candidate);
  if (a === b) return 1.0;
  if (b.includes(a) || a.includes(b)) return 0.85;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  const dist = levenshtein(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const fuzzy = searchParams.get('fuzzy') || '';

    let query = `
      SELECT d.*, b.nome AS bu_nome
      FROM depara d
      LEFT JOIN bus b ON d.bu_id = b.id
    `;
    const params: string[] = [];

    if (search) {
      query += ` WHERE d.cliente_de LIKE ? OR d.projeto_de LIKE ? OR d.cliente_para LIKE ? OR d.projeto_para LIKE ?`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY d.id DESC`;

    const rows = db.prepare(query).all(...params) as Array<Record<string, unknown>>;

    // Fuzzy matching: find best matches for a new project name
    let suggestions: Array<{ id: number; cliente_para: string; projeto_para: string; bu_nome: string; score: number }> = [];
    if (fuzzy) {
      const allRows = db.prepare(`
        SELECT d.id, d.cliente_de, d.projeto_de, d.cliente_para, d.projeto_para, b.nome AS bu_nome
        FROM depara d LEFT JOIN bus b ON d.bu_id = b.id
      `).all() as Array<{ id: number; cliente_de: string; projeto_de: string; cliente_para: string; projeto_para: string; bu_nome: string }>;

      suggestions = allRows
        .map(r => ({
          id: r.id,
          cliente_para: r.cliente_para,
          projeto_para: r.projeto_para,
          bu_nome: r.bu_nome,
          score: Math.max(
            fuzzyScore(fuzzy, r.cliente_de),
            fuzzyScore(fuzzy, r.projeto_de),
            fuzzyScore(fuzzy, r.cliente_para),
            fuzzyScore(fuzzy, r.projeto_para)
          ),
        }))
        .filter(r => r.score > 0.4)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
    }

    // Count unmapped records
    const unmappedCount = db.prepare(`
      SELECT COUNT(*) AS count FROM depara
      WHERE cliente_para = '' OR projeto_para = '' OR cliente_para IS NULL OR projeto_para IS NULL
    `).get() as { count: number };

    return NextResponse.json({
      data: rows,
      unmapped_count: unmappedCount?.count ?? 0,
      suggestions,
    });
  } catch (error) {
    console.error('GET /api/depara error:', error);
    return NextResponse.json({ error: 'Erro ao buscar registros de-para' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { cliente_de, projeto_de, cliente_para, projeto_para, bu_id, class_comercial, tipo_faturamento } = body;

    if (!cliente_de || !projeto_de || !bu_id) {
      return NextResponse.json({ error: 'Campos obrigatórios: cliente_de, projeto_de, bu_id' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO depara (cliente_de, projeto_de, cliente_para, projeto_para, bu_id, class_comercial, tipo_faturamento)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(cliente_de, projeto_de, cliente_para || '', projeto_para || '', bu_id, class_comercial || '', tipo_faturamento || '');

    return NextResponse.json({ id: result.lastInsertRowid, message: 'Registro criado com sucesso' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/depara error:', error);
    return NextResponse.json({ error: 'Erro ao criar registro de-para' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, cliente_de, projeto_de, cliente_para, projeto_para, bu_id, class_comercial, tipo_faturamento } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório para atualização' }, { status: 400 });
    }

    db.prepare(`
      UPDATE depara
      SET cliente_de = ?, projeto_de = ?, cliente_para = ?, projeto_para = ?, bu_id = ?, class_comercial = ?, tipo_faturamento = ?
      WHERE id = ?
    `).run(cliente_de, projeto_de, cliente_para || '', projeto_para || '', bu_id, class_comercial || '', tipo_faturamento || '', id);

    return NextResponse.json({ message: 'Registro atualizado com sucesso' });
  } catch (error) {
    console.error('PUT /api/depara error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar registro de-para' }, { status: 500 });
  }
}
