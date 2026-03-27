import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const bu_id = searchParams.get('bu_id');
    const cargo = searchParams.get('cargo');
    const status = searchParams.get('status');

    let query = `
      SELECT c.*, b.nome AS bu_nome
      FROM colaboradores c
      LEFT JOIN bus b ON c.bu_id = b.id
      WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (bu_id) {
      query += ` AND c.bu_id = ?`;
      params.push(Number(bu_id));
    }

    if (cargo) {
      query += ` AND c.cargo = ?`;
      params.push(cargo);
    }

    if (status) {
      query += ` AND c.status = ?`;
      params.push(status);
    }

    query += ` ORDER BY c.nome ASC`;

    const rows = db.prepare(query).all(...params);

    // Fetch distinct values for filter dropdowns
    const bus = db.prepare('SELECT id, nome FROM bus WHERE ativo = 1 ORDER BY nome').all();
    const cargos = db.prepare('SELECT DISTINCT cargo FROM colaboradores ORDER BY cargo').all() as { cargo: string }[];

    return NextResponse.json({
      data: rows,
      filters: {
        bus,
        cargos: cargos.map((c) => c.cargo),
      },
    });
  } catch (error) {
    console.error('GET /api/colaboradores error:', error);
    return NextResponse.json({ error: 'Erro ao buscar colaboradores' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { nome, cargo, nivel, bu_id, tipo_contrato, valor_hora, status, data_admissao, lider_bu } = body;

    if (!nome || !cargo || !bu_id) {
      return NextResponse.json({ error: 'Campos obrigatórios: nome, cargo, bu_id' }, { status: 400 });
    }

    const result = db.prepare(`
      INSERT INTO colaboradores (nome, cargo, nivel, bu_id, tipo_contrato, valor_hora, status, data_admissao, lider_bu)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nome,
      cargo,
      nivel || '',
      bu_id,
      tipo_contrato || 'CLT',
      valor_hora ?? null,
      status || 'Ativo',
      data_admissao || null,
      lider_bu || null
    );

    return NextResponse.json({ id: result.lastInsertRowid, message: 'Colaborador criado com sucesso' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/colaboradores error:', error);
    return NextResponse.json({ error: 'Erro ao criar colaborador' }, { status: 500 });
  }
}
