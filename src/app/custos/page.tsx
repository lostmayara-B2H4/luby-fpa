"use client";

import { useState, useEffect, useCallback } from "react";
import { DollarSign, Plus, Pencil, X, Save } from "lucide-react";

interface BU {
  id: number;
  nome: string;
}

interface Conta {
  id: number;
  nome: string;
}

interface Custo {
  id: number;
  mes: number;
  ano: number;
  cenario: string;
  bu_id: number;
  bu_nome: string;
  conta_id: number;
  conta_nome: string;
  valor: number;
  criterio: string;
  fonte: string;
  descricao: string;
  fornecedor: string;
}

const formatCurrency = (value: number | null) => {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const emptyForm = {
  mes: new Date().getMonth() + 1,
  ano: new Date().getFullYear(),
  cenario: "Real",
  bu_id: 0,
  conta_id: 0,
  valor: "",
  criterio: "Linear",
  fonte: "Manual",
  descricao: "",
  fornecedor: "",
};

export default function CustosPage() {
  const [data, setData] = useState<Custo[]>([]);
  const [bus, setBus] = useState<BU[]>([]);
  const [contas, setContas] = useState<Conta[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterMes, setFilterMes] = useState("");
  const [filterAno, setFilterAno] = useState("");
  const [filterBu, setFilterBu] = useState("");
  const [filterCenario, setFilterCenario] = useState("");

  // Modal form
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterMes) params.set("mes", filterMes);
      if (filterAno) params.set("ano", filterAno);
      if (filterBu) params.set("bu_id", filterBu);
      if (filterCenario) params.set("cenario", filterCenario);

      const res = await fetch(`/api/custos?${params}`);
      const json = await res.json();
      setData(json.data || []);
      setBus(json.filters?.bus || []);
      setContas(json.filters?.contas || []);
    } catch (err) {
      console.error("Erro ao buscar custos:", err);
    } finally {
      setLoading(false);
    }
  }, [filterMes, filterAno, filterBu, filterCenario]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openNew = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const openEdit = (item: Custo) => {
    setEditingId(item.id);
    setForm({
      mes: item.mes,
      ano: item.ano,
      cenario: item.cenario || "Real",
      bu_id: item.bu_id || 0,
      conta_id: item.conta_id || 0,
      valor: String(item.valor || ""),
      criterio: item.criterio || "Linear",
      fonte: item.fonte || "Manual",
      descricao: item.descricao || "",
      fornecedor: item.fornecedor || "",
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
        valor: form.valor ? Number(form.valor) : null,
        mes: Number(form.mes),
        ano: Number(form.ano),
        ...(editingId ? { id: editingId } : {}),
      };
      const res = await fetch("/api/custos", {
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

  const meses = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];

  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const selectClass =
    "bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const thClass =
    "text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <DollarSign className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Custos Brutos</h1>
            <p className="text-sm text-gray-400 mt-1">
              Cadastro manual e visualização de custos importados
            </p>
          </div>
        </div>
        <button
          onClick={openNew}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="h-4 w-4" />
          Novo Custo
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 flex-wrap">
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">Mês</label>
          <select
            className={selectClass}
            value={filterMes}
            onChange={(e) => setFilterMes(e.target.value)}
          >
            <option value="">Todos</option>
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
            className={selectClass}
            value={filterAno}
            onChange={(e) => setFilterAno(e.target.value)}
          >
            <option value="">Todos</option>
            {[2024, 2025, 2026].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">BU</label>
          <select
            className={selectClass}
            value={filterBu}
            onChange={(e) => setFilterBu(e.target.value)}
          >
            <option value="">Todas</option>
            {bus.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">Cenário</label>
          <select
            className={selectClass}
            value={filterCenario}
            onChange={(e) => setFilterCenario(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="Real">Real</option>
            <option value="Budget">Budget</option>
            <option value="Forecast">Forecast</option>
          </select>
        </div>
        {(filterMes || filterAno || filterBu || filterCenario) && (
          <div className="self-end">
            <button
              onClick={() => {
                setFilterMes("");
                setFilterAno("");
                setFilterBu("");
                setFilterCenario("");
              }}
              className="text-xs text-gray-400 hover:text-gray-200 underline transition-colors"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                {editingId ? "Editar Custo" : "Novo Custo"}
              </h2>
              <button
                onClick={() => setShowForm(false)}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Mês</label>
                  <select
                    className={inputClass}
                    value={form.mes}
                    onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}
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
                    value={form.ano}
                    onChange={(e) => setForm({ ...form, ano: Number(e.target.value) })}
                  >
                    {[2024, 2025, 2026].map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">Cenário</label>
                  <select
                    className={inputClass}
                    value={form.cenario}
                    onChange={(e) => setForm({ ...form, cenario: e.target.value })}
                  >
                    <option value="Real">Real</option>
                    <option value="Budget">Budget</option>
                    <option value="Forecast">Forecast</option>
                  </select>
                </div>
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
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    className={inputClass}
                    type="number"
                    step="0.01"
                    value={form.valor}
                    onChange={(e) => setForm({ ...form, valor: e.target.value })}
                  />
                </div>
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
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">Descrição</label>
                <input
                  className={inputClass}
                  value={form.descricao}
                  onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  placeholder="Descrição do custo"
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
                disabled={saving || !form.bu_id || !form.conta_id}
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
                <th className={thClass}>Mês/Ano</th>
                <th className={thClass}>Cenário</th>
                <th className={thClass}>BU</th>
                <th className={thClass}>Conta</th>
                <th className={thClass}>Valor</th>
                <th className={thClass}>Critério</th>
                <th className={thClass}>Fonte</th>
                <th className={thClass}>Descrição</th>
                <th className={thClass}>Fornecedor</th>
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
                    Nenhum custo encontrado.
                  </td>
                </tr>
              ) : (
                data.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-700/30 transition-colors">
                    <td className="px-4 py-3 text-gray-100 font-medium">
                      {String(item.mes).padStart(2, "0")}/{item.ano}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          item.cenario === "Real"
                            ? "bg-blue-500/15 text-blue-400"
                            : item.cenario === "Budget"
                              ? "bg-purple-500/15 text-purple-400"
                              : "bg-yellow-500/15 text-yellow-400"
                        }`}
                      >
                        {item.cenario}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">{item.bu_nome || "—"}</td>
                    <td className="px-4 py-3 text-gray-300">{item.conta_nome || "—"}</td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">
                      {formatCurrency(item.valor)}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{item.criterio || "—"}</td>
                    <td className="px-4 py-3 text-gray-300 text-xs">{item.fonte || "—"}</td>
                    <td className="px-4 py-3 text-gray-300 text-xs max-w-[200px] truncate">
                      {item.descricao || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">{item.fornecedor || "—"}</td>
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
            {data.length} custo{data.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
