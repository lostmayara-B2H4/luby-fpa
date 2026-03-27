"use client";

import { useState, useEffect, useCallback } from "react";
import { Calendar, Plus, Pencil, X, Save, Play, Loader2 } from "lucide-react";

interface BU {
  id: number;
  nome: string;
}

interface Conta {
  id: number;
  nome: string;
}

interface Provisionamento {
  id: number;
  descricao: string;
  fornecedor: string;
  valor_total: number;
  data_inicio: string;
  meses: number;
  bu_id: number;
  bu_nome: string;
  conta_id: number;
  conta_nome: string;
  criterio: string;
  status: string;
}

const formatCurrency = (value: number | null) => {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const formatDate = (dateStr: string | null) => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("pt-BR");
  } catch {
    return dateStr;
  }
};

const emptyForm = {
  descricao: "",
  fornecedor: "",
  valor_total: "",
  data_inicio: "",
  meses: "",
  bu_id: 0,
  conta_id: 0,
  criterio: "Linear",
  status: "Ativo",
};

export default function ProvisionamentosPage() {
  const [data, setData] = useState<Provisionamento[]>([]);
  const [bus, setBus] = useState<BU[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal form
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  // Gerar parcelas modal
  const [showParcelas, setShowParcelas] = useState(false);
  const [parcelaMes, setParcelaMes] = useState(new Date().getMonth() + 1);
  const [parcelaAno, setParcelaAno] = useState(new Date().getFullYear());
  const [gerandoParcelas, setGerandoParcelas] = useState(false);
  const [parcelasResult, setParcelasResult] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/provisionamentos");
      const json = await res.json();
      setData(json.data || []);
      setBus(json.filters?.bus || []);
      setContas(json.filters?.contas || []);
    } catch (err) {
      console.error("Erro ao buscar provisionamentos:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openNew = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const openEdit = (item: Provisionamento) => {
    setEditingId(item.id);
    setForm({
      descricao: item.descricao,
      fornecedor: item.fornecedor || "",
      valor_total: String(item.valor_total || ""),
      data_inicio: item.data_inicio || "",
      meses: String(item.meses || ""),
      bu_id: item.bu_id || 0,
      conta_id: item.conta_id || 0,
      criterio: item.criterio || "Linear",
      status: item.status || "Ativo",
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const body = {
        ...form,
        bu_id: Number(form.bu_id),
        conta_id: Number(form.conta_id),
        valor_total: form.valor_total ? Number(form.valor_total) : null,
        meses: form.meses ? Number(form.meses) : null,
        ...(editingId ? { id: editingId } : {}),
      };
      const res = await fetch("/api/provisionamentos", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setShowForm(false);
        setForm({ ...emptyForm });
        setEditingId(null);
        fetchData();
      }
    } catch (err) {
      console.error("Erro ao salvar:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleGerarParcelas = async () => {
    setGerandoParcelas(true);
    setParcelasResult(null);
    try {
      const res = await fetch("/api/provisionamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "gerar_parcelas",
          mes: parcelaMes,
          ano: parcelaAno,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setParcelasResult(
          `Parcelas geradas com sucesso! ${json.linhas_geradas ?? json.linhas ?? 0} linhas geradas.`
        );
        fetchData();
      } else {
        setParcelasResult(`Erro: ${json.error || "Falha ao gerar parcelas"}`);
      }
    } catch (err) {
      console.error("Erro ao gerar parcelas:", err);
      setParcelasResult("Erro ao gerar parcelas.");
    } finally {
      setGerandoParcelas(false);
    }
  };

  const meses = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];

  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const thClass =
    "text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Calendar className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Provisionamentos</h1>
            <p className="text-sm text-gray-400 mt-1">
              Despesas recorrentes e provisionamentos automáticos
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setShowParcelas(true);
              setParcelasResult(null);
            }}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Play className="h-4 w-4" />
            Gerar Parcelas
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            <Plus className="h-4 w-4" />
            Novo Provisionamento
          </button>
        </div>
      </div>

      {/* Gerar Parcelas Modal */}
      {showParcelas && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">Gerar Parcelas</h2>
              <button
                onClick={() => setShowParcelas(false)}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Mês</label>
                <select
                  className={inputClass}
                  value={parcelaMes}
                  onChange={(e) => setParcelaMes(Number(e.target.value))}
                >
                  {meses.map((nome, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      {nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Ano</label>
                <select
                  className={inputClass}
                  value={parcelaAno}
                  onChange={(e) => setParcelaAno(Number(e.target.value))}
                >
                  {[2024, 2025, 2026].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              {parcelasResult && (
                <div
                  className={`text-sm rounded-lg px-3 py-2 ${
                    parcelasResult.startsWith("Erro")
                      ? "bg-red-900/30 border border-red-700 text-red-300"
                      : "bg-green-900/30 border border-green-700 text-green-300"
                  }`}
                >
                  {parcelasResult}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowParcelas(false)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Fechar
              </button>
              <button
                onClick={handleGerarParcelas}
                disabled={gerandoParcelas}
                className="flex items-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                {gerandoParcelas ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                {gerandoParcelas ? "Gerando..." : "Gerar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                {editingId ? "Editar Provisionamento" : "Novo Provisionamento"}
              </h2>
              <button
                onClick={() => setShowForm(false)}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Descrição</label>
                <input
                  className={inputClass}
                  value={form.descricao}
                  onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  placeholder="Descrição do provisionamento"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Fornecedor</label>
                <input
                  className={inputClass}
                  value={form.fornecedor}
                  onChange={(e) => setForm({ ...form, fornecedor: e.target.value })}
                  placeholder="Nome do fornecedor"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Valor Total (R$)
                  </label>
                  <input
                    className={inputClass}
                    type="number"
                    step="0.01"
                    value={form.valor_total}
                    onChange={(e) => setForm({ ...form, valor_total: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Meses</label>
                  <input
                    className={inputClass}
                    type="number"
                    value={form.meses}
                    onChange={(e) => setForm({ ...form, meses: e.target.value })}
                    placeholder="Qtd meses"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Data Início</label>
                <input
                  className={inputClass}
                  type="date"
                  value={form.data_inicio}
                  onChange={(e) => setForm({ ...form, data_inicio: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">BU</label>
                  <select
                    className={inputClass}
                    value={form.bu_id}
                    onChange={(e) => setForm({ ...form, bu_id: Number(e.target.value) })}
                  >
                    <option value={0}>Selecione...</option>
                    {bus.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Conta</label>
                  <select
                    className={inputClass}
                    value={form.conta_id}
                    onChange={(e) => setForm({ ...form, conta_id: Number(e.target.value) })}
                  >
                    <option value={0}>Selecione...</option>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Critério</label>
                  <select
                    className={inputClass}
                    value={form.criterio}
                    onChange={(e) => setForm({ ...form, criterio: e.target.value })}
                  >
                    <option value="Linear">Linear</option>
                    <option value="Proporcional">Proporcional</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Status</label>
                  <select
                    className={inputClass}
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Inativo">Inativo</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.descricao}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                <Save className="h-4 w-4" />
                {saving ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700 bg-gray-800/50">
                <th className={thClass}>Descrição</th>
                <th className={thClass}>Fornecedor</th>
                <th className={thClass}>Valor Total</th>
                <th className={thClass}>Data Início</th>
                <th className={thClass}>Meses</th>
                <th className={thClass}>BU</th>
                <th className={thClass}>Conta</th>
                <th className={thClass}>Critério</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-500">
                    Carregando...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-500">
                    Nenhum provisionamento encontrado.
                  </td>
                </tr>
              ) : (
                data.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-700/30 transition-colors">
                    <td className="px-4 py-3 text-gray-100 font-medium">{item.descricao}</td>
                    <td className="px-4 py-3 text-gray-300">{item.fornecedor || "—"}</td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">
                      {formatCurrency(item.valor_total)}
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">
                      {formatDate(item.data_inicio)}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{item.meses || "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{item.bu_nome || "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{item.conta_nome || "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{item.criterio || "—"}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          item.status === "Ativo"
                            ? "bg-green-500/15 text-green-400"
                            : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEdit(item)}
                        className="text-gray-400 hover:text-blue-400 transition-colors"
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Row count */}
        <div className="px-4 py-3 border-t border-gray-700">
          <span className="text-xs text-gray-400">
            {data.length} provisionamento{data.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
