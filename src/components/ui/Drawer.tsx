"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import { Button } from "./Button";

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
  mobileMode?: "sheet" | "fullscreen";
  printable?: boolean;
}

export function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = "max-w-[560px]",
  mobileMode = "sheet",
  printable = false,
}: DrawerProps) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const dragOffsetRef = useRef<number>(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setShouldRender(true);
      setDragOffsetY(0);
      dragOffsetRef.current = 0;
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsVisible(true);
          panelRef.current?.focus();
        });
      });
      return () => cancelAnimationFrame(raf1);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setDragOffsetY(0);
        dragOffsetRef.current = 0;
        previousFocusRef.current?.focus();
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (shouldRender) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [shouldRender]);

  const endDrag = useCallback(() => {
    if (dragStartYRef.current === null) return;
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const currentOffset = dragOffsetRef.current;
    const velocity = currentOffset / elapsed;

    dragStartYRef.current = null;
    setIsDragging(false);

    if (currentOffset > 80 || velocity > 0.4) {
      onClose();
    } else {
      dragOffsetRef.current = 0;
      setDragOffsetY(0);
    }
  }, [onClose]);

  useEffect(() => {
    if (!isDragging) return;

    const onPointerMoveWindow = (e: PointerEvent) => {
      if (dragStartYRef.current === null) return;
      const deltaY = e.clientY - dragStartYRef.current;
      const next = deltaY > 0 ? deltaY : deltaY * 0.12;
      dragOffsetRef.current = next;
      setDragOffsetY(next);
    };

    const onPointerUpWindow = () => {
      endDrag();
    };

    window.addEventListener("pointermove", onPointerMoveWindow);
    window.addEventListener("pointerup", onPointerUpWindow);
    window.addEventListener("pointercancel", onPointerUpWindow);
    return () => {
      window.removeEventListener("pointermove", onPointerMoveWindow);
      window.removeEventListener("pointerup", onPointerUpWindow);
      window.removeEventListener("pointercancel", onPointerUpWindow);
    };
  }, [isDragging, endDrag]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (mobileMode === "fullscreen") return;
    if (typeof window !== "undefined" && window.innerWidth >= 640) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    dragOffsetRef.current = 0;
    setIsDragging(true);
  };

  if (!shouldRender) return null;

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden ${
        printable ? "print:static print:overflow-visible print:inset-auto" : "no-print"
      }`}
    >
      <div
        onClick={onClose}
        className={`no-print fixed inset-0 bg-night/50 backdrop-blur-xs transition-opacity duration-200 ease-out ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        className={`fixed max-w-full pointer-events-none flex ${
          printable ? "print:static print:block print:w-full" : ""
        } ${
          mobileMode === "fullscreen"
            ? "inset-0 items-stretch justify-stretch sm:inset-y-0 sm:right-0 sm:left-auto sm:justify-end sm:pl-10"
            : "inset-x-0 bottom-0 items-end justify-center sm:inset-y-0 sm:right-0 sm:left-auto sm:items-stretch sm:justify-end sm:pl-10"
        }`}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          style={
            mobileMode === "sheet" && (isDragging || dragOffsetY !== 0)
              ? { transform: `translateY(${dragOffsetY}px)` }
              : undefined
          }
          className={`pointer-events-auto w-full sm:w-screen ${width} bg-surface text-ink border-t sm:border-t-0 sm:border-l border-line shadow-lift flex flex-col focus:outline-none ${
            printable
              ? "print:static print:w-full print:max-w-none print:h-auto print:max-h-none print:border-0 print:shadow-none print:translate-x-0 print:translate-y-0"
              : ""
          } ${
            mobileMode === "fullscreen"
              ? "h-dvh max-h-dvh rounded-none sm:h-full pb-[env(safe-area-inset-bottom)] sm:pb-0"
              : "max-h-[88dvh] sm:max-h-none sm:h-full rounded-t-sheet sm:rounded-none pb-[env(safe-area-inset-bottom)] sm:pb-0"
          } ${
            isDragging
              ? "transition-none"
              : isVisible
              ? "transition-transform duration-[220ms] ease-out"
              : "transition-transform duration-[160ms] ease-in"
          } ${
            isVisible
              ? "translate-y-0 translate-x-0"
              : mobileMode === "fullscreen"
              ? "translate-x-full"
              : "translate-y-full sm:translate-y-0 sm:translate-x-full"
          }`}
        >
          <div
            onPointerDown={handlePointerDown}
            className={`${printable ? "no-print " : ""}select-none px-4 sm:px-6 border-b border-line bg-surface shrink-0 ${
              mobileMode === "fullscreen"
                ? "py-3 sm:py-4 rounded-none"
                : "touch-none pt-2.5 sm:pt-4 pb-3.5 sm:pb-4 rounded-t-sheet sm:rounded-none cursor-grab active:cursor-grabbing sm:cursor-default"
            }`}
          >
            {mobileMode === "sheet" && (
              <div className="sm:hidden flex justify-center pb-2.5">
                <span
                  aria-hidden="true"
                  className="w-9 h-1 rounded-full bg-line-strong"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {mobileMode === "fullscreen" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onClose}
                    aria-label="Back"
                    className="sm:hidden -ml-2"
                  >
                    <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
                  </Button>
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-sheet-title font-bold text-ink truncate">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-secondary text-ink-3 mt-0.5 truncate">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                className={`${printable ? "no-print " : ""}${
                  mobileMode === "fullscreen" ? "hidden sm:flex " : "flex "
                }-mr-2`}
                aria-label="Close"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </Button>
            </div>
          </div>

          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 sm:px-6 py-4 sm:py-5">
            {children}
          </div>
          {footer && (
            <div className="shrink-0 border-t border-line bg-surface px-4 sm:px-6 py-3.5">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
