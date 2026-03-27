import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';

    let query = `
      SELECT d.*, b.nome AS bu_nome
      FROM depara d
      LEFT JOIN bus b ON d.bu_id = b.id
    `;
    const params: string[] = [];

    if (search) {
      query += ` WHERE d.cliente_de LIKE ? OR d.projeto_de LIKE ?`;
      params.push(`%${search}%`, `%${search}%`);
    }

    query += ` ORDER BY d.id DESC`;

    const rows = db.prepare(query).all(...params);

    // Count unmapped records (where cliente_para or projeto_para is empty)
    const unmappedCount = db.prepare(`
      SELECT COUNT(*) AS count FROM depara
      WHERE cliente_para = '' OR projeto_para = '' OR cliente_para IS NULL OR projeto_para IS NULL
    `).get() as { count: number };

    return NextResponse.json({
      data: rows,
      unmapped_count: unmappedCount?.count ?? 0,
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
