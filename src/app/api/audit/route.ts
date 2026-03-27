import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// ──────────────────────────────────────────────────────────
// GET /api/audit
// Retorna todos os registros de log_processamento para auditoria
// ──────────────────────────────────────────────────────────

export async function GET() {
  try {
    const db = getDb();

    const rows = db.prepare(`
      SELECT * FROM log_processamento
      ORDER BY criado_em DESC
    `).all();

    const count = rows.length;

    return NextResponse.json({
      data: rows,
      count,
    });
  } catch (error) {
    console.error('GET /api/audit error:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar logs de processamento' },
      { status: 500 }
    );
  }
}
