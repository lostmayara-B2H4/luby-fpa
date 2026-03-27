import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const colaborador = searchParams.get('colaborador') || '';

    let query = `
      SELECT d.*, b.nome AS bu_nome
      FROM depara_dt d
      LEFT JOIN bus b ON d.bu_id = b.id
    `;
    const params: string[] = [];

    if (colaborador) {
      query += ` WHERE d.colaborador LIKE ?`;
      params.push(`%${colaborador}%`);
    }

    query += ` ORDER BY d.id DESC`;

    const rows = db.prepare(query).all(...params);

    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error('GET /api/depara-dt error:', error);
    return NextResponse.json({ error: 'Erro ao buscar registros depara_dt' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { colaborador, lider_bu, bu_id, vigente_de, vigente_ate } = body;

    if (!colaborador || !bu_id) {
      return NextResponse.json(
        { error: 'Campos obrigatórios: colaborador, bu_id' },
        { status: 400 }
      );
    }

    const result = db.prepare(`
      INSERT INTO depara_dt (colaborador, lider_bu, bu_id, vigente_de, vigente_ate)
      VALUES (?, ?, ?, ?, ?)
    `).run(colaborador, lider_bu || null, bu_id, vigente_de || null, vigente_ate || null);

    return NextResponse.json(
      { id: result.lastInsertRowid, message: 'Registro criado com sucesso' },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/depara-dt error:', error);
    return NextResponse.json({ error: 'Erro ao criar registro depara_dt' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, colaborador, lider_bu, bu_id, vigente_de, vigente_ate } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'ID é obrigatório para atualização' },
        { status: 400 }
      );
    }

    db.prepare(`
      UPDATE depara_dt
      SET colaborador = ?, lider_bu = ?, bu_id = ?, vigente_de = ?, vigente_ate = ?
      WHERE id = ?
    `).run(colaborador, lider_bu || null, bu_id, vigente_de || null, vigente_ate || null, id);

    return NextResponse.json({ message: 'Registro atualizado com sucesso' });
  } catch (error) {
    console.error('PUT /api/depara-dt error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar registro depara_dt' }, { status: 500 });
  }
}
