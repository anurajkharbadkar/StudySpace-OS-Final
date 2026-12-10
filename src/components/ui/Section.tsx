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
 * - "card": single 1px bordered container, flat without shadow
 * - "bleed": edge-to-edge on phones (-mx-4 border-y), transitioning to a 1px card on sm+
 */
export function Section({
  variant = "plain",
  className = "",
  children,
}: SectionProps) {
  const variantClasses =
    variant === "card"
      ? "bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 sm:p-6"
      : variant === "bleed"
      ? "-mx-4 sm:mx-0 bg-white dark:bg-slate-900 border-y sm:border sm:rounded-2xl border-[#E2E8F0] dark:border-slate-800 overflow-hidden"
      : variant === "list"
      ? "-mx-4 sm:mx-0 bg-white dark:bg-slate-900 lg:bg-transparent lg:dark:bg-transparent border-y lg:border-0 border-[#E2E8F0] dark:border-slate-800"
      : "space-y-4";

  return <div className={`${variantClasses} ${className}`}>{children}</div>;
}
