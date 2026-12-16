"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, Upload, FileSpreadsheet } from "lucide-react";
import { buttonClasses } from "./Button";

interface CsvActionIconProps {
  onExport: () => void;
  onImport?: () => void;
}

/**
 * Compact icon button for CSV Export (or Import & Export menu when `onImport` is provided).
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
        className={buttonClasses({
          variant: "secondary",
          size: "icon",
          className: "shrink-0",
        })}
      >
        <Download className="w-4 h-4" strokeWidth={1.75} />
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
        className={buttonClasses({
          variant: "secondary",
          size: "icon",
        })}
      >
        <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-48 rounded-control border border-line bg-surface elevation-1 p-2 z-40 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onImport();
            }}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-tag text-left text-sm font-medium text-fg hover:bg-sunken flex items-center gap-2.5 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-accent" strokeWidth={1.75} />
            <span>Bulk Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onExport();
            }}
            className="w-full min-h-11 lg:min-h-10 px-3 rounded-tag text-left text-sm font-medium text-fg hover:bg-sunken flex items-center gap-2.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-accent" strokeWidth={1.75} />
            <span>Export CSV</span>
          </button>
        </div>
      )}
    </div>
  );
}
