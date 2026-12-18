"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";

export type DismissibleBannerTone = "warn" | "info" | "neutral";

export interface DismissibleBannerProps {
  children: React.ReactNode;
  action?: React.ReactNode;
  tone?: DismissibleBannerTone;
  /** Optional sessionStorage key so dismissing persists for the current session. */
  storageKey?: string;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

const TONE_CLASSES: Record<DismissibleBannerTone, string> = {
  warn: "bg-warn-tint border-line text-fg",
  info: "bg-info-tint border-line text-fg",
  neutral: "bg-sunken border-line text-fg",
};

/**
 * Shared dismissible inline notification banner for cross-module nudges and alerts.
 */
export function DismissibleBanner({
  children,
  action,
  tone = "warn",
  storageKey,
  dismissLabel = "Dismiss notice",
  onDismiss,
  className = "",
}: DismissibleBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") {
      setDismissed(false);
      return;
    }
    try {
      setDismissed(window.sessionStorage.getItem(storageKey) === "1");
    } catch {
      setDismissed(false);
    }
  }, [storageKey]);

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    if (storageKey && typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(storageKey, "1");
      } catch {
        // Ignore storage quota errors
      }
    }
    onDismiss?.();
  };

  return (
    <div
      role="status"
      className={`px-3.5 py-2.5 rounded-control border flex items-center justify-between gap-3 text-caption ${TONE_CLASSES[tone]} ${className}`}
    >
      <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 font-medium">{children}</div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={dismissLabel}
        className="relative w-7 h-7 shrink-0 inline-flex items-center justify-center rounded-tag text-fg-3 hover:text-fg hover:bg-surface/80 transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-2 lg:after:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}
