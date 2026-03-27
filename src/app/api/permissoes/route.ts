import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = getDb();

    const rows = db.prepare(`
      SELECT id, usuario, role, bus_permitidas, ativo, criado_em
      FROM permissoes
      ORDER BY usuario ASC
    `).all();

    const stats = db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN ativo = 1 THEN 1 ELSE 0 END) AS ativos,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins,
        SUM(CASE WHEN role = 'finance' THEN 1 ELSE 0 END) AS financeiros,
        SUM(CASE WHEN role = 'viewer' THEN 1 ELSE 0 END) AS viewers
      FROM permissoes
    `).get();

    return NextResponse.json({
      data: rows,
      stats,
      roles: ['admin', 'finance', 'viewer'],
    });
  } catch (error) {
    console.error('GET /api/permissoes error:', error);
    return NextResponse.json({ error: 'Erro ao buscar permissões' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { usuario, senha_hash, role, bus_permitidas } = body;

    if (!usuario || !senha_hash) {
      return NextResponse.json({ error: 'Campos obrigatórios: usuario, senha_hash' }, { status: 400 });
    }

    const validRoles = ['admin', 'finance', 'viewer'];
    if (role && !validRoles.includes(role)) {
      return NextResponse.json({ error: `Role inválido. Valores permitidos: ${validRoles.join(', ')}` }, { status: 400 });
    }

    const existing = db.prepare('SELECT id FROM permissoes WHERE usuario = ?').get(usuario);
    if (existing) {
      return NextResponse.json({ error: 'Já existe um usuário com este nome' }, { status: 409 });
    }

    const stmt = db.prepare(`
      INSERT INTO permissoes (usuario, senha_hash, role, bus_permitidas)
      VALUES (?, ?, ?, ?)
    `);

    const result = stmt.run(
      usuario,
      senha_hash,
      role || 'viewer',
      bus_permitidas || null
    );

    return NextResponse.json({ id: result.lastInsertRowid, message: 'Usuário criado com sucesso' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/permissoes error:', error);
    return NextResponse.json({ error: 'Erro ao criar usuário' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, role, bus_permitidas, ativo } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório' }, { status: 400 });
    }

    const existing = db.prepare('SELECT id FROM permissoes WHERE id = ?').get(Number(id));
    if (!existing) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    const validRoles = ['admin', 'finance', 'viewer'];
    if (role && !validRoles.includes(role)) {
      return NextResponse.json({ error: `Role inválido. Valores permitidos: ${validRoles.join(', ')}` }, { status: 400 });
    }

    const stmt = db.prepare(`
      UPDATE permissoes
      SET role = COALESCE(?, role),
          bus_permitidas = COALESCE(?, bus_permitidas),
          ativo = COALESCE(?, ativo)
      WHERE id = ?
    `);

    stmt.run(
      role || null,
      bus_permitidas !== undefined ? bus_permitidas : null,
      ativo !== undefined ? Number(ativo) : null,
      Number(id)
    );

    return NextResponse.json({ message: 'Permissão atualizada com sucesso' });
  } catch (error) {
    console.error('PUT /api/permissoes error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar permissão' }, { status: 500 });
  }
}
