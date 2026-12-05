"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minus, Plus, RotateCcw } from "lucide-react";

interface ElasticSeatCanvasProps {
  children: React.ReactNode;
  disabledPan?: boolean;
  headerLeft?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  fitTriggerKey?: string | number;
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.0;
const OVERSCROLL_MARGIN = 48;
const SPRING_TRANSITION = "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function rubberBand(value: number, min: number, max: number, stiffness = 0.28): number {
  if (value < min) return min - (min - value) * stiffness;
  if (value > max) return max + (value - max) * stiffness;
  return value;
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

function getTouchMidpoint(
  t1: React.Touch,
  t2: React.Touch,
  rect: DOMRect | undefined
): { x: number; y: number } {
  const cx = (t1.clientX + t2.clientX) / 2;
  const cy = (t1.clientY + t2.clientY) / 2;
  if (!rect) return { x: cx, y: cy };
  return { x: cx - rect.left, y: cy - rect.top };
}

export function ElasticSeatCanvas({
  children,
  disabledPan = false,
  headerLeft,
  footerLeft,
  footerRight,
  fitTriggerKey,
}: ElasticSeatCanvasProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);

  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isAnimating, setIsAnimating] = useState(false);

  const scaleRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  scaleRef.current = scale;
  panRef.current = pan;

  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinchStateRef = useRef<{
    startDist: number;
    startScale: number;
    worldFocus: { x: number; y: number };
  } | null>(null);
  const pointerPanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
    moved: boolean;
  } | null>(null);

  const getPanBounds = useCallback((targetScale: number) => {
    const vp = viewportRef.current;
    const world = worldRef.current;
    if (!vp || !world || vp.clientWidth === 0 || world.offsetWidth === 0) {
      return { minX: -240, maxX: 240, minY: -180, maxY: 180 };
    }
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    const ww = world.offsetWidth * targetScale;
    const wh = world.offsetHeight * targetScale;

    // Allow centering when smaller than viewport, or panning across full world + margin
    const minX = ww <= vw ? Math.max(0, (vw - ww) / 2) - OVERSCROLL_MARGIN : vw - ww - OVERSCROLL_MARGIN;
    const maxX = ww <= vw ? Math.max(0, (vw - ww) / 2) + OVERSCROLL_MARGIN : OVERSCROLL_MARGIN;
    const minY = wh <= vh ? Math.max(0, (vh - wh) / 2) - OVERSCROLL_MARGIN : vh - wh - OVERSCROLL_MARGIN;
    const maxY = wh <= vh ? Math.max(0, (vh - wh) / 2) + OVERSCROLL_MARGIN : OVERSCROLL_MARGIN;
    return { minX, maxX, minY, maxY };
  }, []);

  const springIntoBounds = useCallback(
    (nextScale?: number, nextPan?: { x: number; y: number }) => {
      const targetScale = clamp(nextScale ?? scaleRef.current, MIN_SCALE, MAX_SCALE);
      const bounds = getPanBounds(targetScale);
      const curPan = nextPan ?? panRef.current;
      const targetPan = {
        x: clamp(curPan.x, bounds.minX, bounds.maxX),
        y: clamp(curPan.y, bounds.minY, bounds.maxY),
      };
      setIsAnimating(true);
      setScale(targetScale);
      setPan(targetPan);
    },
    [getPanBounds]
  );

  const fitToViewport = useCallback(() => {
    const vp = viewportRef.current;
    const world = worldRef.current;
    if (!vp || !world || vp.clientWidth === 0 || world.offsetWidth === 0) {
      setIsAnimating(true);
      setScale(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const vw = vp.clientWidth;
    const ww = world.offsetWidth;
    const rawScale = (vw - 16) / Math.max(1, ww);
    const fitScale = Number(clamp(rawScale, MIN_SCALE, 1).toFixed(2));
    const centeredX = Math.max(0, (vw - ww * fitScale) / 2);

    setIsAnimating(true);
    setScale(fitScale);
    setPan({ x: centeredX, y: 0 });
  }, []);

  const resetToOneHundred = useCallback(() => {
    const vp = viewportRef.current;
    const world = worldRef.current;
    if (!vp || !world || vp.clientWidth === 0 || world.offsetWidth === 0) {
      setIsAnimating(true);
      setScale(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const vw = vp.clientWidth;
    const ww = world.offsetWidth;
    const centeredX = ww < vw ? (vw - ww) / 2 : 0;
    setIsAnimating(true);
    setScale(1);
    setPan({ x: centeredX, y: 0 });
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      fitToViewport();
    });
    return () => cancelAnimationFrame(id);
  }, [fitTriggerKey, fitToViewport]);

  useEffect(() => {
    return () => {
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    };
  }, []);

  // Cursor-anchored wheel zoom (trackpad pinch or Ctrl/Cmd+Scroll) with elastic bounce back into valid bounds
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();

    const rect = viewportRef.current?.getBoundingClientRect();
    const cursorX = rect ? e.clientX - rect.left : 0;
    const cursorY = rect ? e.clientY - rect.top : 0;

    const prevScale = scaleRef.current;
    const prevPan = panRef.current;
    const nextRaw = prevScale * Math.exp(-e.deltaY * 0.008);
    const nextScale = rubberBand(nextRaw, MIN_SCALE, MAX_SCALE, 0.25);

    const worldX = (cursorX - prevPan.x) / prevScale;
    const worldY = (cursorY - prevPan.y) / prevScale;
    const nextPan = {
      x: cursorX - worldX * nextScale,
      y: cursorY - worldY * nextScale,
    };

    setIsAnimating(false);
    setScale(nextScale);
    setPan(nextPan);

    if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = setTimeout(() => {
      springIntoBounds();
    }, 180);
  };

  // Two-finger pinch-to-zoom + simultaneous pan
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const rect = viewportRef.current?.getBoundingClientRect();
      const mid = getTouchMidpoint(e.touches[0], e.touches[1], rect);
      const curScale = scaleRef.current;
      const curPan = panRef.current;
      setIsAnimating(false);
      pinchStateRef.current = {
        startDist: Math.max(1, getTouchDistance(e.touches[0], e.touches[1])),
        startScale: curScale,
        worldFocus: {
          x: (mid.x - curPan.x) / curScale,
          y: (mid.y - curPan.y) / curScale,
        },
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStateRef.current) {
      const rect = viewportRef.current?.getBoundingClientRect();
      const mid = getTouchMidpoint(e.touches[0], e.touches[1], rect);
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / pinchStateRef.current.startDist;
      const nextScale = rubberBand(
        pinchStateRef.current.startScale * ratio,
        MIN_SCALE,
        MAX_SCALE,
        0.28
      );
      const nextPan = {
        x: mid.x - pinchStateRef.current.worldFocus.x * nextScale,
        y: mid.y - pinchStateRef.current.worldFocus.y * nextScale,
      };
      setIsAnimating(false);
      setScale(nextScale);
      setPan(nextPan);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pinchStateRef.current && e.touches.length < 2) {
      pinchStateRef.current = null;
      springIntoBounds();
    }
  };

  // Smooth 1-finger / mouse canvas pan with rubber-band overscroll bounce
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabledPan || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, a, input, select, [draggable='true']")) {
      return;
    }
    pointerPanRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPan: panRef.current,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = pointerPanRef.current;
    if (!active || active.pointerId !== e.pointerId || pinchStateRef.current) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    if (!active.moved && Math.hypot(dx, dy) < 6) return;

    active.moved = true;
    const bounds = getPanBounds(scaleRef.current);
    setIsAnimating(false);
    setPan({
      x: rubberBand(active.startPan.x + dx, bounds.minX, bounds.maxX, 0.32),
      y: rubberBand(active.startPan.y + dy, bounds.minY, bounds.maxY, 0.32),
    });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = pointerPanRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    const wasMoved = active.moved;
    pointerPanRef.current = null;
    if (wasMoved) {
      springIntoBounds();
    }
  };

  const handleStepZoom = (delta: number) => {
    const nextScale = clamp(Number((scaleRef.current + delta).toFixed(2)), MIN_SCALE, MAX_SCALE);
    const vp = viewportRef.current;
    const cx = vp ? vp.clientWidth / 2 : 0;
    const cy = vp ? vp.clientHeight / 2 : 0;
    const prevScale = scaleRef.current;
    const prevPan = panRef.current;
    const worldX = (cx - prevPan.x) / prevScale;
    const worldY = (cy - prevPan.y) / prevScale;

    springIntoBounds(nextScale, {
      x: cx - worldX * nextScale,
      y: cy - worldY * nextScale,
    });
  };

  const zoomPercent = Math.round(scale * 100);

  return (
    <div className="w-full max-w-full min-w-0 rounded-2xl border border-[#E2E8F0] bg-white shadow-2xs overflow-hidden">
      {/* Dedicated Non-Overlapping Canvas Top Bar */}
      <div className="px-3 sm:px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">{headerLeft}</div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-50 border border-[#E2E8F0] shrink-0">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => handleStepZoom(-0.25)}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#0D2137] hover:bg-white transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={resetToOneHundred}
            title="Reset to 100%"
            className="min-h-[36px] px-2 rounded-lg font-mono tabular-nums text-xs font-semibold text-[#0D2137] hover:bg-white transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{zoomPercent}%</span>
            {zoomPercent !== 100 && <RotateCcw className="w-3 h-3 text-[#00A896]" />}
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => handleStepZoom(0.25)}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[#0D2137] hover:bg-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[#E2E8F0] mx-0.5" />
          <button
            type="button"
            aria-label="Fit canvas"
            onClick={fitToViewport}
            title="Fit floor to view"
            className="min-h-[36px] px-2 rounded-lg text-[11px] font-semibold text-[#0D2137] hover:bg-white transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 text-[#00A896]" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Viewport Layer (Never Overlaps Controls, True World Transform) */}
      <div
        ref={viewportRef}
        data-testid="seat-canvas"
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onDoubleClick={fitToViewport}
        className={`relative w-full min-h-[360px] sm:min-h-[440px] max-h-[68dvh] overflow-hidden bg-[#F8FAFC] select-none ${
          disabledPan ? "touch-pan-y" : "touch-none cursor-grab active:cursor-grabbing"
        }`}
        style={{
          backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        <div
          ref={worldRef}
          data-testid="seat-canvas-surface"
          className="inline-block min-w-max p-4 sm:p-6"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
            transformOrigin: "0 0",
            transition: isAnimating ? SPRING_TRANSITION : "none",
            willChange: "transform",
          }}
        >
          {children}
        </div>
      </div>

      {/* Bottom Sticky Legend & Minimal Counter */}
      <div className="sticky bottom-0 z-20 px-3.5 py-2.5 border-t border-[#E2E8F0] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs text-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {footerLeft ?? (
            <span className="text-[11px] text-[#64748B]">
              Drag to pan, pinch or Ctrl+Scroll to zoom
            </span>
          )}
        </div>
        <div className="ml-auto font-mono tabular-nums text-xs font-semibold text-[#0D2137] dark:text-slate-100">
          {footerRight ?? "Double-tap to fit"}
        </div>
      </div>
    </div>
  );
}
