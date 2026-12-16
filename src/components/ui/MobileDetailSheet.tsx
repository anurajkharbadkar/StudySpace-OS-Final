"use client";

import React, { useEffect, useRef, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import { buttonClasses } from "./Button";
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
  const [confirmingAction, setConfirmingAction] =
    useState<DetailSheetAction | null>(null);
  const { sheetRef, backdropRef, handleProps } = useSheetDragToDismiss(
    isOpen,
    onClose
  );
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setShowMoreMenu(false);
      setConfirmingAction(null);
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = requestAnimationFrame(() => {
      const panel = sheetRef.current;
      if (!panel) return;
      const firstFocusable = panel.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      (firstFocusable || panel).focus();
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose, sheetRef]);

  if (!isOpen) return null;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center lg:items-stretch justify-center lg:justify-end bg-navy/50 backdrop-blur-xs p-0 sm:p-4 lg:p-0"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[480px] lg:max-w-[480px] bg-surface text-fg rounded-t-sheet sm:rounded-container lg:rounded-none border border-line lg:border-y-0 lg:border-r-0 elevation-2 max-h-[88dvh] lg:h-dvh lg:max-h-dvh flex flex-col overflow-hidden focus:outline-none"
      >
        {/* Drag handle + Header */}
        <div
          {...handleProps}
          className="px-4 sm:px-6 pt-2.5 pb-3 lg:pt-5 lg:pb-4 border-b border-line touch-none select-none cursor-grab active:cursor-grabbing sm:cursor-default shrink-0"
        >
          <div
            aria-hidden="true"
            className="pb-2.5 flex justify-center sm:hidden"
          >
            <span className="w-9 h-1 rounded-full bg-fg-3/40" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sheet-title font-semibold text-fg">
                {title}
              </h3>
              {subtitle && (
                <p className="text-secondary text-fg-3 mt-0.5">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Close"
              className="hidden sm:flex w-10 h-10 -mt-1 -mr-2 items-center justify-center rounded-control text-fg-3 hover:text-fg hover:bg-sunken transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet / Drawer Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {confirmingAction ? (
            <div className="space-y-4 py-1">
              <div className="p-4 rounded-container bg-bad-tint border border-bad/25 space-y-1">
                <p className="font-semibold text-sm text-bad">
                  {confirmingAction.confirmTitle || `${confirmingAction.label}?`}
                </p>
                <p className="text-secondary text-fg-2">
                  {confirmingAction.confirmDescription ||
                    "Please confirm before completing this action."}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingAction(null)}
                  className={buttonClasses({
                    variant: "secondary",
                    size: "lg",
                    className: "w-full",
                  })}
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
                  className={buttonClasses({
                    variant: "danger",
                    size: "lg",
                    className: "w-full",
                  })}
                >
                  {confirmingAction.confirmLabel || confirmingAction.label}
                </button>
              </div>
            </div>
          ) : showMoreMenu ? (
            <div className="space-y-3">
              <div className="divide-y divide-line rounded-container border border-line overflow-hidden">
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
                      className={`w-full min-h-11 px-4 flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                        act.danger
                          ? "text-bad hover:bg-bad-tint"
                          : "text-fg hover:bg-sunken"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {Icon && (
                          <Icon
                            className="w-4 h-4 shrink-0 opacity-80"
                            aria-hidden="true"
                          />
                        )}
                        <span>{act.label}</span>
                      </span>
                      <ChevronRight
                        className="w-4 h-4 opacity-50 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowMoreMenu(false)}
                className={buttonClasses({
                  variant: "secondary",
                  size: "lg",
                  className: "w-full",
                })}
              >
                Back
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {fields.length > 0 && (
                <dl className="grid grid-cols-2 gap-2.5">
                  {fields.map((field) => (
                    <div
                      key={field.label}
                      className="bg-sunken rounded-control px-3 py-2.5 min-w-0"
                    >
                      <dt className="text-caption text-fg-3">{field.label}</dt>
                      <dd
                        className={`mt-0.5 text-sm font-semibold text-fg break-words tabular-nums ${
                          field.mono ? "font-mono" : ""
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
                <div className="space-y-2 pt-2">
                  {primaryAction && (
                    <button
                      type="button"
                      onClick={primaryAction.onClick}
                      className={buttonClasses({
                        variant:
                          primaryAction.tone === "soft"
                            ? "secondary"
                            : "primary",
                        size: "lg",
                        className: "w-full",
                      })}
                    >
                      {primaryAction.label}
                    </button>
                  )}

                  {secondaryActions.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowMoreMenu(true)}
                        className={buttonClasses({
                          variant: "secondary",
                          size: "lg",
                          className: "lg:hidden w-full",
                        })}
                      >
                        More actions
                      </button>
                      <div className="hidden lg:block pt-2">
                        <div className="divide-y divide-line rounded-container border border-line overflow-hidden">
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
                                    act.onClick();
                                  }
                                }}
                                className={`w-full min-h-10 px-4 flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors cursor-pointer ${
                                  act.danger
                                    ? "text-bad hover:bg-bad-tint"
                                    : "text-fg hover:bg-sunken"
                                }`}
                              >
                                <span className="flex items-center gap-2.5">
                                  {Icon && (
                                    <Icon
                                      className="w-4 h-4 shrink-0 opacity-80"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span>{act.label}</span>
                                </span>
                                <ChevronRight
                                  className="w-4 h-4 opacity-50 shrink-0"
                                  aria-hidden="true"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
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
