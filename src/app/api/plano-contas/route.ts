import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();

    const rows = db.prepare(`
      SELECT pc.*, parent.nome AS parent_nome
      FROM plano_contas pc
      LEFT JOIN plano_contas parent ON pc.parent_id = parent.id
      ORDER BY pc.codigo ASC
    `).all();

    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error('GET /api/plano-contas error:', error);
    return NextResponse.json({ error: 'Erro ao buscar plano de contas' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { codigo, nome, parent_id, nivel, tipo, criterio_rateio, cod_dre } = body;

    if (!codigo || !nome || !tipo) {
      return NextResponse.json({ error: 'Campos obrigatórios: codigo, nome, tipo' }, { status: 400 });
    }

    const existing = db.prepare('SELECT id FROM plano_contas WHERE codigo = ?').get(codigo);
    if (existing) {
      return NextResponse.json({ error: 'Já existe uma conta com este código' }, { status: 409 });
    }

    const stmt = db.prepare(`
      INSERT INTO plano_contas (codigo, nome, parent_id, nivel, tipo, criterio_rateio, cod_dre)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      codigo,
      nome,
      parent_id ? Number(parent_id) : null,
      Number(nivel) || 1,
      tipo,
      criterio_rateio || null,
      cod_dre || null
    );

    return NextResponse.json({ id: result.lastInsertRowid, message: 'Conta criada com sucesso' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/plano-contas error:', error);
    return NextResponse.json({ error: 'Erro ao criar conta' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, codigo, nome, parent_id, nivel, tipo, criterio_rateio, cod_dre, ativo } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório' }, { status: 400 });
    }

    const existing = db.prepare('SELECT id FROM plano_contas WHERE id = ?').get(Number(id));
    if (!existing) {
      return NextResponse.json({ error: 'Conta não encontrada' }, { status: 404 });
    }

    // Check for duplicate codigo (excluding current record)
    if (codigo) {
      const duplicate = db.prepare('SELECT id FROM plano_contas WHERE codigo = ? AND id != ?').get(codigo, Number(id));
      if (duplicate) {
        return NextResponse.json({ error: 'Já existe outra conta com este código' }, { status: 409 });
      }
    }

    const stmt = db.prepare(`
      UPDATE plano_contas
      SET codigo = ?, nome = ?, parent_id = ?, nivel = ?, tipo = ?, criterio_rateio = ?, cod_dre = ?, ativo = ?
      WHERE id = ?
    `);

    stmt.run(
      codigo,
      nome,
      parent_id ? Number(parent_id) : null,
      Number(nivel) || 1,
      tipo,
      criterio_rateio || null,
      cod_dre || null,
      ativo !== undefined ? Number(ativo) : 1,
      Number(id)
    );

    return NextResponse.json({ message: 'Conta atualizada com sucesso' });
  } catch (error) {
    console.error('PUT /api/plano-contas error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar conta' }, { status: 500 });
  }
}
