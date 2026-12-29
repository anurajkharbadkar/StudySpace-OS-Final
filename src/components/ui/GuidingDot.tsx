"use client";

import React from "react";

export type GuidingDotTone = "red" | "amber" | "teal" | "accent";
export type GuidingDotPlacement =
  | "inline"
  | "top-right"
  | "top-left"
  | "inset-top-right";

export interface GuidingDotProps {
  tone?: GuidingDotTone;
  size?: "xs" | "sm";
  pulse?: boolean;
  /** Corner position relative to a `relative` parent; defaults to `top-right`. */
  placement?: GuidingDotPlacement;
  /** Cutout ring surface so corner dots stay crisp against any background. */
  ringSurface?: "surface" | "page" | "night" | "none";
  /** Render the dot using surface contrast when placed inline on solid fills. */
  onSolid?: boolean;
  label?: string;
  className?: string;
}

const DOT_TONE_CLASSES: Record<GuidingDotTone, string> = {
  red: "bg-bad-dot",
  amber: "bg-warn-dot",
  teal: "bg-ok-dot",
  accent: "bg-accent",
};

const HALO_TONE_CLASSES: Record<GuidingDotTone, string> = {
  red: "bg-bad-dot/60",
  amber: "bg-warn-dot/60",
  teal: "bg-ok-dot/60",
  accent: "bg-accent/55",
};

const PLACEMENT_CLASSES: Record<GuidingDotPlacement, string> = {
  inline: "relative inline-flex",
  "top-right": "absolute -top-0.5 -right-0.5 z-10 pointer-events-none inline-flex",
  "top-left": "absolute -top-0.5 -left-0.5 z-10 pointer-events-none inline-flex",
  "inset-top-right":
    "absolute top-1.5 right-1.5 z-10 pointer-events-none inline-flex",
};

const RING_CLASSES: Record<NonNullable<GuidingDotProps["ringSurface"]>, string> = {
  surface: "ring-2 ring-surface",
  page: "ring-2 ring-page",
  night: "ring-2 ring-night",
  none: "",
};

/**
 * Compact semantic guiding dot placed at the top-right (or top-left) corner of
 * action targets (Sidebar -> Filter chip -> Pill -> Drawer action / Field) to
 * lead the user directly to where an action is required without shifting text.
 */
export function GuidingDot({
  tone = "amber",
  size = "sm",
  pulse = false,
  placement = "top-right",
  ringSurface,
  onSolid = false,
  label,
  className = "",
}: GuidingDotProps) {
  const sizeClass = size === "xs" ? "w-2 h-2" : "w-2.5 h-2.5";
  const resolvedRing =
    ringSurface ?? (placement === "inline" ? "none" : "surface");
  const dotClass = onSolid ? "bg-surface" : DOT_TONE_CLASSES[tone];
  const haloClass = onSolid ? "bg-surface/65" : HALO_TONE_CLASSES[tone];
  const ringClass = onSolid
    ? "ring-1 ring-surface/40"
    : RING_CLASSES[resolvedRing];

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`${PLACEMENT_CLASSES[placement]} items-center justify-center shrink-0 ${sizeClass} ${className}`}
    >
      {pulse && (
        <span
          className={`absolute inset-0 rounded-full motion-safe:animate-ping ${haloClass}`}
        />
      )}
      <span
        className={`relative block rounded-full ${sizeClass} ${dotClass} ${ringClass}`}
      />
    </span>
  );
}
