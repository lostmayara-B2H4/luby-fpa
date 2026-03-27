"use client";

import { useState, useEffect, useCallback } from "react";
import { Shield, Plus, Pencil, X, Save, UserPlus } from "lucide-react";

interface Permissao {
  id: number;
  usuario: string;
  role: string;
  bus_permitidas: string | null;
  ativo: number;
  criado_em: string;
}

const roleColors: Record<string, string> = {
  admin: "bg-red-500/15 text-red-400",
  finance: "bg-blue-500/15 text-blue-400",
  viewer: "bg-gray-500/15 text-gray-400",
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
  usuario: "",
  senha: "",
  role: "viewer",
  bus_permitidas: "",
  ativo: true,
};

export default function PermissoesPage() {
  const [data, setData] = useState<Permissao[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/permissoes");
      const json = await res.json();
      setData(json.data || []);
    } catch (err) {
      console.error("Erro ao buscar permissões:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Stats
  const totalUsers = data.length;
  const admins = data.filter((p) => p.role === "admin").length;
  const finance = data.filter((p) => p.role === "finance").length;
  const viewers = data.filter((p) => p.role === "viewer").length;

  const stats = [
    {
      label: "Total Usuários",
      value: totalUsers,
      color: "text-blue-400",
      bg: "bg-blue-500/10 border-blue-500/20",
    },
    {
      label: "Admins",
      value: admins,
      color: "text-red-400",
      bg: "bg-red-500/10 border-red-500/20",
    },
    {
      label: "Finance",
      value: finance,
      color: "text-blue-400",
      bg: "bg-blue-500/10 border-blue-500/20",
    },
    {
      label: "Viewers",
      value: viewers,
      color: "text-gray-400",
      bg: "bg-gray-500/10 border-gray-500/20",
    },
  ];

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const openEdit = (perm: Permissao) => {
    setEditingId(perm.id);
    setForm({
      usuario: perm.usuario,
      senha: "",
      role: perm.role,
      bus_permitidas: perm.bus_permitidas || "",
      ativo: perm.ativo === 1,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        usuario: form.usuario,
        role: form.role,
        bus_permitidas: form.bus_permitidas || null,
        ativo: form.ativo ? 1 : 0,
      };

      if (!editingId && form.senha) {
        body.senha = form.senha;
      }

      const url = editingId
        ? `/api/permissoes?id=${editingId}`
        : "/api/permissoes";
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

  const inputClass =
    "w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const thClass =
    "text-left px-4 py-3 text-xs font-medium text-gray-400 uppercase tracking-wider";

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-gray-100">
              Permissões de Acesso
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Controle de acesso por roles e BUs
            </p>
          </div>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <UserPlus className="h-4 w-4" />
          Novo Usuário
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`${stat.bg} border rounded-xl p-4`}
          >
            <p className="text-xs text-gray-400 mb-1">{stat.label}</p>
            <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg mx-4 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-100">
                {editingId ? "Editar Usuário" : "Novo Usuário"}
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
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  Usuário
                </label>
                <input
                  className={inputClass}
                  value={form.usuario}
                  onChange={(e) =>
                    setForm({ ...form, usuario: e.target.value })
                  }
                  placeholder="Nome de usuário"
                />
              </div>

              {!editingId && (
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Senha
                  </label>
                  <input
                    className={inputClass}
                    type="password"
                    value={form.senha}
                    onChange={(e) =>
                      setForm({ ...form, senha: e.target.value })
                    }
                    placeholder="Senha de acesso"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-400 mb-1">
                    Role
                  </label>
                  <select
                    className={inputClass}
                    value={form.role}
                    onChange={(e) =>
                      setForm({ ...form, role: e.target.value })
                    }
                  >
                    <option value="admin">Admin</option>
                    <option value="finance">Finance</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.ativo}
                      onChange={(e) =>
                        setForm({ ...form, ativo: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                    />
                    <span className="text-sm text-gray-300">Ativo</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1">
                  BUs Permitidas
                </label>
                <input
                  className={inputClass}
                  value={form.bus_permitidas}
                  onChange={(e) =>
                    setForm({ ...form, bus_permitidas: e.target.value })
                  }
                  placeholder="Ex: BU1, BU2 (vazio = todas)"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Nomes separados por vírgula. Deixe vazio para acesso a todas.
                </p>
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
                disabled={saving || !form.usuario || (!editingId && !form.senha)}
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
                <th className={thClass}>Usuário</th>
                <th className={thClass}>Role</th>
                <th className={thClass}>BUs Permitidas</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Criado em</th>
                <th className={thClass}>Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Carregando...
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-gray-500"
                  >
                    Nenhum usuário encontrado.
                  </td>
                </tr>
              ) : (
                data.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-gray-700/30 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-100 font-medium">
                      {p.usuario}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          roleColors[p.role] || "bg-gray-500/15 text-gray-400"
                        }`}
                      >
                        {p.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">
                      {p.bus_permitidas || "Todas"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                          p.ativo === 1
                            ? "bg-green-500/15 text-green-400"
                            : "bg-red-500/15 text-red-400"
                        }`}
                      >
                        {p.ativo === 1 ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300 text-xs">
                      {formatDate(p.criado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEdit(p)}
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
            {data.length} usuário{data.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
