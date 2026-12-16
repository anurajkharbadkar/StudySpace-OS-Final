"use client";

import React, { useState } from "react";
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, X, Download } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";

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
      className="fixed inset-0 z-50 bg-navy/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Student CSV Import"
    >
      <div className="w-full max-w-[560px] bg-surface text-fg rounded-container border border-line elevation-2 overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-control bg-accent-soft text-accent flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-fg">
                Bulk Student CSV Import
              </h2>
              <p className="text-caption text-fg-3">
                Validate rows before committing to the library register.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 flex items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm max-h-[75dvh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={buttonClasses({ variant: "secondary", size: "md" })}>
              <Upload className="w-4 h-4" strokeWidth={1.75} />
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
              className={buttonClasses({ variant: "secondary", size: "md" })}
            >
              <Download className="w-4 h-4" strokeWidth={1.75} />
              <span>Download Template</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="bulk-csv-textarea"
              className="block text-secondary font-medium text-fg mb-1.5"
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
              className="w-full p-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-caption focus:outline-none focus:border-accent focus:ring-3 focus:ring-accent/25"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-control bg-bad-tint border border-bad/25 flex items-center gap-2 text-secondary text-bad"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{errorMsg}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-3 border border-line rounded-container p-4 bg-sunken">
              <div className="flex flex-wrap items-center gap-4 tabular-nums text-secondary">
                <span className="text-fg-2">
                  Total rows: <strong className="text-fg">{preview.totalRows}</strong>
                </span>
                <span className="text-ok">
                  Valid: <strong>{preview.validCount}</strong>
                </span>
                <span className={preview.errorCount > 0 ? "text-bad" : "text-fg-3"}>
                  Errors: <strong>{preview.errorCount}</strong>
                </span>
                {preview.errors.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorsCsv}
                    className={buttonClasses({
                      variant: "danger-outline",
                      size: "sm",
                      className: "ml-auto",
                    })}
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Error CSV</span>
                  </button>
                )}
              </div>

              {preview.errorCount === 0 && preview.validCount > 0 && (
                <div className="flex items-center gap-2 text-ok font-medium text-secondary">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>All rows passed validation. Ready to import.</span>
                </div>
              )}

              {preview.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto border border-bad/25 rounded-control bg-surface">
                  <table className="w-full text-left text-caption">
                    <thead className="bg-bad-tint text-bad border-b border-line">
                      <tr>
                        <th className="py-1.5 px-2.5 text-overline uppercase">Row</th>
                        <th className="py-1.5 px-2.5 text-overline uppercase">Name</th>
                        <th className="py-1.5 px-2.5 text-overline uppercase">Phone</th>
                        <th className="py-1.5 px-2.5 text-overline uppercase">Validation Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {preview.errors.map((err) => (
                        <tr key={`${err.row}-${err.phone}`}>
                          <td className="py-1.5 px-2.5 tabular-nums">{err.row}</td>
                          <td className="py-1.5 px-2.5 text-fg">{err.fullName || "—"}</td>
                          <td className="py-1.5 px-2.5 tabular-nums">{err.phone || "—"}</td>
                          <td className="py-1.5 px-2.5 text-bad">{err.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-line bg-surface flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={buttonClasses({ variant: "secondary", size: "md" })}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={handlePreview}
            className={buttonClasses({ variant: "secondary", size: "md" })}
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
            className={buttonClasses({ variant: "primary", size: "md" })}
          >
            Confirm &amp; Import
          </button>
        </div>
      </div>
    </div>
  );
}
