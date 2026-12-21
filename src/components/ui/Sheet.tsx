"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";
import { useSheetDragToDismiss } from "./useSheetDragToDismiss";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SheetProps["size"]>, string> = {
  sm: "sm:max-w-[400px]",
  md: "sm:max-w-[480px]",
  lg: "sm:max-w-[560px]",
};

/**
 * Canonical Sheet:
 * - Phone (<640px): bottom sheet with 20px top radius, 36x4 line-strong grab bar, 88dvh max height.
 * - Tablet & Laptop (640px / 1024px+): centered 480px dialog with shadow-lift and line border.
 * - Traps focus, returns focus to trigger on close, closes on Escape & scrim tap.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  size = "md",
  className = "",
}: SheetProps) {
  const { sheetRef, backdropRef, handleProps } = useSheetDragToDismiss(open, onClose);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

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
  }, [open, onClose, sheetRef]);

  if (!open) return null;

  return (
    <div
      ref={backdropRef}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-night/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${SIZE_CLASSES[size]} bg-surface text-ink rounded-t-sheet sm:rounded-card border-t sm:border border-line shadow-lift max-h-[88dvh] flex flex-col overflow-hidden focus:outline-none ${className}`}
      >
        <div
          {...handleProps}
          className="px-4 sm:px-6 pt-2.5 pb-3 border-b border-line touch-none select-none cursor-grab active:cursor-grabbing sm:cursor-default shrink-0"
        >
          <div aria-hidden="true" className="pb-2.5 flex justify-center sm:hidden">
            <span className="w-9 h-1 rounded-full bg-line-strong" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-sheet-title font-bold text-ink">
                {title}
              </h2>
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

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4">
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-surface border-t border-line shadow-lift shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
