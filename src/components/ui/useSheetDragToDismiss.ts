"use client";

import { useCallback, useEffect, useRef } from "react";
import type React from "react";

/**
 * Provides GPU-accelerated vertical drag-to-dismiss behavior for mobile bottom sheets.
 * Updates DOM transforms via requestAnimationFrame with zero React re-renders during drag.
 */
export function useSheetDragToDismiss(isOpen: boolean, onClose: () => void) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const lastOffsetYRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearTimers();
    dragStartYRef.current = null;
    lastOffsetYRef.current = 0;

    if (!isOpen) return;

    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet) return;

    // Smoothly enter from bottom without CSS @keyframes transform conflicts.
    sheet.style.transition = "none";
    sheet.style.transform = "translate3d(0, 28px, 0)";
    sheet.style.opacity = "0";
    if (backdrop) {
      backdrop.style.transition = "none";
      backdrop.style.opacity = "0";
    }

    const enterRaf = requestAnimationFrame(() => {
      sheet.style.transition =
        "transform 240ms cubic-bezier(0.32, 0.72, 0, 1), opacity 180ms ease-out";
      sheet.style.transform = "translate3d(0, 0, 0)";
      sheet.style.opacity = "1";
      if (backdrop) {
        backdrop.style.transition = "opacity 200ms ease-out";
        backdrop.style.opacity = "1";
      }
    });

    return () => {
      cancelAnimationFrame(enterRaf);
      clearTimers();
    };
  }, [isOpen, clearTimers]);

  const finishDrag = useCallback(() => {
    if (dragStartYRef.current === null) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    const offsetY = lastOffsetYRef.current;
    const elapsedMs = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = offsetY / elapsedMs;

    dragStartYRef.current = null;
    lastOffsetYRef.current = 0;

    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet) return;

    if (offsetY > 72 || (offsetY > 28 && velocity > 0.38)) {
      sheet.style.transition =
        "transform 170ms cubic-bezier(0.32, 0.72, 0, 1), opacity 150ms ease-out";
      sheet.style.transform = "translate3d(0, 100%, 0)";
      sheet.style.opacity = "0";
      if (backdrop) {
        backdrop.style.transition = "opacity 160ms ease-out";
        backdrop.style.opacity = "0";
      }
      closeTimerRef.current = setTimeout(() => {
        onClose();
      }, 150);
    } else {
      sheet.style.transition =
        "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)";
      sheet.style.transform = "translate3d(0, 0, 0)";
      if (backdrop) {
        backdrop.style.transition = "opacity 200ms ease-out";
        backdrop.style.opacity = "1";
      }
    }
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const onPointerMoveWindow = (e: PointerEvent) => {
      if (dragStartYRef.current === null) return;
      const rawDelta = e.clientY - dragStartYRef.current;
      // Gentle rubber-band resistance when pulling upward; 1:1 tracking downward.
      const nextOffset = rawDelta < 0 ? rawDelta * 0.14 : rawDelta;
      lastOffsetYRef.current = nextOffset;

      if (rafIdRef.current !== null) return;
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        const sheet = sheetRef.current;
        const backdrop = backdropRef.current;
        if (sheet) {
          sheet.style.transform = `translate3d(0, ${lastOffsetYRef.current}px, 0)`;
        }
        if (backdrop && lastOffsetYRef.current > 0) {
          backdrop.style.opacity = String(
            Math.max(0.2, 1 - lastOffsetYRef.current / 320)
          );
        }
      });
    };

    const onPointerEndWindow = () => {
      finishDrag();
    };

    window.addEventListener("pointermove", onPointerMoveWindow, { passive: true });
    window.addEventListener("pointerup", onPointerEndWindow);
    window.addEventListener("pointercancel", onPointerEndWindow);

    return () => {
      window.removeEventListener("pointermove", onPointerMoveWindow);
      window.removeEventListener("pointerup", onPointerEndWindow);
      window.removeEventListener("pointercancel", onPointerEndWindow);
    };
  }, [isOpen, finishDrag]);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    clearTimers();
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    lastOffsetYRef.current = 0;

    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transition = "none";
      sheet.style.willChange = "transform";
    }
    if (backdrop) {
      backdrop.style.transition = "none";
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported in synthetic test environments.
    }
  };

  return {
    sheetRef,
    backdropRef,
    handleProps: {
      onPointerDown,
    },
  };
}
