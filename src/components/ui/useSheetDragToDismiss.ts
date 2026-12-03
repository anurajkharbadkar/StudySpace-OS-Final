"use client";

import { useEffect, useRef, useState } from "react";
import type React from "react";

/**
 * Provides vertical drag-to-dismiss behavior for mobile bottom sheets.
 * Supports touch, stylus, and mouse pointer dragging on the sheet grab handle.
 */
export function useSheetDragToDismiss(isOpen: boolean, onClose: () => void) {
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) {
      setDragOffsetY(0);
      setIsDragging(false);
      dragStartYRef.current = null;
    }
  }, [isOpen]);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported in synthetic test environments.
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (dragStartYRef.current === null) return;
    const deltaY = Math.max(0, e.clientY - dragStartYRef.current);
    setDragOffsetY(deltaY);
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (dragStartYRef.current === null) return;
    const deltaY = Math.max(0, e.clientY - dragStartYRef.current);
    const elapsedMs = Date.now() - dragStartTimeRef.current;
    dragStartYRef.current = null;
    setIsDragging(false);

    if (deltaY > 80 || (deltaY > 36 && elapsedMs < 220)) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  return {
    sheetStyle: {
      transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
      transition: isDragging ? "none" : "transform 200ms ease-out",
    } satisfies React.CSSProperties,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
