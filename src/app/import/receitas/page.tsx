"use client";

import { useState, useRef, useCallback } from "react";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle,
  XCircle,
  Loader2,
} from "lucide-react";
import * as XLSX from "xlsx";

interface PreviewRow {
  [key: string]: string | number;
}

interface ImportResult {
  success: boolean;
  linhas: number;
  erros: number;
  detalhes_erros: string[];
  error?: string;
}

const REQUIRED_COLUMNS = ["cliente", "projeto"];

export default function ImportReceitasPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [columnValid, setColumnValid] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalize = (s: string) =>
    s.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const processFile = useCallback((f: File) => {
    setFile(f);
    setResult(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<PreviewRow>(sheet, { defval: "" });

        if (rows.length === 0) return;

        const hdrs = Object.keys(rows[0]);
        setHeaders(hdrs);
        setPreview(rows.slice(0, 10));

        const validation: Record<string, boolean> = {};
        for (const req of REQUIRED_COLUMNS) {
          validation[req] = hdrs.some((h) => normalize(h).includes(req));
        }
        setColumnValid(validation);
      } catch {
        setResult({ success: false, linhas: 0, erros: 1, detalhes_erros: ["Erro ao ler arquivo"], error: "Erro ao ler arquivo" });
      }
    };
    reader.readAsArrayBuffer(f);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      const f = e.dataTransfer.files[0];
      if (f) processFile(f);
    },
    [processFile]
  );

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setResult(null);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/import/receitas", { method: "POST", body: fd });
      const data: ImportResult = await res.json();

      if (!res.ok) {
        setResult({ success: false, linhas: 0, erros: 1, detalhes_erros: [], error: data.error || "Erro desconhecido" });
      } else {
        setResult(data);
      }
    } catch (err) {
      setResult({
        success: false,
        linhas: 0,
        erros: 1,
        detalhes_erros: [],
        error: err instanceof Error ? err.message : "Erro de rede",
      });
    } finally {
      setLoading(false);
    }
  };

  const allValid = REQUIRED_COLUMNS.every((c) => columnValid[c]);

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileSpreadsheet className="h-7 w-7 text-emerald-400" />
            Importar Receitas
          </h1>
          <p className="text-gray-400 mt-1">
            Importe o arquivo Excel com os dados de receitas por cliente e projeto.
          </p>
        </div>

        {/* Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors ${
            dragActive
              ? "border-emerald-400 bg-emerald-500/10"
              : "border-gray-700 hover:border-gray-500 bg-gray-800/50"
          }`}
        >
          <Upload className="h-10 w-10 mx-auto text-gray-500 mb-3" />
          <p className="text-gray-300 font-medium">
            Arraste o arquivo aqui ou clique para selecionar
          </p>
          <p className="text-gray-500 text-sm mt-1">
            Formatos aceitos: .xlsx, .xls, .csv
          </p>
          {file && (
            <p className="text-emerald-400 text-sm mt-3 font-medium">
              {file.name} ({(file.size / 1024).toFixed(1)} KB)
            </p>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
            }}
          />
        </div>

        {/* Validation Indicators */}
        {file && headers.length > 0 && (
          <div className="bg-gray-800 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-gray-300 mb-3">
              Validacao de Colunas
            </h3>
            <div className="flex flex-wrap gap-3">
              {REQUIRED_COLUMNS.map((col) => (
                <div
                  key={col}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
                    columnValid[col]
                      ? "bg-green-500/15 text-green-400"
                      : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {columnValid[col] ? (
                    <CheckCircle className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  {col}
                </div>
              ))}
              {["receita_bruta", "impostos"].map((col) => {
                const found = headers.some((h) => normalize(h).includes(col.replace("_", " ").split(" ")[0]));
                return (
                  <div
                    key={col}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium ${
                      found
                        ? "bg-green-500/15 text-green-400"
                        : "bg-yellow-500/15 text-yellow-400"
                    }`}
                  >
                    {found ? (
                      <CheckCircle className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    {col} {!found && "(opcional)"}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Preview Table */}
        {preview.length > 0 && (
          <div className="bg-gray-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-700">
              <h3 className="text-sm font-semibold text-gray-300">
                Preview (primeiras {preview.length} linhas)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-700">
                    {headers.map((h) => (
                      <th
                        key={h}
                        className="px-3 py-2 text-left text-xs font-medium text-gray-400 uppercase tracking-wider whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, i) => (
                    <tr
                      key={i}
                      className="border-b border-gray-700/50 hover:bg-gray-750"
                    >
                      {headers.map((h) => (
                        <td
                          key={h}
                          className="px-3 py-2 text-gray-300 whitespace-nowrap max-w-[200px] truncate"
                        >
                          {String(row[h] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import Button */}
        {file && (
          <div className="flex items-center gap-4">
            <button
              onClick={handleImport}
              disabled={loading || !allValid}
              className={`px-6 py-2.5 rounded-lg font-medium text-sm flex items-center gap-2 transition-colors ${
                loading || !allValid
                  ? "bg-gray-700 text-gray-500 cursor-not-allowed"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white"
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importando...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Importar
                </>
              )}
            </button>
            {!allValid && file && (
              <p className="text-red-400 text-sm">
                Corrija as colunas faltantes antes de importar.
              </p>
            )}
          </div>
        )}

        {/* Result Toast */}
        {result && (
          <div
            className={`rounded-xl p-4 ${
              result.success
                ? "bg-green-500/15 border border-green-500/30"
                : "bg-red-500/15 border border-red-500/30"
            }`}
          >
            <div className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle className="h-5 w-5 text-green-400" />
              ) : (
                <XCircle className="h-5 w-5 text-red-400" />
              )}
              <span className={result.success ? "text-green-300" : "text-red-300"}>
                {result.success
                  ? `Importacao concluida! ${result.linhas} linhas importadas.`
                  : `Erro: ${result.error}`}
              </span>
            </div>
            {result.erros > 0 && result.detalhes_erros.length > 0 && (
              <div className="mt-3 text-sm text-yellow-400 space-y-1">
                <p className="font-medium">{result.erros} erro(s):</p>
                {result.detalhes_erros.map((e, i) => (
                  <p key={i} className="text-yellow-500/80 ml-2">
                    {e}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
