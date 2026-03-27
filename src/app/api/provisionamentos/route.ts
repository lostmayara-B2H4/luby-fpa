import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const ativo = searchParams.get('ativo');

    let query = `
      SELECT p.*, b.nome AS bu_nome, pc.nome AS conta_nome, pc.codigo AS conta_codigo
      FROM provisionamentos p
      LEFT JOIN bus b ON p.bu_id = b.id
      LEFT JOIN plano_contas pc ON p.conta_id = pc.id
    `;
    const params: (string | number)[] = [];

    if (ativo !== null) {
      query += ` WHERE p.ativo = ?`;
      params.push(Number(ativo));
    }

    query += ` ORDER BY p.id DESC`;

    const rows = db.prepare(query).all(...params);

    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error('GET /api/provisionamentos error:', error);
    return NextResponse.json({ error: 'Erro ao buscar provisionamentos' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();

    // Check if this is a gerar_parcelas action
    if (body.action === 'gerar_parcelas') {
      return gerarParcelas(db, body);
    }

    const { descricao, fornecedor, valor_total, data_inicio, meses_total, bu_id, conta_id, criterio } = body;

    if (!descricao || !valor_total || !data_inicio || !meses_total) {
      return NextResponse.json(
        { error: 'Campos obrigatórios: descricao, valor_total, data_inicio, meses_total' },
        { status: 400 }
      );
    }

    const result = db.prepare(`
      INSERT INTO provisionamentos (descricao, fornecedor, valor_total, data_inicio, meses_total, bu_id, conta_id, criterio)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      descricao,
      fornecedor || null,
      valor_total,
      data_inicio,
      meses_total,
      bu_id || null,
      conta_id || null,
      criterio || null
    );

    return NextResponse.json(
      { id: result.lastInsertRowid, message: 'Provisionamento criado com sucesso' },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/provisionamentos error:', error);
    return NextResponse.json({ error: 'Erro ao criar provisionamento' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const db = getDb();
    const body = await request.json();
    const { id, descricao, fornecedor, valor_total, data_inicio, meses_total, bu_id, conta_id, criterio, ativo } = body;

    if (!id) {
      return NextResponse.json(
        { error: 'ID é obrigatório para atualização' },
        { status: 400 }
      );
    }

    db.prepare(`
      UPDATE provisionamentos
      SET descricao = ?, fornecedor = ?, valor_total = ?, data_inicio = ?, meses_total = ?,
          bu_id = ?, conta_id = ?, criterio = ?, ativo = ?
      WHERE id = ?
    `).run(
      descricao,
      fornecedor || null,
      valor_total,
      data_inicio,
      meses_total,
      bu_id || null,
      conta_id || null,
      criterio || null,
      ativo !== undefined ? Number(ativo) : 1,
      id
    );

    return NextResponse.json({ message: 'Provisionamento atualizado com sucesso' });
  } catch (error) {
    console.error('PUT /api/provisionamentos error:', error);
    return NextResponse.json({ error: 'Erro ao atualizar provisionamento' }, { status: 500 });
  }
}

function gerarParcelas(db: ReturnType<typeof getDb>, body: { mes: number; ano: number }) {
  try {
    const { mes, ano } = body;

    if (!mes || !ano) {
      return NextResponse.json(
        { error: 'Campos obrigatórios: mes, ano' },
        { status: 400 }
      );
    }

    const provisionamentos = db.prepare(`
      SELECT * FROM provisionamentos WHERE ativo = 1
    `).all() as Array<{
      id: number;
      descricao: string;
      fornecedor: string | null;
      valor_total: number;
      data_inicio: string;
      meses_total: number;
      bu_id: number | null;
      conta_id: number | null;
      criterio: string | null;
    }>;

    const insert = db.prepare(`
      INSERT INTO custos_brutos (mes, ano, cenario, bu_id, conta_id, valor, criterio, fonte, descricao, fornecedor)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let count = 0;
    const errors: string[] = [];

    const generateAll = db.transaction(() => {
      for (const prov of provisionamentos) {
        try {
          // Parse data_inicio (expected format: YYYY-MM-DD or YYYY-MM)
          const parts = prov.data_inicio.split('-');
          const inicioAno = parseInt(parts[0]);
          const inicioMes = parseInt(parts[1]);

          // Check if the provisionamento has started (data_inicio <= mes/ano)
          const inicioRef = inicioAno * 12 + inicioMes;
          const atualRef = ano * 12 + mes;

          if (inicioRef > atualRef) {
            continue; // Provisionamento hasn't started yet
          }

          // Check if still within the total months
          const mesesDecorridos = atualRef - inicioRef;
          if (mesesDecorridos >= prov.meses_total) {
            continue; // Provisionamento already finished
          }

          const valorMensal = prov.valor_total / prov.meses_total;

          insert.run(
            mes,
            ano,
            'Real',
            prov.bu_id,
            prov.conta_id,
            valorMensal,
            prov.criterio,
            'Provisionamento',
            `${prov.descricao} (parcela ${mesesDecorridos + 1}/${prov.meses_total})`,
            prov.fornecedor
          );
          count++;
        } catch (err) {
          errors.push(`Provisionamento #${prov.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    });

    generateAll();

    db.prepare(`
      INSERT INTO log_processamento (modulo, acao, linhas_processadas, status, erro_detalhes)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'provisionamentos',
      'gerar_parcelas',
      count,
      errors.length > 0 ? 'PARCIAL' : 'OK',
      errors.length > 0 ? errors.slice(0, 50).join('\n') : null
    );

    return NextResponse.json({
      success: true,
      parcelas_geradas: count,
      provisionamentos_ativos: provisionamentos.length,
      erros: errors.length,
      detalhes_erros: errors.slice(0, 20),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    try {
      db.prepare(`
        INSERT INTO log_processamento (modulo, acao, status, erro_detalhes)
        VALUES (?, ?, ?, ?)
      `).run('provisionamentos', 'gerar_parcelas', 'ERRO', message);
    } catch { /* ignore logging errors */ }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
