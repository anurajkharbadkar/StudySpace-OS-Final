"use client";

import React from "react";
import { Compass, Sparkles } from "lucide-react";
import { Button } from "./Button";

export interface PageIntroProps {
  title: string;
  body: string;
  onDismiss: () => void;
  onStartTour?: () => void;
  showTourLabel?: string;
  dismissLabel?: string;
  className?: string;
}

/**
 * Directive Section 6.4 Page Intro Card:
 * `accent-soft` surface, 16px radius, shown on first visit with
 * "Show me around" + "Got it" actions.
 */
export function PageIntro({
  title,
  body,
  onDismiss,
  onStartTour,
  showTourLabel = "Show me around",
  dismissLabel = "Got it",
  className = "",
}: PageIntroProps) {
  return (
    <section
      aria-label={title}
      className={`rounded-card bg-accent-soft border border-line p-4 space-y-3 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="w-9 h-9 rounded-control bg-surface text-accent inline-flex items-center justify-center shrink-0"
        >
          <Sparkles className="w-4 h-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="font-display text-section font-bold text-ink">
            {title}
          </h2>
          <p className="text-row text-ink-2">{body}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onStartTour && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={Compass}
            onClick={onStartTour}
          >
            {showTourLabel}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onDismiss}
        >
          {dismissLabel}
        </Button>
      </div>
    </section>
  );
}
