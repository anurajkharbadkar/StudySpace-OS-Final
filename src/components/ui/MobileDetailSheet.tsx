"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X, ChevronRight, ArrowUpRight } from "lucide-react";
import { Button } from "./Button";
import { GuidingDot, type GuidingDotTone } from "./GuidingDot";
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
  dotTone?: GuidingDotTone;
  dotPulse?: boolean;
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
    dotTone?: GuidingDotTone;
    dotPulse?: boolean;
  } | null;
  secondaryActions?: DetailSheetAction[];
  topLink?: {
    label: string;
    href: string;
    onClick?: () => void;
  };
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
  topLink,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center lg:items-stretch justify-center lg:justify-end bg-night/50 backdrop-blur-xs p-0 sm:p-4 lg:p-0"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[480px] lg:max-w-[480px] bg-surface text-ink rounded-t-sheet sm:rounded-card lg:rounded-none border-t sm:border border-line lg:border-y-0 lg:border-r-0 shadow-lift max-h-[88dvh] lg:h-dvh lg:max-h-dvh flex flex-col overflow-hidden focus:outline-none"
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
            <span className="w-9 h-1 rounded-full bg-line-strong" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-sheet-title font-bold text-ink">
                {title}
              </h3>
              {subtitle && (
                <p className="text-secondary text-ink-3 mt-0.5">{subtitle}</p>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Close"
              className="-mt-1 -mr-2"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        {/* Scrollable Sheet / Drawer Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {confirmingAction ? (
            <div className="space-y-4 py-1">
              <div className="p-4 rounded-card bg-bad-bg border border-bad/25 space-y-1">
                <p className="font-semibold text-row text-bad">
                  {confirmingAction.confirmTitle || `${confirmingAction.label}?`}
                </p>
                <p className="text-secondary text-ink-2">
                  {confirmingAction.confirmDescription ||
                    "Please confirm before completing this action."}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => setConfirmingAction(null)}
                  className="w-full"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="lg"
                  onClick={() => {
                    const fn = confirmingAction.onClick;
                    setConfirmingAction(null);
                    setShowMoreMenu(false);
                    fn();
                  }}
                  className="w-full"
                >
                  {confirmingAction.confirmLabel || confirmingAction.label}
                </Button>
              </div>
            </div>
          ) : showMoreMenu ? (
            <div className="space-y-3">
              <div className="divide-y divide-line rounded-card border border-line overflow-hidden">
                {secondaryActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <Button
                      key={act.id}
                      type="button"
                      variant={act.danger ? "danger" : "ghost"}
                      size="md"
                      onClick={() => {
                        if (act.danger) {
                          setConfirmingAction(act);
                        } else {
                          setShowMoreMenu(false);
                          act.onClick();
                        }
                      }}
                      className={`w-full !min-h-12 !px-4 !justify-between !rounded-none !border-0 ${
                        act.danger
                          ? "!bg-transparent hover:!bg-bad-bg !text-bad"
                          : "!text-ink hover:!bg-sunken"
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
                      {act.dotTone && (
                        <GuidingDot
                          tone={act.dotTone}
                          size="xs"
                          placement="inset-top-right"
                          pulse={Boolean(act.dotPulse)}
                        />
                      )}
                      <ChevronRight
                        className="w-4 h-4 opacity-50 shrink-0"
                        aria-hidden="true"
                      />
                    </Button>
                  );
                })}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={() => setShowMoreMenu(false)}
                className="w-full"
              >
                Back
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {topLink && (
                <div className="flex justify-end">
                  <Link
                    href={topLink.href}
                    onClick={() => {
                      topLink.onClick?.();
                      onClose();
                    }}
                    className="min-h-9 inline-flex items-center gap-1 text-caption font-semibold text-accent hover:underline"
                  >
                    <span>{topLink.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              )}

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
                    <Button
                      type="button"
                      variant={
                        primaryAction.tone === "soft" ? "secondary" : "primary"
                      }
                      size="lg"
                      onClick={primaryAction.onClick}
                      className="w-full"
                    >
                      {primaryAction.dotTone && (
                        <GuidingDot
                          tone={primaryAction.dotTone}
                          size="sm"
                          placement="top-right"
                          ringSurface="surface"
                          pulse={Boolean(primaryAction.dotPulse)}
                        />
                      )}
                      <span>{primaryAction.label}</span>
                    </Button>
                  )}

                  {secondaryActions.length > 0 && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={() => setShowMoreMenu(true)}
                        className="lg:hidden w-full"
                      >
                        More actions
                      </Button>
                      <div className="hidden lg:block pt-2">
                        <div className="divide-y divide-line rounded-card border border-line overflow-hidden">
                          {secondaryActions.map((act) => {
                            const Icon = act.icon;
                            return (
                              <Button
                                key={act.id}
                                type="button"
                                variant={act.danger ? "danger" : "ghost"}
                                size="sm"
                                onClick={() => {
                                  if (act.danger) {
                                    setConfirmingAction(act);
                                  } else {
                                    act.onClick();
                                  }
                                }}
                                className={`w-full !min-h-11 !px-4 !justify-between !rounded-none !border-0 ${
                                  act.danger
                                    ? "!bg-transparent hover:!bg-bad-bg !text-bad"
                                    : "!text-ink hover:!bg-sunken"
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
                                {act.dotTone && (
                                  <GuidingDot
                                    tone={act.dotTone}
                                    size="xs"
                                    placement="inset-top-right"
                                    pulse={Boolean(act.dotPulse)}
                                  />
                                )}
                                <ChevronRight
                                  className="w-4 h-4 opacity-50 shrink-0"
                                  aria-hidden="true"
                                />
                              </Button>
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
