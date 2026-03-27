"use client";

import { useState, useCallback } from "react";
import {
  Calculator,
  Play,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  TrendingUp,
  Users,
  Hash,
} from "lucide-react";

interface RateioRow {
  id: number;
  colaborador: string;
  bu_nome: string;
  bu_tipo: string;
  cliente: string;
  projeto: string;
  horas_geral: number;
  horas_proj: number;
  hc_ponderado: number;
  rateio_geral: number;
  rateio_bu: number;
  rateio_br_us: number;
  rateio_outsourcing: number;
}

interface Resumo {
  mes: number;
  ano: number;
  total_registros: number;
  soma_hc_ponderado: number;
  soma_rateio_geral: number;
  rateio_geral_valido: boolean;
  processado: boolean;
}

interface ProgressData {
  step: number;
  total: number;
  message: string;
  validation?: {
    soma_rateio_geral: number;
    soma_hc_ponderado: number;
    rateio_geral_valido: boolean;
    rateio_bu_valido: boolean;
    total_registros: number;
  };
}

export default function RateiosPage() {
  const now = new Date();
  const [mes, setMes] = useState(now.getMonth() + 1);
  const [ano, setAno] = useState(now.getFullYear());
  const [rows, setRows] = useState<RateioRow[]>([]);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRateios = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/rateios?mes=${mes}&ano=${ano}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao buscar rateios");
      setRows(json.data);
      setResumo(json.resumo);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [mes, ano]);

  const processarRateios = async () => {
    setProcessing(true);
    setProgress(null);
    setError(null);

    try {
      const res = await fetch("/api/rateios/processar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mes, ano }),
      });

      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Erro no processamento");
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Stream não disponível");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        let eventType = "";
        for (const line of lines) {
          if (line.startsWith("event: ")) {
            eventType = line.slice(7);
          } else if (line.startsWith("data: ")) {
            const data = JSON.parse(line.slice(6));
            if (eventType === "progress") {
              setProgress(data as ProgressData);
            } else if (eventType === "complete") {
              setProgress({
                step: 6,
                total: 6,
                message: `Processamento concluído! ${data.total_registros} registros.`,
              });
            } else if (eventType === "error") {
              throw new Error(data.message);
            }
          }
        }
      }

      // Recarregar dados após processamento
      await fetchRateios();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setProcessing(false);
    }
  };

  const meses = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];

  const formatPercent = (val: number) => {
    if (!val && val !== 0) return "—";
    return (val * 100).toFixed(2) + "%";
  };

  const formatNum = (val: number, decimals = 4) => {
    if (!val && val !== 0) return "—";
    return val.toFixed(decimals);
  };

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      <div className="max-w-[1600px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Calculator className="w-7 h-7 text-blue-400" />
            <h1 className="text-2xl font-bold text-gray-100">Motor de Rateios</h1>
          </div>
        </div>

        {/* Controls */}
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-5">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1.5">Mês</label>
              <select
                value={mes}
                onChange={(e) => setMes(parseInt(e.target.value))}
                className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {meses.map((nome, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-1.5">Ano</label>
              <select
                value={ano}
                onChange={(e) => setAno(parseInt(e.target.value))}
                className="px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {[2024, 2025, 2026].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={processarRateios}
              disabled={processing}
              className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {processing ? "Processando..." : "Processar Rateios"}
            </button>
            <button
              onClick={fetchRateios}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-300 text-sm font-medium rounded-lg transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              Carregar
            </button>
          </div>

          {/* Progress Bar */}
          {processing && progress && (
            <div className="mt-4 space-y-2">
              <div className="flex justify-between text-sm text-gray-400">
                <span>{progress.message}</span>
                <span>
                  {progress.step}/{progress.total}
                </span>
              </div>
              <div className="w-full bg-gray-700 rounded-full h-2.5">
                <div
                  className="bg-blue-500 h-2.5 rounded-full transition-all duration-300"
                  style={{ width: `${(progress.step / progress.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-xl p-4 flex items-center gap-3">
            <XCircle className="w-5 h-5 text-red-400 shrink-0" />
            <p className="text-red-300 text-sm">{error}</p>
          </div>
        )}

        {/* Validation Summary */}
        {resumo && resumo.processado && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <Hash className="w-4 h-4 text-blue-400" />
                <span className="text-sm text-gray-400">Total Registros</span>
              </div>
              <p className="text-2xl font-bold text-gray-100">{resumo.total_registros}</p>
            </div>
            <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-4 h-4 text-purple-400" />
                <span className="text-sm text-gray-400">Soma HC Ponderado</span>
              </div>
              <p className="text-2xl font-bold text-gray-100">
                {formatNum(resumo.soma_hc_ponderado, 4)}
              </p>
            </div>
            <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                {resumo.rateio_geral_valido ? (
                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400" />
                )}
                <span className="text-sm text-gray-400">Soma Rateio Geral</span>
              </div>
              <p
                className={`text-2xl font-bold ${
                  resumo.rateio_geral_valido ? "text-green-400" : "text-red-400"
                }`}
              >
                {formatNum(resumo.soma_rateio_geral, 6)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {resumo.rateio_geral_valido ? "Soma = 1.0" : "DIVERGENTE de 1.0"}
              </p>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && rows.length === 0 && !error && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-12 text-center">
            <Users className="w-12 h-12 text-gray-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-400 mb-2">Nenhum rateio encontrado</h3>
            <p className="text-sm text-gray-500 mb-4">
              Clique em &quot;Processar Rateios&quot; para calcular os rateios do periodo ou
              &quot;Carregar&quot; para buscar rateios existentes.
            </p>
          </div>
        )}

        {/* Results Table */}
        {rows.length > 0 && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-gray-700">
              <h2 className="text-lg font-semibold text-gray-100">
                Resultados — {meses[mes - 1]} {ano}
              </h2>
              <p className="text-sm text-gray-400">{rows.length} registros</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-750 border-b border-gray-700">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Colaborador
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      BU
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Cliente
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Projeto
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      H. Geral
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      H. Proj
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      HC Pond.
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Rat. Geral
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Rat. BU
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-750 transition-colors">
                      <td className="px-4 py-3 text-gray-200 font-medium">{row.colaborador}</td>
                      <td className="px-4 py-3 text-gray-300">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-700 text-gray-300">
                          {row.bu_nome}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-300">{row.cliente}</td>
                      <td className="px-4 py-3 text-gray-300">{row.projeto}</td>
                      <td className="px-4 py-3 text-right text-gray-300 font-mono">
                        {formatNum(row.horas_geral, 1)}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-300 font-mono">
                        {formatNum(row.horas_proj, 1)}
                      </td>
                      <td className="px-4 py-3 text-right text-blue-300 font-mono font-medium">
                        {formatNum(row.hc_ponderado, 4)}
                      </td>
                      <td className="px-4 py-3 text-right text-green-300 font-mono font-medium">
                        {formatPercent(row.rateio_geral)}
                      </td>
                      <td className="px-4 py-3 text-right text-purple-300 font-mono font-medium">
                        {formatPercent(row.rateio_bu)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
