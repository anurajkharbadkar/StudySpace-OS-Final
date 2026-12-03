"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, Upload, FileSpreadsheet } from "lucide-react";

interface CsvActionIconProps {
  onExport: () => void;
  onImport?: () => void;
}

/**
 * Compact 40x40px icon button for CSV Export (or Import & Export menu when `onImport` is provided).
 */
export function CsvActionIcon({ onExport, onImport }: CsvActionIconProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  if (!onImport) {
    return (
      <button
        type="button"
        onClick={onExport}
        aria-label="Export CSV"
        title="Export CSV"
        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#00A896] shadow-2xs transition-colors cursor-pointer shrink-0"
      >
        <Download className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Import & Export CSV"
        aria-expanded={open}
        title="Import & Export CSV"
        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#00A896] shadow-2xs transition-colors cursor-pointer"
      >
        <FileSpreadsheet className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-44 rounded-xl border border-[#E2E8F0] bg-white shadow-lg py-1 z-40">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onImport();
            }}
            className="w-full px-3 py-2 text-left text-xs font-semibold text-[#0D2137] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#00A896]" />
            <span>Bulk Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExport();
            }}
            className="w-full px-3 py-2 text-left text-xs font-semibold text-[#0D2137] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00A896]" />
            <span>Export CSV</span>
          </button>
        </div>
      )}
    </div>
  );
}
