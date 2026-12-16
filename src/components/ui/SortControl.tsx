"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, RotateCcw, X } from "lucide-react";
import { buttonClasses } from "./Button";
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

/**
 * Compact sort trigger ("Newest first ▾" or "Sorted by: Newest first ▾") that opens a clean
 * bottom sheet on mobile (or centered modal on desktop) with 3-4 sort choices and Reset to default.
 */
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Sorted by: ${activeOption?.label || "Default"}`}
        className={`relative inline-flex items-center gap-1 min-h-7 py-0.5 text-caption font-medium text-fg-3 hover:text-fg transition-colors cursor-pointer after:content-[""] after:absolute after:-inset-y-2 after:-inset-x-2 lg:after:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-tag ${className}`}
      >
        {showPrefix && <span>Sorted by:</span>}
        <span className="font-semibold text-fg">{activeOption?.label}</span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.75}
          className="w-3.5 h-3.5 opacity-75 shrink-0"
        />
      </button>

      {open && (
        <div
          ref={backdropRef}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-navy/50 backdrop-blur-xs p-0 sm:p-4"
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Sort options"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[400px] bg-surface text-fg rounded-t-sheet sm:rounded-container border border-line elevation-2 overflow-hidden"
          >
            <div
              {...handleProps}
              className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-line touch-none select-none"
            >
              <div
                aria-hidden="true"
                className="pb-2 flex justify-center sm:hidden"
              >
                <span className="w-9 h-1 rounded-full bg-fg-3/40" />
              </div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-fg">Sort by</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="hidden sm:flex w-9 h-9 items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            <div className="px-4 sm:px-5 py-2 divide-y divide-line">
              {options.map((opt) => {
                const selected = opt.key === value;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onChange(opt.key);
                      setOpen(false);
                    }}
                    className="w-full min-h-11 py-2 flex items-center justify-between gap-3 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-tag"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          selected
                            ? "font-semibold text-accent"
                            : "font-medium text-fg"
                        }`}
                      >
                        {opt.label}
                      </p>
                      {opt.description && (
                        <p className="text-caption text-fg-3">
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
                  </button>
                );
              })}
            </div>

            {value !== defaultValue && onReset && (
              <div className="px-4 sm:px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-line">
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setOpen(false);
                  }}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "lg",
                    className: "w-full",
                  })}
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                  <span>Reset to default</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
