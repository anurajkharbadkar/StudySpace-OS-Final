"use client";

import { useEffect, useRef, useState } from "react";

export interface UseActionGuideOptions {
  /** Whether this target should currently attract user focus and scroll into view. */
  active: boolean;
  /** Automatically focus the target (or first focusable input/button inside it). */
  autoFocus?: boolean;
  /** Delay in ms before scrolling/focusing so drawers/modals finish mounting. */
  delayMs?: number;
  /** Duration in ms to show the soft highlight halo (0 = keep until deactivated). */
  durationMs?: number;
  /** Scroll alignment inside nearest scrollable container ("nearest" avoids hiding top banners). */
  scrollBlock?: ScrollLogicalPosition;
}

/**
 * Guides the user directly to an action target (button, filter chip, or missing
 * form field) by scrolling it into view, optionally focusing its input, and
 * rendering a non-blocking temporary highlight halo.
 */
export function useActionGuide<T extends HTMLElement = HTMLElement>({
  active,
  autoFocus = true,
  delayMs = 120,
  durationMs = 3500,
  scrollBlock = "nearest",
}: UseActionGuideOptions) {
  const ref = useRef<T | null>(null);
  const [highlighted, setHighlighted] = useState(false);

  useEffect(() => {
    if (!active) {
      setHighlighted(false);
      return;
    }

    setHighlighted(true);
    const focusTimer = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;

      if (typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: scrollBlock });
      }

      if (autoFocus) {
        const focusable = el.matches(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
          ? el
          : el.querySelector<HTMLElement>(
              'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            );
        focusable?.focus({ preventScroll: true });
      }
    }, delayMs);

    let clearTimer: number | undefined;
    if (durationMs > 0) {
      clearTimer = window.setTimeout(() => {
        setHighlighted(false);
      }, durationMs);
    }

    return () => {
      window.clearTimeout(focusTimer);
      if (clearTimer !== undefined) {
        window.clearTimeout(clearTimer);
      }
    };
  }, [active, autoFocus, delayMs, durationMs, scrollBlock]);

  return {
    ref,
    highlighted,
    dismissGuide: () => setHighlighted(false),
  };
}
