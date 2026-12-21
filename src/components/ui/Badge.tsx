import React from "react";

export type BadgeVariant =
  | "active"
  | "expiring"
  | "overdue"
  | "occupied"
  | "available"
  | "blocked"
  | "neutral"
  | "cash"
  | "upi"
  | "bank"
  | "card"
  | "on_time"
  | "grace_period"
  | "overstay"
  | "critical_overstay"
  | "lamp";

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  size?: "sm" | "md";
  dot?: boolean;
  /** "pill" (28px chip for tables/detail headers) or "inline" (inline status word for rows) */
  appearance?: "pill" | "inline";
}

const STYLES: Record<BadgeVariant, { pill: string; inlineText: string; dotColor: string }> = {
  active: {
    pill: "bg-ok-bg text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  available: {
    pill: "bg-ok-bg text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  on_time: {
    pill: "bg-ok-bg text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  expiring: {
    pill: "bg-warn-bg text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  grace_period: {
    pill: "bg-warn-bg text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  overstay: {
    pill: "bg-warn-bg text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  lamp: {
    pill: "bg-warn-bg text-lamp-ink",
    inlineText: "text-lamp-ink",
    dotColor: "bg-lamp",
  },
  overdue: {
    pill: "bg-bad-bg text-bad",
    inlineText: "text-bad",
    dotColor: "bg-bad-dot",
  },
  critical_overstay: {
    pill: "bg-bad-bg text-bad",
    inlineText: "text-bad",
    dotColor: "bg-bad-dot",
  },
  occupied: {
    pill: "bg-accent-soft text-accent",
    inlineText: "text-accent",
    dotColor: "bg-accent",
  },
  blocked: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
  neutral: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
  cash: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
  upi: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
  bank: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
  card: {
    pill: "bg-sunken text-ink-2",
    inlineText: "text-ink-2",
    dotColor: "bg-line-strong",
  },
};

export function Badge({
  variant,
  children,
  size = "sm",
  appearance = "pill",
}: BadgeProps) {
  const current = STYLES[variant] ?? STYLES.neutral;

  if (appearance === "inline") {
    return (
      <span
        className={`inline-flex items-center text-secondary font-medium ${current.inlineText} whitespace-nowrap`}
      >
        {children}
      </span>
    );
  }

  const sizeClasses =
    size === "sm"
      ? "h-7 px-3 text-chip font-semibold"
      : "h-7 px-3.5 text-chip font-semibold";

  return (
    <span
      className={`inline-flex items-center rounded-full ${sizeClasses} ${current.pill} whitespace-nowrap`}
    >
      {children}
    </span>
  );
}
