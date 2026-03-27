"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Search,
  Plus,
  Pencil,
  X,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Save,
} from "lucide-react";

interface BU {
  id: number;
  nome: string;
}

interface DePara {
  id: number;
  cliente_de: string;
  projeto_de: string;
  cliente_para: string;
  projeto_para: string;
  bu_id: number;
  bu_nome: string;
  class_comercial: string;
  tipo_faturamento: string;
}

const EMPTY_FORM: Omit<DePara, "id" | "bu_nome"> = {
  cliente_de: "",
  projeto_de: "",
  cliente_para: "",
  projeto_para: "",
  bu_id: 0,
  class_comercial: "",
  tipo_faturamento: "",
};

const PAGE_SIZE = 20;

export default function DeParaPage() {
  const [records, setRecords] = useState<DePara[]>([]);
  const [bus, setBus] = useState<BU[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [unmappedCount, setUnmappedCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      const res = await fetch(`/api/depara?${params}`);
      const json = await res.json();
      setRecords(json.data || []);
      setUnmappedCount(json.unmapped_count || 0);
    } catch (err) {
      console.error("Erro ao buscar de-para:", err);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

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

  // Reset page when search changes
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const paginated = records.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (record: DePara) => {
    setEditingId(record.id);
    setForm({
      cliente_de: record.cliente_de,
      projeto_de: record.projeto_de,
      cliente_para: record.cliente_para,
      projeto_para: record.projeto_para,
      bu_id: record.bu_id,
      class_comercial: record.class_comercial || "",
      tipo_faturamento: record.tipo_faturamento || "",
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
      const body = editingId ? { ...form, id: editingId } : form;
      const res = await fetch("/api/depara", {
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
          <h1 className="text-2xl font-bold text-gray-100">De-Para</h1>
          <p className="text-sm text-gray-400 mt-1">
            Mapeamento de clientes e projetos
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

      {/* Unmapped alert */}
      {unmappedCount > 0 && (
        <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
          <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
          <span className="text-sm text-red-300">
            Existem{" "}
            <span className="font-bold text-red-400 bg-red-500/20 px-2 py-0.5 rounded-full">
              {unmappedCount}
            </span>{" "}
            registros sem mapeamento completo.
          </span>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          type="text"
          placeholder="Buscar por cliente ou projeto..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-10 pr-4 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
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
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Cliente (De)
                  </label>
                  <input
                    className={inputClass}
                    value={form.cliente_de}
                    onChange={(e) =>
                      setForm({ ...form, cliente_de: e.target.value })
                    }
                    placeholder="Nome original"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Projeto (De)
                  </label>
                  <input
                    className={inputClass}
                    value={form.projeto_de}
                    onChange={(e) =>
                      setForm({ ...form, projeto_de: e.target.value })
                    }
                    placeholder="Nome original"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Cliente (Para)
                  </label>
                  <input
                    className={inputClass}
                    value={form.cliente_para}
                    onChange={(e) =>
                      setForm({ ...form, cliente_para: e.target.value })
                    }
                    placeholder="Nome padronizado"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Projeto (Para)
                  </label>
                  <input
                    className={inputClass}
                    value={form.projeto_para}
                    onChange={(e) =>
                      setForm({ ...form, projeto_para: e.target.value })
                    }
                    placeholder="Nome padronizado"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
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
                    Class. Comercial
                  </label>
                  <input
                    className={inputClass}
                    value={form.class_comercial}
                    onChange={(e) =>
                      setForm({ ...form, class_comercial: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Tipo Faturamento
                  </label>
                  <input
                    className={inputClass}
                    value={form.tipo_faturamento}
                    onChange={(e) =>
                      setForm({ ...form, tipo_faturamento: e.target.value })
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
                disabled={saving || !form.cliente_de || !form.projeto_de || !form.bu_id}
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
                  Cliente (De)
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Projeto (De)
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Cliente (Para)
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Projeto (Para)
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  BU
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Class. Comercial
                </th>
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Tipo Fat.
                </th>
                <th className="text-right px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    Carregando...
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-gray-700/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-100">{r.cliente_de}</td>
                    <td className="px-4 py-3 text-gray-100">{r.projeto_de}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {r.cliente_para || (
                        <span className="text-red-400 text-xs italic">
                          Não mapeado
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {r.projeto_para || (
                        <span className="text-red-400 text-xs italic">
                          Não mapeado
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{r.bu_nome}</td>
                    <td className="px-4 py-3 text-gray-300">
                      {r.class_comercial || "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {r.tipo_faturamento || "—"}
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
              {Math.min(page * PAGE_SIZE, records.length)} de {records.length}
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
