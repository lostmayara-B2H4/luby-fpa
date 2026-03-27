import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const mes = searchParams.get('mes');
    const ano = searchParams.get('ano');
    const bu_id = searchParams.get('bu_id');
    const cenario = searchParams.get('cenario');

    let query = `
      SELECT cb.*, b.nome AS bu_nome, pc.codigo AS conta_codigo, pc.nome AS conta_nome
      FROM custos_brutos cb
      LEFT JOIN bus b ON cb.bu_id = b.id
      LEFT JOIN plano_contas pc ON cb.conta_id = pc.id
      WHERE 1=1
    `;
    const params: (string | number)[] = [];

    if (mes) {
      query += ` AND cb.mes = ?`;
      params.push(Number(mes));
    }

    if (ano) {
      query += ` AND cb.ano = ?`;
      params.push(Number(ano));
    }

    if (bu_id) {
      query += ` AND cb.bu_id = ?`;
      params.push(Number(bu_id));
    }

    if (cenario) {
      query += ` AND cb.cenario = ?`;
      params.push(cenario);
    }

    query += ` ORDER BY cb.ano DESC, cb.mes DESC, b.nome ASC`;

    const rows = db.prepare(query).all(...params);

    const bus = db.prepare('SELECT id, nome FROM bus WHERE ativo = 1 ORDER BY nome').all();
    const contas = db.prepare('SELECT id, codigo, nome FROM plano_contas WHERE ativo = 1 ORDER BY codigo').all();

    return NextResponse.json({
      data: rows,
      filters: {
        bus,
        contas,
        cenarios: ['Real', 'Budget', 'Forecast'],
      },
    });
  } catch (error) {
    console.error('GET /api/custos error:', error);
    return NextResponse.json({ error: 'Erro ao buscar custos' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor } = body;

    if (!mes || !ano || !valor) {
      return NextResponse.json({ error: 'Campos obrigatórios: mes, ano, valor' }, { status: 400 });
    }

    const stmt = db.prepare(`
      INSERT INTO custos_brutos (mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      Number(mes),
      Number(ano),
      cenario || 'Real',
      bu_id ? Number(bu_id) : null,
      conta_id ? Number(conta_id) : null,
      Number(valor),
      criterio || null,
      fonte || null,
      descricao || null,
      fornecedor || null
    );

    return NextResponse.json({ id: result.lastInsertRowid, message: 'Custo criado com sucesso' }, { status: 201 });
  } catch (error) {
    console.error('POST /api/custos error:', error);
    return NextResponse.json({ error: 'Erro ao criar custo' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID é obrigatório' }, { status: 400 });
    }

    const existing = db.prepare('SELECT id FROM custos_brutos WHERE id = ?').get(Number(id));
    if (!existing) {
      return NextResponse.json({ error: 'Custo não encontrado' }, { status: 404 });
    }

    const stmt = db.prepare(`
      UPDATE custos_brutos
      SET mes = ?, ano = ?, cenario = ?, bu_id = ?, conta_id = ?, valor = ?, criterio = ?, fonte = ?, descricao = ?, fornecedor = ?
      WHERE id = ?
    `);

    stmt.run(
      Number(mes),
      Number(ano),
      cenario || 'Real',
      bu_id ? Number(bu_id) : null,
      conta_id ? Number(conta_id) : null,
      Number(valor),
      criterio || null,
      fonte || null,
      descricao || null,
      fornecedor || null,
      Number(id)
    );

    return NextResponse.json({ message: 'Custo atualizado com sucesso' });
  } catch (error) {
    console.error('PUT /api/custos error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar custo' }, { status: 500 });
  }
}
