"use client";

import { useState, useEffect } from "react";
import {
  ClipboardList,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  FileText,
  Layers,
} from "lucide-react";

interface LogRow {
  id: number;
  modulo: string;
  acao: string;
  arquivo_nome: string | null;
  linhas_processadas: number;
  status: string;
  erro_detalhes: string | null;
  hash_sha256: string | null;
  criado_em: string;
}

export default function AuditPage() {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/audit");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao buscar logs");
      setLogs(json.data);
      setCount(json.count);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const statusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === "ok") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-900/40 text-green-400 border border-green-800">
          <CheckCircle2 className="w-3 h-3" />
          OK
        </span>
      );
    }
    if (s === "erro" || s === "error") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-900/40 text-red-400 border border-red-800">
          <XCircle className="w-3 h-3" />
          Erro
        </span>
      );
    }
    // Alerta, Parcial, etc.
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-yellow-900/40 text-yellow-400 border border-yellow-800">
        <AlertTriangle className="w-3 h-3" />
        {status}
      </span>
    );
  };

  const formatDateTime = (dt: string | null) => {
    if (!dt) return "—";
    try {
      const date = new Date(dt.includes("T") ? dt : dt.replace(" ", "T"));
      return date.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return dt;
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      <div className="max-w-[1400px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ClipboardList className="w-7 h-7 text-blue-400" />
            <div>
              <h1 className="text-2xl font-bold text-gray-100">Auditoria</h1>
              <p className="text-sm text-gray-500">
                Log de processamento do sistema
              </p>
            </div>
          </div>
          <button
            onClick={fetchLogs}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 disabled:opacity-50 text-gray-300 text-sm font-medium rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Layers className="w-4 h-4 text-blue-400" />
              <span className="text-sm text-gray-400">Total de Logs</span>
            </div>
            <p className="text-2xl font-bold text-gray-100">{count}</p>
          </div>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-4 h-4 text-green-400" />
              <span className="text-sm text-gray-400">Sucesso</span>
            </div>
            <p className="text-2xl font-bold text-green-400">
              {logs.filter((l) => l.status.toLowerCase() === "ok").length}
            </p>
          </div>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <XCircle className="w-4 h-4 text-red-400" />
              <span className="text-sm text-gray-400">Erros</span>
            </div>
            <p className="text-2xl font-bold text-red-400">
              {logs.filter((l) => l.status.toLowerCase() === "erro" || l.status.toLowerCase() === "error").length}
            </p>
          </div>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-yellow-400" />
              <span className="text-sm text-gray-400">Alertas</span>
            </div>
            <p className="text-2xl font-bold text-yellow-400">
              {logs.filter((l) => !["ok", "erro", "error"].includes(l.status.toLowerCase())).length}
            </p>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-xl p-4 flex items-center gap-3">
            <XCircle className="w-5 h-5 text-red-400 shrink-0" />
            <p className="text-red-300 text-sm">{error}</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && logs.length === 0 && !error && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-12 text-center">
            <FileText className="w-12 h-12 text-gray-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-400 mb-2">Nenhum log encontrado</h3>
            <p className="text-sm text-gray-500">
              Os logs aparecem automaticamente quando importacoes ou processamentos sao executados.
            </p>
          </div>
        )}

        {/* Logs Table */}
        {logs.length > 0 && (
          <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-750 border-b border-gray-700">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Data/Hora
                      </div>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Modulo
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Acao
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Arquivo
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Linhas
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Hash SHA-256
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-400 uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-750 transition-colors">
                      <td className="px-4 py-3 text-gray-300 font-mono text-xs whitespace-nowrap">
                        {formatDateTime(log.criado_em)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-700 text-gray-300 capitalize">
                          {log.modulo}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-300 capitalize">{log.acao}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono">
                        {log.arquivo_nome || "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-gray-300 font-mono">
                        {log.linhas_processadas ?? 0}
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-xs font-mono max-w-[120px] truncate" title={log.hash_sha256 || ''}>
                        {log.hash_sha256 ? log.hash_sha256.slice(0, 16) + '...' : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">{statusBadge(log.status)}</td>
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
