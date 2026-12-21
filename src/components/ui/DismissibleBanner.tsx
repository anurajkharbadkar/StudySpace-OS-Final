"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";

export type DismissibleBannerTone = "warn" | "info" | "neutral";

export interface DismissibleBannerProps {
  children: React.ReactNode;
  action?: React.ReactNode;
  tone?: DismissibleBannerTone;
  storageKey?: string;
  dismissLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

const TONE_CLASSES: Record<DismissibleBannerTone, string> = {
  warn: "bg-warn-bg border-line text-ink",
  info: "bg-accent-soft border-line text-ink",
  neutral: "bg-sunken border-line text-ink",
};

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
      className={`px-4 py-2.5 rounded-control border flex items-center justify-between gap-3 text-secondary ${TONE_CLASSES[tone]} ${className}`}
    >
      <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 font-medium">{children}</div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleDismiss}
        aria-label={dismissLabel}
        className="!w-8 !h-8 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </Button>
    </div>
  );
}
