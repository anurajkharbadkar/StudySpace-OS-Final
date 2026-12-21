"use client";

import React, { useState } from "react";
import { Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, X, Download } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";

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
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Bulk Student CSV Import"
      subtitle="Validate rows before committing to the library register."
      width="max-w-[560px]"
    >
      <div className="space-y-4 text-sm">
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

            <Button
              type="button"
              variant="secondary"
              size="md"
              icon={Download}
              onClick={handleDownloadTemplate}
            >
              Download Template
            </Button>
          </div>

          <div>
            <label
              htmlFor="bulk-csv-textarea"
              className="block text-secondary font-medium text-ink-2 mb-1.5"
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
              className="w-full p-3.5 rounded-control border-[1.5px] border-line-strong bg-surface text-ink font-mono text-secondary focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-control bg-bad-bg border border-bad/25 flex items-center gap-2 text-secondary text-bad"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{errorMsg}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-3 border border-line rounded-card p-4 bg-sunken">
              <div className="flex flex-wrap items-center gap-4 tabular-nums text-secondary">
                <span className="text-ink-2">
                  Total rows: <strong className="text-ink">{preview.totalRows}</strong>
                </span>
                <span className="text-ok">
                  Valid: <strong>{preview.validCount}</strong>
                </span>
                <span className={preview.errorCount > 0 ? "text-bad" : "text-ink-3"}>
                  Errors: <strong>{preview.errorCount}</strong>
                </span>
                {preview.errors.length > 0 && (
                  <Button
                    type="button"
                    variant="danger-outline"
                    size="sm"
                    icon={Download}
                    onClick={handleDownloadErrorsCsv}
                    className="ml-auto"
                  >
                    Error CSV
                  </Button>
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
                    <thead className="bg-bad-bg text-bad border-b border-line">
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
                          <td className="py-1.5 px-2.5 text-ink">{err.fullName || "—"}</td>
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

        <div className="pt-4 border-t border-line flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            loading={isLoading}
            onClick={handlePreview}
          >
            {isLoading ? "Validating..." : "Validate & Preview"}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={
              isLoading ||
              !preview ||
              preview.errorCount > 0 ||
              preview.validCount === 0
            }
            onClick={handleCommit}
          >
            Confirm &amp; Import
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
