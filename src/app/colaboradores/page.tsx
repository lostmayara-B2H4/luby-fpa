"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, ChevronUp, ChevronDown, Plus, X, Save } from "lucide-react";

interface BU {
  id: number;
  nome: string;
}

interface Colaborador {
  id: number;
  nome: string;
  cargo: string;
  nivel: string;
  bu_id: number;
  bu_nome: string;
  tipo_contrato: string;
  valor_hora: number | null;
  status: string;
  data_admissao: string | null;
  lider_bu: string | null;
}

type SortKey = keyof Pick<
  Colaborador,
  "nome" | "cargo" | "nivel" | "bu_nome" | "tipo_contrato" | "valor_hora" | "status" | "data_admissao"
>;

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

export default function ColaboradoresPage() {
  const [data, setData] = useState<Colaborador[]>([]);
  const [bus, setBus] = useState<BU[]>([]);
  const [cargos, setCargos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterBu, setFilterBu] = useState("");
  const [filterCargo, setFilterCargo] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Sorting
  const [sortKey, setSortKey] = useState<SortKey>("nome");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Add form
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    nome: "",
    cargo: "",
    nivel: "",
    bu_id: 0,
    tipo_contrato: "CLT",
    valor_hora: "",
    status: "Ativo",
    data_admissao: "",
    lider_bu: "",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterBu) params.set("bu_id", filterBu);
      if (filterCargo) params.set("cargo", filterCargo);
      if (filterStatus) params.set("status", filterStatus);

      const res = await fetch(`/api/colaboradores?${params}`);
      const json = await res.json();
      setData(json.data || []);
      setBus(json.filters?.bus || []);
      setCargos(json.filters?.cargos || []);
    } catch (err) {
      console.error("Erro ao buscar colaboradores:", err);
    } finally {
      setLoading(false);
    }
  }, [filterBu, filterCargo, filterStatus]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Sorting logic
  const sorted = [...data].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    if (aVal === null || aVal === undefined) return 1;
    if (bVal === null || bVal === undefined) return -1;
    if (typeof aVal === "number" && typeof bVal === "number") {
      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    }
    const aStr = String(aVal).toLowerCase();
    const bStr = String(bVal).toLowerCase();
    if (aStr < bStr) return sortDir === "asc" ? -1 : 1;
    if (aStr > bStr) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortKey !== column) return null;
    return sortDir === "asc" ? (
      <ChevronUp className="h-3 w-3 inline ml-1" />
    ) : (
      <ChevronDown className="h-3 w-3 inline ml-1" />
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const body = {
        ...form,
        bu_id: Number(form.bu_id),
        valor_hora: form.valor_hora ? Number(form.valor_hora) : null,
      };
      const res = await fetch("/api/colaboradores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setShowForm(false);
        setForm({
          nome: "",
          cargo: "",
          nivel: "",
          bu_id: 0,
          tipo_contrato: "CLT",
          valor_hora: "",
          status: "Ativo",
          data_admissao: "",
          lider_bu: "",
        });
        fetchData();
      }
    } catch (err) {
      console.error("Erro ao salvar:", err);
    } finally {
      setSaving(false);
    }
  };

  const thClass =
    "text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider cursor-pointer hover:text-gray-200 transition-colors select-none";
  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const selectClass =
    "bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Users className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-gray-100">Colaboradores</h1>
            <p className="text-sm text-gray-400 mt-1">
              Gestão do time e custos por colaborador
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="h-4 w-4" />
          Novo Colaborador
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4 flex-wrap">
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">
            BU
          </label>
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
          <label className="block text-xs font-medium text-gray-400 mb-1">
            Cargo
          </label>
          <select
            className={selectClass}
            value={filterCargo}
            onChange={(e) => setFilterCargo(e.target.value)}
          >
            <option value="">Todos</option>
            {cargos.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-400 mb-1">
            Status
          </label>
          <select
            className={selectClass}
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="Ativo">Ativo</option>
            <option value="Inativo">Inativo</option>
          </select>
        </div>
        {(filterBu || filterCargo || filterStatus) && (
          <div className="self-end">
            <button
              onClick={() => {
                setFilterBu("");
                setFilterCargo("");
                setFilterStatus("");
              }}
              className="text-xs text-gray-400 hover:text-gray-200 underline transition-colors"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Add Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                Novo Colaborador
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
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  Nome
                </label>
                <input
                  className={inputClass}
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Nome completo"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Cargo
                  </label>
                  <input
                    className={inputClass}
                    value={form.cargo}
                    onChange={(e) =>
                      setForm({ ...form, cargo: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Nivel
                  </label>
                  <input
                    className={inputClass}
                    value={form.nivel}
                    onChange={(e) =>
                      setForm({ ...form, nivel: e.target.value })
                    }
                    placeholder="Junior, Pleno, Senior..."
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    BU
                  </label>
                  <select
                    className={inputClass}
                    value={form.bu_id}
                    onChange={(e) =>
                      setForm({ ...form, bu_id: Number(e.target.value) })
                    }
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
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Tipo Contrato
                  </label>
                  <select
                    className={inputClass}
                    value={form.tipo_contrato}
                    onChange={(e) =>
                      setForm({ ...form, tipo_contrato: e.target.value })
                    }
                  >
                    <option value="CLT">CLT</option>
                    <option value="PJ">PJ</option>
                    <option value="Estágio">Estágio</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Valor/Hora (R$)
                  </label>
                  <input
                    className={inputClass}
                    type="number"
                    step="0.01"
                    value={form.valor_hora}
                    onChange={(e) =>
                      setForm({ ...form, valor_hora: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Status
                  </label>
                  <select
                    className={inputClass}
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value })
                    }
                  >
                    <option value="Ativo">Ativo</option>
                    <option value="Inativo">Inativo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Data Admissão
                  </label>
                  <input
                    className={inputClass}
                    type="date"
                    value={form.data_admissao}
                    onChange={(e) =>
                      setForm({ ...form, data_admissao: e.target.value })
                    }
                  />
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
                disabled={saving || !form.nome || !form.cargo || !form.bu_id}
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
                <th className={thClass} onClick={() => toggleSort("nome")}>
                  Nome
                  <SortIcon column="nome" />
                </th>
                <th className={thClass} onClick={() => toggleSort("cargo")}>
                  Cargo
                  <SortIcon column="cargo" />
                </th>
                <th className={thClass} onClick={() => toggleSort("nivel")}>
                  Nível
                  <SortIcon column="nivel" />
                </th>
                <th className={thClass} onClick={() => toggleSort("bu_nome")}>
                  BU
                  <SortIcon column="bu_nome" />
                </th>
                <th
                  className={thClass}
                  onClick={() => toggleSort("tipo_contrato")}
                >
                  Contrato
                  <SortIcon column="tipo_contrato" />
                </th>
                <th
                  className={thClass}
                  onClick={() => toggleSort("valor_hora")}
                >
                  Valor/Hora
                  <SortIcon column="valor_hora" />
                </th>
                <th className={thClass} onClick={() => toggleSort("status")}>
                  Status
                  <SortIcon column="status" />
                </th>
                <th
                  className={thClass}
                  onClick={() => toggleSort("data_admissao")}
                >
                  Admissão
                  <SortIcon column="data_admissao" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Carregando...
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Nenhum colaborador encontrado.
                  </td>
                </tr>
              ) : (
                sorted.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-gray-700/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-100 font-medium">
                      {c.nome}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{c.cargo}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {c.nivel || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{c.bu_nome}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {c.tipo_contrato}
                    </td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">
                      {formatCurrency(c.valor_hora)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          c.status === "Ativo"
                            ? "bg-green-500/15 text-green-400"
                            : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">
                      {formatDate(c.data_admissao)}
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
            {sorted.length} colaborador{sorted.length !== 1 ? "es" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
