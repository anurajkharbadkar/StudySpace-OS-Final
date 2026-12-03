"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";

interface ElasticSeatCanvasProps {
  children: React.ReactNode;
  disabledPan?: boolean;
}

const MIN_SCALE = 0.6;
const MAX_SCALE = 2.4;
const SPRING_TRANSITION = "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)";

function clampElastic(value: number, min: number, max: number, stiffness = 0.32): number {
  if (value < min) return min - (min - value) * stiffness;
  if (value > max) return max + (value - max) * stiffness;
  return value;
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

function getTouchMidpoint(t1: React.Touch, t2: React.Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function ElasticSeatCanvas({
  children,
  disabledPan = false,
}: ElasticSeatCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isAnimating, setIsAnimating] = useState(false);

  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinchStateRef = useRef<{
    startDist: number;
    startScale: number;
    startMid: { x: number; y: number };
    startPan: { x: number; y: number };
  } | null>(null);
  const pointerPanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
    moved: boolean;
  } | null>(null);

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const snapBackToOriginal = useCallback(() => {
    clearResetTimer();
    setIsAnimating(true);
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, [clearResetTimer]);

  const scheduleAutoSnapBack = useCallback(
    (delayMs: number) => {
      clearResetTimer();
      resetTimerRef.current = setTimeout(() => {
        snapBackToOriginal();
      }, delayMs);
    },
    [clearResetTimer, snapBackToOriginal]
  );

  useEffect(() => {
    return () => clearResetTimer();
  }, [clearResetTimer]);

  // Trackpad pinch / Ctrl+Scroll elastic zoom -> auto-resets after idle
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();

    const rect = containerRef.current?.getBoundingClientRect();
    const cursorX = rect ? e.clientX - rect.left - rect.width / 2 : 0;
    const cursorY = rect ? e.clientY - rect.top - rect.height / 2 : 0;

    setIsAnimating(false);
    setScale((prev) => {
      const nextRaw = prev * Math.exp(-e.deltaY * 0.008);
      const next = clampElastic(nextRaw, MIN_SCALE, MAX_SCALE, 0.3);
      const ratio = next / prev;
      setPan((p) => ({
        x: cursorX - (cursorX - p.x) * ratio,
        y: cursorY - (cursorY - p.y) * ratio,
      }));
      return next;
    });

    scheduleAutoSnapBack(500);
  };

  // Touch 2-finger pinch elastic zoom -> auto-resets on release
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      clearResetTimer();
      setIsAnimating(false);
      pinchStateRef.current = {
        startDist: getTouchDistance(e.touches[0], e.touches[1]),
        startScale: scale,
        startMid: getTouchMidpoint(e.touches[0], e.touches[1]),
        startPan: pan,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStateRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const ratio = dist / Math.max(1, pinchStateRef.current.startDist);
      const nextScale = clampElastic(
        pinchStateRef.current.startScale * ratio,
        MIN_SCALE,
        MAX_SCALE,
        0.3
      );
      setIsAnimating(false);
      setScale(nextScale);
      setPan({
        x: pinchStateRef.current.startPan.x + (mid.x - pinchStateRef.current.startMid.x),
        y: pinchStateRef.current.startPan.y + (mid.y - pinchStateRef.current.startMid.y),
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchStateRef.current && e.touches.length < 2) {
      pinchStateRef.current = null;
      snapBackToOriginal();
    }
  };

  // Mouse / single-pointer elastic pan -> auto-resets on release
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabledPan || e.button !== 0) return;
    // Do not intercept clicks on interactive buttons/controls
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, select, [data-canvas-control]")) {
      return;
    }
    clearResetTimer();
    pointerPanRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPan: pan,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = pointerPanRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    if (!active.moved && Math.hypot(dx, dy) < 6) return;

    active.moved = true;
    setIsAnimating(false);
    setPan({
      x: clampElastic(active.startPan.x + dx, -180, 180, 0.35),
      y: clampElastic(active.startPan.y + dy, -120, 120, 0.35),
    });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = pointerPanRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    const wasMoved = active.moved;
    pointerPanRef.current = null;
    if (wasMoved) {
      snapBackToOriginal();
    }
  };

  // Button zoom (+/-) with elastic auto-return after brief inspection window
  const handleStepZoom = (delta: number) => {
    setIsAnimating(true);
    setScale((prev) => clampElastic(Number((prev + delta).toFixed(2)), 0.7, 2.0, 0.4));
    scheduleAutoSnapBack(1400);
  };

  const zoomPercent = Math.round(scale * 100);
  const isModified = Math.abs(scale - 1) > 0.01 || Math.abs(pan.x) > 1 || Math.abs(pan.y) > 1;

  return (
    <div
      ref={containerRef}
      data-testid="seat-canvas"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onDoubleClick={snapBackToOriginal}
      className="relative w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] select-none touch-pan-y"
      style={{
        backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
        backgroundSize: "20px 20px",
      }}
    >
      {/* Floating Canvas Zoom Controls */}
      <div
        data-canvas-control="true"
        className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-0.5 p-1 rounded-xl bg-white/95 backdrop-blur border border-[#E2E8F0] shadow-xs"
      >
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => handleStepZoom(-0.25)}
          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#0D2137] hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          onClick={snapBackToOriginal}
          className="min-h-[36px] px-2.5 rounded-lg font-mono tabular-nums text-xs font-semibold text-[#0D2137] hover:bg-slate-100 transition-colors inline-flex items-center gap-1 cursor-pointer"
        >
          <span>{zoomPercent}%</span>
          {isModified && <RotateCcw className="w-3 h-3 text-[#00A896]" />}
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => handleStepZoom(0.25)}
          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#0D2137] hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Elastic Transformed Canvas Layer */}
      <div
        data-testid="seat-canvas-surface"
        className="scroll-x w-full p-4 pt-14 sm:p-5 sm:pt-14 [--seat-w:64px] sm:[--seat-w:72px]"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
          transformOrigin: "center center",
          transition: isAnimating ? SPRING_TRANSITION : "none",
          willChange: "transform",
        }}
      >
        {children}
      </div>

      {/* Subtle Canvas Hint */}
      <div className="px-3 py-1.5 border-t border-[#E2E8F0]/80 bg-white/80 text-[11px] text-[#64748B] flex items-center justify-between gap-2">
        <span>Pinch, drag, or Ctrl+Scroll to zoom (auto-resets)</span>
        <span className="font-mono tabular-nums text-[#0D2137] font-medium">
          {isModified ? "Elastic active" : "100% Fit"}
        </span>
      </div>
    </div>
  );
}
