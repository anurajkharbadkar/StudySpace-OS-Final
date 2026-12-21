import React from "react";

export type CardTone = "default" | "night" | "soft";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<CardTone, string> = {
  default: "bg-surface text-ink border border-line rounded-card p-4",
  night:
    "bg-gradient-to-br from-night to-night-2 text-white border border-transparent rounded-card p-4",
  soft: "bg-accent-soft text-ink border border-line rounded-card p-4",
};

/**
 * Canonical Card (16px radius, 16px padding, no shadow at rest, never nested).
 */
export function Card({
  tone = "default",
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div className={`${TONE_CLASSES[tone]} ${className}`} {...rest}>
      {children}
    </div>
  );
}
