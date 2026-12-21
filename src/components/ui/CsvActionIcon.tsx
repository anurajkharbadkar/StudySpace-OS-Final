"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, Upload, FileSpreadsheet } from "lucide-react";
import { Button } from "./Button";

interface CsvActionIconProps {
  onExport: () => void;
  onImport?: () => void;
}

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
      <Button
        type="button"
        variant="secondary"
        size="icon"
        onClick={onExport}
        aria-label="Export CSV"
        title="Export CSV"
        className="shrink-0"
      >
        <Download className="w-4 h-4" strokeWidth={1.75} />
      </Button>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <Button
        type="button"
        variant="secondary"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-label="Import & Export CSV"
        aria-expanded={open}
        title="Import & Export CSV"
      >
        <FileSpreadsheet className="w-4 h-4" strokeWidth={1.75} />
      </Button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-48 rounded-control border border-line bg-surface shadow-lift p-2 z-40 space-y-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={Upload}
            onClick={() => {
              setOpen(false);
              onImport();
            }}
            className="w-full !justify-start !border-0 !text-ink hover:!bg-sunken"
          >
            Bulk Import CSV
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={Download}
            onClick={() => {
              setOpen(false);
              onExport();
            }}
            className="w-full !justify-start !border-0 !text-ink hover:!bg-sunken"
          >
            Export CSV
          </Button>
        </div>
      )}
    </div>
  );
}
