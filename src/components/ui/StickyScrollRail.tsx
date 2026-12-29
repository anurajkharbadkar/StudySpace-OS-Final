"use client";

import React, { useEffect, useState } from "react";
import { useOptionalTopbarActions } from "@/context/TopbarActionsContext";

/**
 * Tracks whether a sentinel element has scrolled past the sticky TopNavbar edge.
 * Uses a state callback ref so sentinels mounted after async data loading still attach.
 * Safe in SSR/jsdom environments lacking IntersectionObserver.
 */
export function useElementScrolledPast(headerHeightMobile = 48, headerHeightDesktop = 56) {
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  const [isPast, setIsPast] = useState(false);

  useEffect(() => {
    if (!sentinelEl || typeof IntersectionObserver === "undefined") return;

    const getHeaderH = () =>
      typeof window !== "undefined" && window.innerWidth >= 640
        ? headerHeightDesktop
        : headerHeightMobile;

    const syncFromRect = () => {
      const headerH = getHeaderH();
      const top = sentinelEl.getBoundingClientRect().top;
      setIsPast(top < headerH);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const headerH = getHeaderH();
        setIsPast(!entry.isIntersecting && entry.boundingClientRect.top < headerH);
      },
      {
        rootMargin: `-${getHeaderH()}px 0px 0px 0px`,
        threshold: 0,
      }
    );

    observer.observe(sentinelEl);
    syncFromRect();
    return () => observer.disconnect();
  }, [sentinelEl, headerHeightMobile, headerHeightDesktop]);

  return { sentinelRef: setSentinelEl, isPast };
}

export interface StickyScrollRailState {
  isStuck: boolean;
}

export interface StickyScrollRailProps {
  children:
    | React.ReactNode
    | ((state: StickyScrollRailState) => React.ReactNode);
  /** Disable sticky rail pinning when used inside modals or standalone test harnesses. */
  enabled?: boolean;
  /** Optional tour target attribute attached directly to the sticky container. */
  dataGuide?: string;
  className?: string;
}

/**
 * Sticky Quick-Chips & Controls Rail:
 * Keeps filter chips and inline search pinned cleanly right below TopNavbar
 * on mobile/tablet while scrolling down long lists, adding a frosted surface
 * and subtle lift shadow with smooth transitions.
 */
export function StickyScrollRail({
  children,
  enabled = true,
  dataGuide,
  className = "",
}: StickyScrollRailProps) {
  const topbarActions = useOptionalTopbarActions();
  const setStickyMeta = topbarActions?.setStickyMeta;
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsStuck(false);
      return;
    }
    if (!sentinelEl || typeof IntersectionObserver === "undefined" || typeof window === "undefined") {
      return;
    }

    const desktopQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(min-width: 1024px)")
        : null;
    const getHeaderH = () => (window.innerWidth >= 640 ? 64 : 56);

    const syncFromScroll = () => {
      if (desktopQuery?.matches) {
        setIsStuck(false);
        return;
      }
      if (window.scrollY <= 0) {
        setIsStuck(false);
        return;
      }
      const headerH = getHeaderH();
      setIsStuck(sentinelEl.getBoundingClientRect().top < headerH);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              if (desktopQuery?.matches) {
                setIsStuck(false);
                return;
              }
              const entry = entries[0];
              if (!entry) return;
              const headerH = getHeaderH();
              setIsStuck(
                !entry.isIntersecting && entry.boundingClientRect.top < headerH
              );
            },
            {
              rootMargin: `-${getHeaderH()}px 0px 0px 0px`,
              threshold: 0,
            }
          )
        : null;

    if (desktopQuery?.matches) {
      setIsStuck(false);
    }
    desktopQuery?.addEventListener("change", syncFromScroll);
    window.addEventListener("scroll", syncFromScroll, { passive: true });
    window.addEventListener("resize", syncFromScroll, { passive: true });
    observer?.observe(sentinelEl);

    return () => {
      desktopQuery?.removeEventListener("change", syncFromScroll);
      window.removeEventListener("scroll", syncFromScroll);
      window.removeEventListener("resize", syncFromScroll);
      observer?.disconnect();
    };
  }, [enabled, sentinelEl]);

  useEffect(() => {
    if (!setStickyMeta) return;
    if (!enabled || !isStuck) {
      setStickyMeta(null);
      return;
    }
    setStickyMeta({ railVisible: true });
  }, [enabled, isStuck, setStickyMeta]);

  useEffect(() => {
    return () => {
      setStickyMeta?.(null);
    };
  }, [setStickyMeta]);

  if (!enabled) {
    return (
      <div data-guide={dataGuide} className={className}>
        {typeof children === "function" ? children({ isStuck: false }) : children}
      </div>
    );
  }

  return (
    <>
      <div
        ref={setSentinelEl}
        aria-hidden="true"
        className="h-px w-full -mb-px pointer-events-none lg:hidden"
      />
      <div
        data-guide={dataGuide}
        data-sticky-rail={isStuck ? "stuck" : "inline"}
        className={`sticky top-14 sm:top-16 z-20 lg:static -mx-3.5 px-3.5 py-1.5 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:py-0 transition-[background-color,border-color] duration-150 ease-out motion-reduce:transition-none ${
          isStuck
            ? "bg-surface border-b border-line lg:bg-transparent lg:border-b-0"
            : "bg-page border-b border-transparent lg:bg-transparent"
        } ${className}`}
      >
        {typeof children === "function" ? children({ isStuck }) : children}
      </div>
    </>
  );
}
