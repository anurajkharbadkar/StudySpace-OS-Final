"use client";

import React, { useState } from "react";
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, X, Download } from "lucide-react";

interface PreviewError {
  row: number;
  fullName: string;
  phone: string;
  reason: string;
}

interface PreviewResponse {
  totalRows: number;
  validCount: number;
  errorCount: number;
  errors: PreviewError[];
}

export function BulkImportModal({
  isOpen,
  onClose,
  tenantId,
  userRole,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string;
  userRole: string;
  onImported: (count: number) => void;
}) {
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    const sample = [
      "fullName,phone,email,kycDocType,examTarget,notes",
      "Aarav Patil,9822112233,aarav@example.com,Aadhaar Card,MPSC,Morning shift preference",
      "Sneha Joshi,+91 98221 12244,sneha@example.com,PAN Card,UPSC,Silent zone",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studyspace-import-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadErrorsCsv = () => {
    if (!preview || preview.errors.length === 0) return;
    const rows = [
      "row,fullName,phone,reason",
      ...preview.errors.map(
        (e) =>
          `${e.row},"${(e.fullName || "").replace(/"/g, '""')}","${(e.phone || "").replace(/"/g, '""')}","${e.reason.replace(/"/g, '""')}"`
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "studyspace-import-errors.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setPreview(null);
    setErrorMsg(null);
  };

  const handlePreview = async () => {
    setErrorMsg(null);
    if (!csvText.trim()) {
      setErrorMsg("Please upload a CSV file or paste CSV rows first.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/students/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({ csvText, mode: "preview" }),
      });
      const data = (await res.json()) as PreviewResponse & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to validate CSV.");
        return;
      }
      setPreview(data);
    } catch {
      setErrorMsg("Network error while validating CSV.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCommit = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/students/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": userRole,
        },
        body: JSON.stringify({ csvText, mode: "commit" }),
      });
      const data = (await res.json()) as {
        importedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || "Import failed.");
        return;
      }
      onImported(data.importedCount ?? 0);
      setCsvText("");
      setPreview(null);
      onClose();
    } catch {
      setErrorMsg("Network error while importing students.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Student CSV Import"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E2E8F0] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00A896]/10 text-[#00A896] flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#0D2137]">
                Bulk Student CSV Import
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Validate rows before committing to the library register.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Choose CSV File</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="bulk-csv-textarea"
              className="block font-semibold text-slate-700 mb-1"
            >
              CSV Content (Columns: fullName, phone, email, kycDocType, examTarget, notes)
            </label>
            <textarea
              id="bulk-csv-textarea"
              rows={6}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreview(null);
              }}
              placeholder="fullName,phone,email,kycDocType,examTarget&#10;Aarav Patil,9822112233,aarav@example.com,Aadhaar Card,MPSC"
              className="w-full p-3 rounded-xl border border-slate-300 font-mono text-[11px] focus:outline-hidden focus:border-[#00A896]"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-red-700"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="text-slate-700">
                  Total Rows: <strong>{preview.totalRows}</strong>
                </span>
                <span className="text-emerald-700">
                  Valid: <strong>{preview.validCount}</strong>
                </span>
                <span className={preview.errorCount > 0 ? "text-red-700" : "text-slate-500"}>
                  Errors: <strong>{preview.errorCount}</strong>
                </span>
                {preview.errors.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorsCsv}
                    className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-white text-red-700 font-sans text-[11px] font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Error CSV</span>
                  </button>
                )}
              </div>

              {preview.errorCount === 0 && preview.validCount > 0 && (
                <div className="flex items-center gap-2 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>All rows passed validation. Ready to import.</span>
                </div>
              )}

              {preview.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-red-200 rounded-lg bg-white">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-red-50 text-red-800 border-b border-red-200">
                      <tr>
                        <th className="py-1.5 px-2.5">Row</th>
                        <th className="py-1.5 px-2.5">Name</th>
                        <th className="py-1.5 px-2.5">Phone</th>
                        <th className="py-1.5 px-2.5">Validation Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.errors.map((err) => (
                        <tr key={`${err.row}-${err.phone}`}>
                          <td className="py-1.5 px-2.5 font-mono">{err.row}</td>
                          <td className="py-1.5 px-2.5">{err.fullName || "-"}</td>
                          <td className="py-1.5 px-2.5 font-mono">{err.phone || "-"}</td>
                          <td className="py-1.5 px-2.5 text-red-700">{err.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={handlePreview}
            className="px-3.5 py-2 rounded-xl border border-[#00A896] text-[#00A896] hover:bg-[#E6F7F5] text-xs font-semibold cursor-pointer"
          >
            {isLoading ? "Validating..." : "Validate & Preview"}
          </button>
          <button
            type="button"
            disabled={
              isLoading ||
              !preview ||
              preview.errorCount > 0 ||
              preview.validCount === 0
            }
            onClick={handleCommit}
            className="px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            Confirm &amp; Import
          </button>
        </div>
      </div>
    </div>
  );
}
