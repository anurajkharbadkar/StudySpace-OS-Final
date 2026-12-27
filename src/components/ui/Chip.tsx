"use client";

import React from "react";
import { Button } from "./Button";

export type ChipTone = "neutral" | "selected" | "ok" | "warn" | "bad" | "lamp";

export interface ChipProps {
  tone?: ChipTone;
  children: React.ReactNode;
  icon?: React.ReactNode;
  interactive?: boolean;
  onClick?: () => void;
  ariaPressed?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: "bg-sunken text-ink-2 border border-transparent",
  selected: "bg-accent-soft text-accent border-[1.5px] border-accent",
  ok: "bg-ok-bg text-ok border border-transparent",
  warn: "bg-warn-bg text-warn border border-transparent",
  bad: "bg-bad-bg text-bad border border-transparent",
  lamp: "bg-warn-bg text-lamp-ink border border-transparent",
};

/**
 * Canonical 28px pill/chip (99px radius, 12.5px text, 600 weight).
 * Status is never shown by color alone — always pair with text.
 */
export function Chip({
  tone = "neutral",
  children,
  icon,
  interactive = false,
  onClick,
  ariaPressed,
  className = "",
}: ChipProps) {
  const interactiveNeutral =
    interactive && tone === "neutral"
      ? "bg-sunken text-ink-2 border-[1.5px] border-line-strong hover:text-ink"
      : TONE_CLASSES[tone];

  const baseClass = `inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-full text-chip font-semibold whitespace-nowrap ${interactiveNeutral} ${className}`;

  if (onClick) {
    return (
      <Button
        type="button"
        variant={tone === "selected" ? "ghost" : "secondary"}
        size="sm"
        aria-pressed={ariaPressed}
        onClick={onClick}
        className={`relative shrink-0 whitespace-nowrap !min-h-7 !h-7 !px-3 !py-0 !rounded-full !text-chip after:content-[""] after:absolute after:-inset-y-2 after:inset-x-0 lg:after:hidden ${interactiveNeutral} ${className}`}
      >
        {icon}
        <span>{children}</span>
      </Button>
    );
  }

  return (
    <span className={baseClass}>
      {icon}
      <span>{children}</span>
    </span>
  );
}
