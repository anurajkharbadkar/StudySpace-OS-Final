import React from "react";

export type SectionVariant = "plain" | "card" | "bleed" | "list";

export interface SectionProps {
  variant?: SectionVariant;
  className?: string;
  children: React.ReactNode;
}

/**
 * Shared layout container enforcing the two-surface rule:
 * - "plain": open page rhythm with spacing only (no border or background)
 * - "card": single 1px bordered 16px-radius surface, flat without shadow
 * - "bleed": edge-to-edge on phones (-mx-[18px] border-y), transitioning to a 1px card on sm+
 * - "list": phone list surface with desktop open-canvas layout (borderless on lg+)
 */
export function Section({
  variant = "plain",
  className = "",
  children,
}: SectionProps) {
  const variantClasses =
    variant === "card"
      ? "bg-surface border border-line rounded-card p-3 sm:p-4"
      : variant === "bleed"
      ? "-mx-3.5 sm:mx-0 bg-surface border-y sm:border sm:rounded-card border-line overflow-hidden"
      : variant === "list"
      ? "-mx-3.5 sm:mx-0 bg-surface lg:bg-transparent border-y lg:border-0 border-line"
      : "space-y-3 sm:space-y-4";

  return <div className={`${variantClasses} ${className}`}>{children}</div>;
}
