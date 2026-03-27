"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Users,
  Plus,
  Pencil,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface BU {
  id: number;
  nome: string;
}

interface DeparaDT {
  id: number;
  colaborador: string;
  lider_bu: string;
  bu_id: number;
  bu_nome: string;
  vigente_de: string;
  vigente_ate: string | null;
}

interface FormData {
  colaborador: string;
  lider_bu: string;
  bu_id: number;
  vigente_de: string;
  vigente_ate: string;
}

const EMPTY_FORM: FormData = {
  colaborador: "",
  lider_bu: "",
  bu_id: 0,
  vigente_de: "",
  vigente_ate: "",
};

const PAGE_SIZE = 20;

export default function DeparaDTPage() {
  const [records, setRecords] = useState<DeparaDT[]>([]);
  const [bus, setBus] = useState<BU[]>([]);
  const [filterBu, setFilterBu] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/depara-dt");
      const json = await res.json();
      setRecords(json.data || []);
    } catch (err) {
      console.error("Erro ao buscar depara-dt:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBus = useCallback(async () => {
    try {
      const res = await fetch("/api/colaboradores");
      const json = await res.json();
      setBus(json.filters?.bus || []);
    } catch {
      // fallback
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchBus();
  }, [fetchBus]);

  // Filter by BU
  const filtered = filterBu
    ? records.filter((r) => r.bu_id === filterBu)
    : records;

  // Reset page when filter changes
  useEffect(() => {
    setPage(1);
  }, [filterBu]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (record: DeparaDT) => {
    setEditingId(record.id);
    setForm({
      colaborador: record.colaborador,
      lider_bu: record.lider_bu,
      bu_id: record.bu_id,
      vigente_de: record.vigente_de,
      vigente_ate: record.vigente_ate || "",
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const method = editingId ? "PUT" : "POST";
      const body = editingId
        ? { ...form, id: editingId, vigente_ate: form.vigente_ate || null }
        : { ...form, vigente_ate: form.vigente_ate || null };
      const res = await fetch("/api/depara-dt", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        closeForm();
        fetchData();
      }
    } catch (err) {
      console.error("Erro ao salvar:", err);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-2">
            <Users className="h-7 w-7 text-blue-400" />
            Visao Pessoas DT
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Mapeamento de colaboradores para BUs de Digital Transformation
          </p>
        </div>
        <button
          onClick={openNewForm}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus className="h-4 w-4" />
          Novo Mapeamento
        </button>
      </div>

      {/* BU Filter */}
      <div className="max-w-xs">
        <select
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          value={filterBu}
          onChange={(e) => setFilterBu(Number(e.target.value))}
        >
          <option value={0}>Todas as BUs</option>
          {bus.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nome}
            </option>
          ))}
        </select>
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                {editingId ? "Editar Mapeamento" : "Novo Mapeamento"}
              </h2>
              <button
                onClick={closeForm}
                className="text-gray-400 hover:text-gray-200 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  Colaborador
                </label>
                <input
                  className={inputClass}
                  value={form.colaborador}
                  onChange={(e) =>
                    setForm({ ...form, colaborador: e.target.value })
                  }
                  placeholder="Nome do colaborador"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Lider BU
                  </label>
                  <input
                    className={inputClass}
                    value={form.lider_bu}
                    onChange={(e) =>
                      setForm({ ...form, lider_bu: e.target.value })
                    }
                    placeholder="Nome do lider"
                  />
                </div>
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
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Vigente De
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={form.vigente_de}
                    onChange={(e) =>
                      setForm({ ...form, vigente_de: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Vigente Ate (opcional)
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={form.vigente_ate}
                    onChange={(e) =>
                      setForm({ ...form, vigente_ate: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={closeForm}
                className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.colaborador || !form.bu_id || !form.vigente_de}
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
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Colaborador
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Lider BU
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  BU
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Vigente De
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Vigente Ate
                </th>
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Acoes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    Carregando...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-gray-700/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-100">{r.colaborador}</td>
                    <td className="px-4 py-3 text-gray-300">{r.lider_bu}</td>
                    <td className="px-4 py-3 text-gray-300">{r.bu_nome}</td>
                    <td className="px-4 py-3 text-gray-300">{r.vigente_de}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {r.vigente_ate || (
                        <span className="text-green-400 text-xs italic">
                          Atual
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openEditForm(r)}
                        className="text-gray-400 hover:text-blue-400 transition-colors p-1"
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-700">
            <span className="text-xs text-gray-400">
              Mostrando {(page - 1) * PAGE_SIZE + 1}–
              {Math.min(page * PAGE_SIZE, filtered.length)} de {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1 text-gray-400 hover:text-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs text-gray-400">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1 text-gray-400 hover:text-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
