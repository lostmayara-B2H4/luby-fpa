"use client";

import { useState, useEffect, useCallback } from "react";
import { ListTree, Plus, Pencil, X, Save } from "lucide-react";

interface Conta {
  id: number;
  codigo: string;
  nome: string;
  parent_id: number | null;
  nivel: number;
  tipo: string;
  criterio_rateio: string | null;
  cod_dre: string | null;
}

const tipoColors: Record<string, string> = {
  Receita: "bg-green-500/15 text-green-400",
  Custo: "bg-red-500/15 text-red-400",
  Despesa: "bg-orange-500/15 text-orange-400",
  Resultado: "bg-purple-500/15 text-purple-400",
  "Dedução": "bg-yellow-500/15 text-yellow-400",
};

const nivelColors: Record<number, string> = {
  1: "bg-blue-500/15 text-blue-400",
  2: "bg-gray-500/15 text-gray-400",
};

const emptyForm = {
  codigo: "",
  nome: "",
  parent_id: "",
  nivel: "1",
  tipo: "Receita",
  criterio_rateio: "",
  cod_dre: "",
};

export default function PlanoContasPage() {
  const [data, setData] = useState<Conta[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/plano-contas");
      const json = await res.json();
      setData(json.data || []);
    } catch (err) {
      console.error("Erro ao buscar plano de contas:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Build hierarchical order: level 1 items followed by their level 2 children
  const sortedData = (() => {
    const level1 = data.filter((c) => c.nivel === 1);
    const level2 = data.filter((c) => c.nivel === 2);
    const result: Conta[] = [];
    level1.forEach((parent) => {
      result.push(parent);
      level2
        .filter((child) => child.parent_id === parent.id)
        .forEach((child) => result.push(child));
    });
    // Add any orphan level 2 items
    level2
      .filter((child) => !level1.some((p) => p.id === child.parent_id))
      .forEach((child) => result.push(child));
    return result;
  })();

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const openEdit = (conta: Conta) => {
    setEditingId(conta.id);
    setForm({
      codigo: conta.codigo,
      nome: conta.nome,
      parent_id: conta.parent_id ? String(conta.parent_id) : "",
      nivel: String(conta.nivel),
      tipo: conta.tipo,
      criterio_rateio: conta.criterio_rateio || "",
      cod_dre: conta.cod_dre || "",
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const body = {
        codigo: form.codigo,
        nome: form.nome,
        parent_id: form.parent_id ? Number(form.parent_id) : null,
        nivel: Number(form.nivel),
        tipo: form.tipo,
        criterio_rateio: form.criterio_rateio || null,
        cod_dre: form.cod_dre || null,
      };

      const url = editingId
        ? `/api/plano-contas?id=${editingId}`
        : "/api/plano-contas";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (res.ok) {
        setShowForm(false);
        setEditingId(null);
        setForm({ ...emptyForm });
        fetchData();
      }
    } catch (err) {
      console.error("Erro ao salvar:", err);
    } finally {
      setSaving(false);
    }
  };

  const level1Contas = data.filter((c) => c.nivel === 1);

  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const thClass =
    "text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ListTree className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-gray-100">
              Plano de Contas
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Hierarquia DRE parametrizável
            </p>
          </div>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="h-4 w-4" />
          Nova Conta
        </button>
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                {editingId ? "Editar Conta" : "Nova Conta"}
              </h2>
              <button
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Código
                  </label>
                  <input
                    className={inputClass}
                    value={form.codigo}
                    onChange={(e) =>
                      setForm({ ...form, codigo: e.target.value })
                    }
                    placeholder="Ex: 1.1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Nível
                  </label>
                  <select
                    className={inputClass}
                    value={form.nivel}
                    onChange={(e) =>
                      setForm({ ...form, nivel: e.target.value })
                    }
                  >
                    <option value="1">1 - Grupo</option>
                    <option value="2">2 - Subconta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  Nome
                </label>
                <input
                  className={inputClass}
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Nome da conta"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Conta Pai
                  </label>
                  <select
                    className={inputClass}
                    value={form.parent_id}
                    onChange={(e) =>
                      setForm({ ...form, parent_id: e.target.value })
                    }
                  >
                    <option value="">Nenhuma (raiz)</option>
                    {level1Contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.codigo} - {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Tipo
                  </label>
                  <select
                    className={inputClass}
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                  >
                    <option value="Receita">Receita</option>
                    <option value="Custo">Custo</option>
                    <option value="Despesa">Despesa</option>
                    <option value="Resultado">Resultado</option>
                    <option value="Dedução">Dedução</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Critério Rateio
                  </label>
                  <input
                    className={inputClass}
                    value={form.criterio_rateio}
                    onChange={(e) =>
                      setForm({ ...form, criterio_rateio: e.target.value })
                    }
                    placeholder="Ex: headcount"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Cod DRE
                  </label>
                  <input
                    className={inputClass}
                    value={form.cod_dre}
                    onChange={(e) =>
                      setForm({ ...form, cod_dre: e.target.value })
                    }
                    placeholder="Ex: REC-001"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.codigo || !form.nome}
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
                <th className={thClass}>Código</th>
                <th className={thClass}>Nome</th>
                <th className={thClass}>Nível</th>
                <th className={thClass}>Tipo</th>
                <th className={thClass}>Critério Rateio</th>
                <th className={thClass}>Cod DRE</th>
                <th className={thClass}>Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Carregando...
                  </td>
                </tr>
              ) : sortedData.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Nenhuma conta encontrada.
                  </td>
                </tr>
              ) : (
                sortedData.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-gray-700/30 transition-colors ${
                      c.nivel === 1 ? "bg-gray-700/20" : ""
                    }`}
                  >
                    <td
                      className={`px-4 py-3 text-gray-100 font-mono text-xs ${
                        c.nivel === 2 ? "pl-8" : ""
                      } ${c.nivel === 1 ? "font-bold" : ""}`}
                    >
                      {c.codigo}
                    </td>
                    <td
                      className={`px-4 py-3 text-gray-100 ${
                        c.nivel === 2 ? "pl-8" : ""
                      } ${c.nivel === 1 ? "font-bold" : ""}`}
                    >
                      {c.nome}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          nivelColors[c.nivel] || "bg-gray-500/15 text-gray-400"
                        }`}
                      >
                        {c.nivel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          tipoColors[c.tipo] || "bg-gray-500/15 text-gray-400"
                        }`}
                      >
                        {c.tipo}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">
                      {c.criterio_rateio || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-300 font-mono text-xs">
                      {c.cod_dre || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEdit(c)}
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
            {data.length} conta{data.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
