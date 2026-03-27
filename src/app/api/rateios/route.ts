import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

// ──────────────────────────────────────────────────────────
// GET /api/rateios?mes=X&ano=Y
// Retorna os rateios calculados para o período com resumo de validação
// ──────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const mes = parseInt(searchParams.get('mes') || String(new Date().getMonth() + 1));
    const ano = parseInt(searchParams.get('ano') || String(new Date().getFullYear()));

    // Buscar rateios com nome da BU via JOIN
    const rows = db.prepare(`
      SELECT r.*, b.nome AS bu_nome, b.tipo AS bu_tipo, b.pais AS bu_pais
      FROM rateios r
      LEFT JOIN bus b ON r.bu_id = b.id
      WHERE r.mes = ? AND r.ano = ?
      ORDER BY r.colaborador, r.projeto
    `).all(mes, ano);

    // Calcular métricas de validação
    const somaHcPonderado = (rows as { hc_ponderado: number }[])
      .reduce((sum, r) => sum + (r.hc_ponderado || 0), 0);

    const somaRateioGeral = (rows as { rateio_geral: number }[])
      .reduce((sum, r) => sum + (r.rateio_geral || 0), 0);

    const totalRegistros = rows.length;

    // Verificar se o rateio já foi processado (hc_ponderado > 0 em algum registro)
    const processado = (rows as { hc_ponderado: number }[]).some(r => r.hc_ponderado > 0);

    return NextResponse.json({
      data: rows,
      resumo: {
        mes,
        ano,
        total_registros: totalRegistros,
        soma_hc_ponderado: somaHcPonderado,
        soma_rateio_geral: somaRateioGeral,
        rateio_geral_valido: totalRegistros === 0 || Math.abs(somaRateioGeral - 1.0) < 0.001,
        processado,
      },
    });
  } catch (error) {
    console.error('GET /api/rateios error:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar rateios' },
      { status: 500 }
    );
  }
}
