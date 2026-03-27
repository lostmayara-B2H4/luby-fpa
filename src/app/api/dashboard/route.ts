import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

interface BaseDreRow {
  bu_nome: string;
  nivel_1: string;
  nivel_2: string | null;
  conta_nome: string;
  valor: number;
}

interface ReceitaRow {
  receita_bruta: number;
  receita_liquida: number;
}

interface PlByBuRow {
  bu: string;
  receita: number;
  custos: number;
}

interface DreAggRow {
  nivel_1: string;
  nivel_2: string | null;
  valor: number;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const mes = parseInt(searchParams.get('mes') || '2');
    const ano = parseInt(searchParams.get('ano') || '2026');
    const cenario = searchParams.get('cenario') || 'Real';
    const bu = searchParams.get('bu') || null;

    const db = getDb();

    // ── KPIs ──
    let receitaQuery = `
      SELECT
        COALESCE(SUM(receita_bruta), 0) AS receita_bruta,
        COALESCE(SUM(receita_liquida), 0) AS receita_liquida
      FROM receitas r
      JOIN bus b ON r.bu_id = b.id
      WHERE r.mes = ? AND r.ano = ?
    `;
    const receitaParams: (string | number)[] = [mes, ano];

    if (bu) {
      receitaQuery += ' AND b.nome = ?';
      receitaParams.push(bu);
    }

    const receita = db.prepare(receitaQuery).get(...receitaParams) as ReceitaRow;

    let custosQuery = `
      SELECT COALESCE(SUM(ABS(d.valor)), 0) AS total_custos
      FROM base_dre d
      WHERE d.mes = ? AND d.ano = ? AND d.cenario = ?
        AND d.nivel_1 NOT IN ('Receita Bruta', 'Receita Líquida')
        AND d.valor < 0
    `;
    const custosParams: (string | number)[] = [mes, ano, cenario];

    if (bu) {
      custosQuery += ' AND d.bu_nome = ?';
      custosParams.push(bu);
    }

    const custosResult = db.prepare(custosQuery).get(...custosParams) as { total_custos: number };
    const totalCustos = custosResult.total_custos;

    const receitaBruta = receita.receita_bruta;
    const receitaLiquida = receita.receita_liquida;
    const ebitda = receitaLiquida - totalCustos;
    const margemEbitda = receitaLiquida > 0 ? ebitda / receitaLiquida : 0;

    const kpis = {
      receita_bruta: receitaBruta,
      receita_liquida: receitaLiquida,
      ebitda,
      margem_ebitda: margemEbitda,
    };

    // ── P&L por BU ──
    let plQuery = `
      SELECT
        b.nome AS bu,
        COALESCE(SUM(CASE WHEN d.valor > 0 THEN d.valor ELSE 0 END), 0) AS receita,
        COALESCE(SUM(CASE WHEN d.valor < 0 THEN ABS(d.valor) ELSE 0 END), 0) AS custos
      FROM base_dre d
      JOIN bus b ON d.bu_nome = b.nome
      WHERE d.mes = ? AND d.ano = ? AND d.cenario = ?
    `;
    const plParams: (string | number)[] = [mes, ano, cenario];

    if (bu) {
      plQuery += ' AND b.nome = ?';
      plParams.push(bu);
    }

    plQuery += ' GROUP BY b.nome ORDER BY receita DESC';

    const plRows = db.prepare(plQuery).all(...plParams) as PlByBuRow[];
    const plPorBu = plRows.map((row) => ({
      bu: row.bu,
      receita: row.receita,
      custos: row.custos,
      margem: row.receita > 0 ? (row.receita - row.custos) / row.receita : 0,
    }));

    // ── DRE Hierárquica ──
    let dreQuery = `
      SELECT
        nivel_1,
        nivel_2,
        COALESCE(SUM(valor), 0) AS valor
      FROM base_dre
      WHERE mes = ? AND ano = ? AND cenario = ?
    `;
    const dreParams: (string | number)[] = [mes, ano, cenario];

    if (bu) {
      dreQuery += ' AND bu_nome = ?';
      dreParams.push(bu);
    }

    dreQuery += ' GROUP BY nivel_1, nivel_2 ORDER BY nivel_1, nivel_2';

    const dreRows = db.prepare(dreQuery).all(...dreParams) as DreAggRow[];

    // Build hierarchical structure
    const dreMap = new Map<string, { nivel_1: string; valor: number; children: { nivel_2: string; valor: number }[] }>();

    for (const row of dreRows) {
      if (!dreMap.has(row.nivel_1)) {
        dreMap.set(row.nivel_1, { nivel_1: row.nivel_1, valor: 0, children: [] });
      }
      const parent = dreMap.get(row.nivel_1)!;

      if (row.nivel_2) {
        parent.children.push({ nivel_2: row.nivel_2, valor: row.valor });
      }
      parent.valor += row.valor;
    }

    const dre = Array.from(dreMap.values());

    // ── BU list for filters ──
    const buList = (db.prepare('SELECT nome FROM bus WHERE ativo = 1 ORDER BY nome').all() as { nome: string }[])
      .map((r) => r.nome);

    return NextResponse.json({
      kpis,
      pl_por_bu: plPorBu,
      dre,
      bus: buList,
      filtros: { mes, ano, cenario, bu },
    });
  } catch (error) {
    console.error('Dashboard API error:', error);
    return NextResponse.json(
      { error: 'Erro ao carregar dados do dashboard' },
      { status: 500 }
    );
  }
}
