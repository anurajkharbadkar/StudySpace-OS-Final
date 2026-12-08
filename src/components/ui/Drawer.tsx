"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: string;
  mobileMode?: "sheet" | "fullscreen";
}

export function Drawer({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  width = "max-w-xl",
  mobileMode = "sheet",
}: DrawerProps) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const dragOffsetRef = useRef<number>(0);

  // Smooth mount/unmount animation lifecycle
  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setDragOffsetY(0);
      dragOffsetRef.current = 0;
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setIsVisible(true));
      });
      return () => cancelAnimationFrame(raf1);
    } else {
      setIsVisible(false);
      const timer = setTimeout(() => {
        setShouldRender(false);
        setDragOffsetY(0);
        dragOffsetRef.current = 0;
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  // ESC key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll when open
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
    // Bottom sheet drag applies on mobile (< 640px)
    if (typeof window !== "undefined" && window.innerWidth >= 640) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    dragOffsetRef.current = 0;
    setIsDragging(true);
  };

  if (!shouldRender) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Smooth Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-[#0D2137]/40 backdrop-blur-xs transition-opacity duration-300 ease-out ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Mobile: Bottom Sheet or Fullscreen | Desktop (sm+): Right Side Drawer */}
      <div
        className={`fixed max-w-full pointer-events-none flex ${
          mobileMode === "fullscreen"
            ? "inset-0 items-stretch justify-stretch sm:inset-y-0 sm:right-0 sm:left-auto sm:justify-end sm:pl-10"
            : "inset-x-0 bottom-0 items-end justify-center sm:inset-y-0 sm:right-0 sm:left-auto sm:items-stretch sm:justify-end sm:pl-10"
        }`}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          style={
            mobileMode === "sheet" && (isDragging || dragOffsetY !== 0)
              ? { transform: `translateY(${dragOffsetY}px)` }
              : undefined
          }
          className={`pointer-events-auto w-full sm:w-screen ${width} bg-white dark:bg-slate-900 shadow-2xl flex flex-col ${
            mobileMode === "fullscreen"
              ? "h-dvh max-h-dvh rounded-none sm:h-full sm:rounded-l-2xl pb-[env(safe-area-inset-bottom)] sm:pb-0"
              : "max-h-[88dvh] sm:max-h-none sm:h-full rounded-t-2xl sm:rounded-t-none sm:rounded-l-2xl pb-[env(safe-area-inset-bottom)] sm:pb-0"
          } ${
            isDragging
              ? "transition-none"
              : "transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          } ${
            isVisible
              ? "translate-y-0 translate-x-0"
              : mobileMode === "fullscreen"
              ? "translate-x-full"
              : "translate-y-full sm:translate-y-0 sm:translate-x-full"
          }`}
        >
          {/* Header (Slide-to-dismiss on sheet mode; Back button on mobile fullscreen mode; X on desktop) */}
          <div
            onPointerDown={handlePointerDown}
            className={`select-none px-4 sm:px-6 border-b border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 sm:rounded-tl-2xl sm:rounded-tr-none ${
              mobileMode === "fullscreen"
                ? "py-3 sm:py-4 rounded-none"
                : "touch-none pt-2.5 sm:pt-4 pb-3.5 sm:pb-4 rounded-t-2xl cursor-grab active:cursor-grabbing sm:cursor-default"
            }`}
          >
            {/* Center Handle Pill (Mobile sheet mode only) */}
            {mobileMode === "sheet" && (
              <div className="sm:hidden flex justify-center pb-2.5">
                <span
                  aria-hidden="true"
                  className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {mobileMode === "fullscreen" && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Back"
                    className="sm:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0D2137] hover:bg-[#E2E8F0] dark:text-slate-300 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-[#0D2137] dark:text-slate-100 truncate">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center rounded-lg text-[#64748B] hover:text-[#0D2137] hover:bg-[#E2E8F0] dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 sm:py-5">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
