"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ElasticSeatCanvasProps {
  children: React.ReactNode;
  disabledPan?: boolean;
  contained?: boolean;
  headerLeft?: React.ReactNode;
  fitTriggerKey?: string | number;
  viewportClassName?: string;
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
  contained = false,
  headerLeft,
  fitTriggerKey,
  viewportClassName,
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
  const needsFitRef = useRef(false);
  const lastViewportWidthRef = useRef(0);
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
      // Wait for non-zero layout dimensions so first paint never stays stuck offscreen or unscaled
      needsFitRef.current = true;
      setIsAnimating(true);
      setScale(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    needsFitRef.current = false;
    lastViewportWidthRef.current = vp.clientWidth;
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
    if (typeof ResizeObserver === "undefined") return;
    const vp = viewportRef.current;
    const world = worldRef.current;
    if (!vp || !world) return;
    const observer = new ResizeObserver(() => {
      const widthChanged =
        lastViewportWidthRef.current > 0 &&
        vp.clientWidth > 0 &&
        Math.abs(vp.clientWidth - lastViewportWidthRef.current) > 8;
      if (
        (needsFitRef.current || widthChanged) &&
        vp.clientWidth > 0 &&
        world.offsetWidth > 0
      ) {
        fitToViewport();
      }
    });
    observer.observe(vp);
    observer.observe(world);
    return () => observer.disconnect();
  }, [fitToViewport]);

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
    <div
      className={
        contained
          ? "relative rounded-card border border-line bg-page overflow-hidden"
          : "relative -mx-4 sm:-mx-6 lg:-mx-8 bg-page border-t border-line"
      }
    >
      {headerLeft && (
        <div className="px-4 sm:px-8 pt-3 text-caption text-fg-3">{headerLeft}</div>
      )}
      {/* Open Unboxed Pan/Zoom Canvas (scrolls horizontally cleanly in edit mode) */}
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
        onDoubleClick={disabledPan ? undefined : fitToViewport}
        className={`relative w-full bg-page select-none ${
          disabledPan
            ? viewportClassName ||
              "min-h-[340px] overflow-x-auto overflow-y-visible scroll-x touch-pan-x touch-pan-y"
            : `overflow-hidden ${
                viewportClassName ||
                "h-[calc(100dvh-348px)] sm:h-[calc(100dvh-300px)] lg:h-[calc(100dvh-248px)]"
              } touch-none cursor-grab active:cursor-grabbing`
        }`}
      >
        <div
          ref={worldRef}
          data-testid="seat-canvas-surface"
          className={`inline-block min-w-max ${
            contained ? "px-3.5 sm:px-5 py-4 pb-6" : "px-4 sm:px-8 py-4 pb-10"
          }`}
          style={{
            transform: disabledPan ? undefined : `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
            transformOrigin: "0 0",
            transition: isAnimating && !disabledPan ? SPRING_TRANSITION : "none",
            willChange: disabledPan ? undefined : "transform",
          }}
        >
          {children}
        </div>

        {/* Minimal Floating Vertical Zoom Controls (View / Pan Mode only) */}
        {!disabledPan && (
        <div className="absolute right-3 bottom-3 z-20 flex flex-col rounded-control border border-line bg-surface/95 elevation-1 overflow-hidden divide-y divide-line">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Zoom in"
            onClick={() => handleStepZoom(0.25)}
            title="Zoom in"
            className="!w-11 !h-11 !min-h-11 !p-0 !rounded-none !border-0 !text-fg hover:!bg-sunken"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Reset zoom"
            onClick={resetToOneHundred}
            title="Reset to 100%"
            className="!w-11 !h-9 !min-h-9 !p-0 !rounded-none !border-0 tabular-nums !text-overline !font-semibold !text-fg-2 hover:!text-fg hover:!bg-sunken"
          >
            <span>{zoomPercent}%</span>
            {zoomPercent !== 100 && <RotateCcw className="w-2.5 h-2.5 ml-0.5 text-accent hidden" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Zoom out"
            onClick={() => handleStepZoom(-0.25)}
            title="Zoom out"
            className="!w-11 !h-11 !min-h-11 !p-0 !rounded-none !border-0 !text-fg hover:!bg-sunken"
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
        </div>
        )}
      </div>
    </div>
  );
}
