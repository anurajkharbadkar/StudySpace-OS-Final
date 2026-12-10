"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, RotateCcw, X } from "lucide-react";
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
        className={`relative inline-flex items-center gap-1 min-h-[28px] py-0.5 text-xs font-medium text-[#5E7279] hover:text-[#0D2137] dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer after:content-[""] after:absolute after:-inset-y-2 after:-inset-x-2 ${className}`}
      >
        {showPrefix && <span>Sorted by:</span>}
        <span className="font-semibold text-[#0D2137] dark:text-slate-200">
          {activeOption?.label}
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
      </button>

      {open && (
        <div
          ref={backdropRef}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D2137]/50 backdrop-blur-xs p-0 sm:p-4"
        >
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Sort options"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-100 rounded-t-3xl sm:rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div
              {...handleProps}
              className="px-5 pt-2.5 pb-3 border-b border-[#E2E8F0] dark:border-slate-800 touch-none select-none"
            >
              <div
                aria-hidden="true"
                className="pb-2 flex justify-center sm:hidden"
              >
                <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-slate-700" />
              </div>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#0D2137] dark:text-slate-100">
                  Sort by
                </h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-5 py-2 divide-y divide-[#E2E8F0] dark:divide-slate-800">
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
                    className="w-full min-h-[48px] py-2 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm ${
                          selected
                            ? "font-bold text-[#008F80] dark:text-teal-400"
                            : "font-medium text-[#0D2137] dark:text-slate-100"
                        }`}
                      >
                        {opt.label}
                      </p>
                      {opt.description && (
                        <p className="text-xs text-[#5E7279] dark:text-slate-400">
                          {opt.description}
                        </p>
                      )}
                    </div>
                    {selected && (
                      <Check className="w-4 h-4 text-[#008F80] dark:text-teal-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {value !== defaultValue && onReset && (
              <div className="px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-[#E2E8F0] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setOpen(false);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0D2137] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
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
