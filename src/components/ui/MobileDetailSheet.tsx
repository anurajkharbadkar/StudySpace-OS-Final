"use client";

import React, { useEffect, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import { useSheetDragToDismiss } from "./useSheetDragToDismiss";

export interface DetailField {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}

export interface DetailSheetAction {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  danger?: boolean;
  confirmTitle?: string;
  confirmDescription?: string;
  confirmLabel?: string;
}

export interface MobileDetailSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  fields: DetailField[];
  primaryAction?: {
    label: string;
    onClick: () => void;
    tone?: "primary" | "soft";
  } | null;
  secondaryActions?: DetailSheetAction[];
  children?: React.ReactNode;
}

export function MobileDetailSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  fields,
  primaryAction,
  secondaryActions = [],
  children,
}: MobileDetailSheetProps) {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState<DetailSheetAction | null>(null);
  const { sheetRef, backdropRef, handleProps } = useSheetDragToDismiss(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) {
      setShowMoreMenu(false);
      setConfirmingAction(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D2137]/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-100 rounded-t-3xl sm:rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* Mobile drag-to-dismiss grab zone (pill + header) */}
        <div
          {...handleProps}
          className="px-5 pt-2.5 pb-3 touch-none select-none cursor-grab active:cursor-grabbing sm:cursor-default shrink-0"
        >
          <div aria-hidden="true" className="pb-2.5 flex justify-center sm:hidden">
            <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-slate-700" />
          </div>

          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg font-bold leading-snug text-[#0D2137] dark:text-slate-100">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[13px] text-[#5E7279] dark:text-slate-400 mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Close"
              className="hidden sm:flex min-w-[44px] min-h-[44px] -mt-1 -mr-2 items-center justify-center rounded-xl text-[#64748B] hover:text-[#0D2137] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">

        {confirmingAction ? (
          <div className="space-y-4 py-1">
            <div className="p-4 rounded-2xl bg-[#FEF2F2] dark:bg-rose-950/30 border border-[#FECACA] dark:border-rose-800/60 space-y-1">
              <p className="font-bold text-sm text-[#991B1B] dark:text-rose-200">
                {confirmingAction.confirmTitle || `${confirmingAction.label}?`}
              </p>
              <p className="text-xs text-[#7F1D1D] dark:text-rose-300">
                {confirmingAction.confirmDescription ||
                  "Please confirm before completing this action."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmingAction(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0D2137] dark:bg-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmingAction.onClick;
                  setConfirmingAction(null);
                  setShowMoreMenu(false);
                  fn();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold cursor-pointer"
              >
                {confirmingAction.confirmLabel || confirmingAction.label}
              </button>
            </div>
          </div>
        ) : showMoreMenu ? (
          <div className="space-y-2">
            <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 overflow-hidden">
              {secondaryActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      if (act.danger) {
                        setConfirmingAction(act);
                      } else {
                        setShowMoreMenu(false);
                        act.onClick();
                      }
                    }}
                    className={`w-full min-h-[48px] px-4 flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                      act.danger
                        ? "text-[#B91C1C] hover:bg-[#FEF2F2] dark:text-rose-300 dark:hover:bg-rose-950/30"
                        : "text-[#0D2137] hover:bg-[#F8FAFC] dark:text-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {Icon && <Icon className="w-4 h-4 shrink-0 opacity-80" />}
                      <span>{act.label}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setShowMoreMenu(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0D2137] dark:bg-slate-800 dark:text-slate-100 text-sm font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Key-value details grid */}
            {fields.length > 0 && (
              <dl className="grid grid-cols-2 gap-2.5">
                {fields.map((field) => (
                  <div
                    key={field.label}
                    className="bg-[#F5F8F8] dark:bg-slate-800/70 rounded-xl px-3 py-2.5 min-w-0"
                  >
                    <dt className="text-[11.5px] font-medium text-[#5E7279] dark:text-slate-400">
                      {field.label}
                    </dt>
                    <dd
                      className={`mt-0.5 text-sm font-semibold text-[#0D2137] dark:text-slate-100 break-words ${
                        field.mono ? "font-mono tabular-nums" : "tabular-nums"
                      }`}
                    >
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {children}

            {(primaryAction || secondaryActions.length > 0) && (
              <div className="space-y-2 pt-1">
                {primaryAction && (
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    className={`w-full min-h-[46px] px-4 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                      primaryAction.tone === "soft"
                        ? "bg-[#E6F7F5] text-[#00796B] hover:bg-[#D1F2ED] dark:bg-teal-950/60 dark:text-teal-200"
                        : "bg-[#00A896] text-white hover:bg-[#008F80]"
                    }`}
                  >
                    {primaryAction.label}
                  </button>
                )}

                {secondaryActions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu(true)}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0D2137] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    More actions
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
