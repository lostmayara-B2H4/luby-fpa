'use client';

import { Fragment, useEffect, useState, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { formatCurrency, formatPercent } from '@/lib/utils';

interface KPIs {
  receita_bruta: number;
  receita_liquida: number;
  ebitda: number;
  margem_ebitda: number;
}

interface PlBuItem {
  bu: string;
  receita: number;
  custos: number;
  margem: number;
}

interface DreChild {
  nivel_2: string;
  valor: number;
}

interface DreItem {
  nivel_1: string;
  valor: number;
  children: DreChild[];
}

interface DashboardData {
  kpis: KPIs;
  pl_por_bu: PlBuItem[];
  dre: DreItem[];
  bus: string[];
  filtros: { mes: number; ano: number; cenario: string; bu: string | null };
}

const MESES = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
];

const CENARIOS = ['Real', 'Budget', 'Forecast'];
const ANOS = [2024, 2025, 2026];

function KpiCard({
  title,
  value,
  color,
  isPercent = false,
}: {
  title: string;
  value: number;
  color: 'blue' | 'green' | 'purple' | 'orange';
  isPercent?: boolean;
}) {
  const colorMap = {
    blue: {
      border: 'border-blue-500/30',
      bg: 'bg-blue-500/10',
      text: 'text-blue-400',
      icon: 'text-blue-500',
    },
    green: {
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-400',
      icon: 'text-emerald-500',
    },
    purple: {
      border: 'border-purple-500/30',
      bg: 'bg-purple-500/10',
      text: 'text-purple-400',
      icon: 'text-purple-500',
    },
    orange: {
      border: 'border-orange-500/30',
      bg: 'bg-orange-500/10',
      text: 'text-orange-400',
      icon: 'text-orange-500',
    },
  };

  const c = colorMap[color];

  return (
    <div
      className={`rounded-xl border ${c.border} ${c.bg} bg-gray-900 p-6 transition-all hover:scale-[1.02]`}
    >
      <p className="text-sm font-medium text-gray-400 uppercase tracking-wider">
        {title}
      </p>
      <p className={`mt-3 text-3xl font-bold ${c.text}`}>
        {isPercent ? formatPercent(value) : formatCurrency(value)}
      </p>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 p-6 animate-pulse">
      <div className="h-4 w-24 bg-gray-700 rounded" />
      <div className="mt-4 h-8 w-40 bg-gray-700 rounded" />
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="animate-pulse space-y-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="h-10 bg-gray-800 rounded" />
      ))}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatTooltipValue(value: any) {
  return formatCurrency(value);
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [mes, setMes] = useState(2);
  const [ano, setAno] = useState(2026);
  const [cenario, setCenario] = useState('Real');
  const [buFilter, setBuFilter] = useState('');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        mes: String(mes),
        ano: String(ano),
        cenario,
      });
      if (buFilter) params.set('bu', buFilter);

      const res = await fetch(`/api/dashboard?${params.toString()}`);
      if (!res.ok) throw new Error('Erro ao carregar dados');

      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido');
    } finally {
      setLoading(false);
    }
  }, [mes, ano, cenario, buFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const selectClasses =
    'rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors';

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Dashboard FP&A
              </h1>
              <p className="mt-1 text-sm text-gray-400">
                Visao consolidada de resultados financeiros
              </p>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={mes}
                onChange={(e) => setMes(Number(e.target.value))}
                className={selectClasses}
              >
                {MESES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={ano}
                onChange={(e) => setAno(Number(e.target.value))}
                className={selectClasses}
              >
                {ANOS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                value={cenario}
                onChange={(e) => setCenario(e.target.value)}
                className={selectClasses}
              >
                {CENARIOS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={buFilter}
                onChange={(e) => setBuFilter(e.target.value)}
                className={selectClasses}
              >
                <option value="">Todas as BUs</option>
                {(data?.bus || []).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Error */}
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-400">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <section>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loading ? (
              <>
                <KpiSkeleton />
                <KpiSkeleton />
                <KpiSkeleton />
                <KpiSkeleton />
              </>
            ) : data ? (
              <>
                <KpiCard
                  title="Receita Bruta"
                  value={data.kpis.receita_bruta}
                  color="blue"
                />
                <KpiCard
                  title="Receita Liquida"
                  value={data.kpis.receita_liquida}
                  color="green"
                />
                <KpiCard
                  title="EBITDA"
                  value={data.kpis.ebitda}
                  color="purple"
                />
                <KpiCard
                  title="Margem EBITDA"
                  value={data.kpis.margem_ebitda}
                  color="orange"
                  isPercent
                />
              </>
            ) : null}
          </div>
        </section>

        {/* Chart: P&L por BU */}
        <section className="rounded-xl border border-gray-800 bg-gray-900 p-6">
          <h2 className="mb-6 text-lg font-semibold text-white">
            P&L por Business Unit
          </h2>
          {loading ? (
            <div className="h-80 animate-pulse rounded bg-gray-800" />
          ) : data && data.pl_por_bu.length > 0 ? (
            isMounted ? (
              <ResponsiveContainer width="100%" height={380}>
                <BarChart
                  data={data.pl_por_bu}
                  margin={{ top: 5, right: 20, left: 20, bottom: 60 }}
                >
                  <XAxis
                    dataKey="bu"
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    angle={-35}
                    textAnchor="end"
                    interval={0}
                    height={80}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    tickFormatter={(v: number) =>
                      `${(v / 1000).toFixed(0)}k`
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#f3f4f6',
                    }}
                    formatter={formatTooltipValue}
                  />
                  <Legend wrapperStyle={{ color: '#d1d5db' }} />
                  <Bar
                    dataKey="receita"
                    name="Receita"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="custos"
                    name="Custos"
                    fill="#ef4444"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[380px] animate-pulse rounded bg-gray-800" />
            )
          ) : (
            <p className="text-center text-gray-500 py-12">
              Nenhum dado encontrado para os filtros selecionados.
            </p>
          )}
        </section>

        {/* DRE Table */}
        <section className="rounded-xl border border-gray-800 bg-gray-900 p-6">
          <h2 className="mb-6 text-lg font-semibold text-white">
            DRE - Demonstrativo de Resultados
          </h2>
          {loading ? (
            <TableSkeleton />
          ) : data && data.dre.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="py-3 px-4 text-sm font-semibold text-gray-300 uppercase tracking-wider">
                      Conta
                    </th>
                    <th className="py-3 px-4 text-right text-sm font-semibold text-gray-300 uppercase tracking-wider">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {data.dre.map((item) => (
                    <Fragment key={`dre-${item.nivel_1}`}>
                      {/* Nivel 1 row */}
                      <tr
                        className="bg-gray-800/50 hover:bg-gray-800"
                      >
                        <td className="py-3 px-4 font-bold text-white">
                          {item.nivel_1}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold tabular-nums ${
                            item.valor >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatCurrency(item.valor)}
                        </td>
                      </tr>
                      {/* Nivel 2 rows */}
                      {item.children.map((child) => (
                        <tr
                          key={`n2-${item.nivel_1}-${child.nivel_2}`}
                          className="hover:bg-gray-800/30"
                        >
                          <td className="py-2.5 pl-10 pr-4 text-sm text-gray-300">
                            {child.nivel_2}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right text-sm tabular-nums ${
                              child.valor >= 0
                                ? 'text-emerald-300'
                                : 'text-red-300'
                            }`}
                          >
                            {formatCurrency(child.valor)}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-center text-gray-500 py-12">
              Nenhum dado encontrado para os filtros selecionados.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
