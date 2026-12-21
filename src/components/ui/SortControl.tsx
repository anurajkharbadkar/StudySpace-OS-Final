"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, RotateCcw, X } from "lucide-react";
import { Button } from "./Button";
import { useSheetDragToDismiss } from "./useSheetDragToDismiss";

export interface SortOption<K extends string = string> {
  key: K;
  label: string;
  description?: string;
}

export interface SortControlProps<K extends string = string> {
  options: SortOption<K>[];
  value: K;
  defaultValue?: K;
  onChange: (key: K) => void;
  onReset?: () => void;
  showPrefix?: boolean;
  className?: string;
}

export function SortControl<K extends string = string>({
  options,
  value,
  defaultValue = "default" as K,
  onChange,
  onReset,
  showPrefix = true,
  className = "",
}: SortControlProps<K>) {
  const [open, setOpen] = useState(false);
  const { sheetRef, backdropRef, handleProps } = useSheetDragToDismiss(
    open,
    () => setOpen(false)
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const activeOption =
    options.find((opt) => opt.key === value) || options[0];

  return (
    <>
      <Button
        type="button"
        variant="link"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={`Sorted by: ${activeOption?.label || "Default"}`}
        className={`!text-ink-3 hover:!text-ink !font-medium max-w-full min-w-0 ${className}`}
      >
        {showPrefix && <span className="shrink-0">Sorted by:</span>}
        <span className="font-semibold text-ink truncate">{activeOption?.label}</span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.75}
          className="w-4 h-4 opacity-75 shrink-0"
        />
      </Button>

      {open && (
        <div
          ref={backdropRef}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-night/50 backdrop-blur-xs p-0 sm:p-4"
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Sort options"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[400px] bg-surface text-ink rounded-t-sheet sm:rounded-card border-t sm:border border-line shadow-lift overflow-hidden"
          >
            <div
              {...handleProps}
              className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-line touch-none select-none"
            >
              <div
                aria-hidden="true"
                className="pb-2 flex justify-center sm:hidden"
              >
                <span className="w-9 h-1 rounded-full bg-line-strong" />
              </div>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sheet-title font-bold text-ink">
                  Sort by
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="-mr-2"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} />
                </Button>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-2 divide-y divide-line">
              {options.map((opt) => {
                const selected = opt.key === value;
                return (
                  <Button
                    key={opt.key}
                    type="button"
                    variant="link"
                    size="md"
                    onClick={() => {
                      onChange(opt.key);
                      setOpen(false);
                    }}
                    className="w-full !min-h-12 !py-2.5 !px-1 !justify-between !text-left !no-underline"
                  >
                    <div className="min-w-0 text-left">
                      <p
                        className={`text-row ${
                          selected
                            ? "font-semibold text-accent"
                            : "font-medium text-ink"
                        }`}
                      >
                        {opt.label}
                      </p>
                      {opt.description && (
                        <p className="text-secondary text-ink-3">
                          {opt.description}
                        </p>
                      )}
                    </div>
                    {selected && (
                      <Check
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="w-4 h-4 text-accent shrink-0"
                      />
                    )}
                  </Button>
                );
              })}
            </div>

            {value !== defaultValue && onReset && (
              <div className="px-4 sm:px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-line">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  icon={RotateCcw}
                  onClick={() => {
                    onReset();
                    setOpen(false);
                  }}
                  className="w-full"
                >
                  Reset to default
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
