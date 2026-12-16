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
  | "critical_overstay";

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  size?: "sm" | "md";
  dot?: boolean;
  /** "pill" (22px borderless pill for tables/detail headers) or "inline" (6px dot + word for lists/rows) */
  appearance?: "pill" | "inline";
}

const PAYMENT_MODE_VARIANTS = new Set<BadgeVariant>([
  "cash",
  "upi",
  "bank",
  "card",
  "neutral",
]);

const STYLES: Record<BadgeVariant, { pill: string; inlineText: string; dotColor: string }> = {
  active: {
    pill: "bg-ok-tint text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  available: {
    pill: "bg-ok-tint text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  on_time: {
    pill: "bg-ok-tint text-ok",
    inlineText: "text-ok",
    dotColor: "bg-ok-dot",
  },
  expiring: {
    pill: "bg-warn-tint text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  grace_period: {
    pill: "bg-warn-tint text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  overstay: {
    pill: "bg-warn-tint text-warn",
    inlineText: "text-warn",
    dotColor: "bg-warn-dot",
  },
  overdue: {
    pill: "bg-bad-tint text-bad",
    inlineText: "text-bad",
    dotColor: "bg-bad-dot",
  },
  critical_overstay: {
    pill: "bg-bad-tint text-bad",
    inlineText: "text-bad",
    dotColor: "bg-bad-dot",
  },
  occupied: {
    pill: "bg-info-tint text-info",
    inlineText: "text-info",
    dotColor: "bg-info-dot",
  },
  blocked: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
  neutral: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
  cash: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
  upi: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
  bank: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
  card: {
    pill: "bg-neutral-tint text-neutral",
    inlineText: "text-neutral",
    dotColor: "bg-neutral-dot",
  },
};

export function Badge({
  variant,
  children,
  size = "sm",
  dot,
  appearance = "pill",
}: BadgeProps) {
  const current = STYLES[variant] ?? STYLES.neutral;
  const showDot =
    appearance === "inline"
      ? true
      : dot !== undefined
      ? dot
      : !PAYMENT_MODE_VARIANTS.has(variant);

  if (appearance === "inline") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-caption font-medium ${current.inlineText} whitespace-nowrap`}
      >
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`}
        />
        {children}
      </span>
    );
  }

  const sizeClasses =
    size === "sm"
      ? "h-[22px] px-2.5 text-caption font-medium"
      : "h-6 px-3 text-caption font-medium";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full ${sizeClasses} ${current.pill} whitespace-nowrap`}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`}
        />
      )}
      {children}
    </span>
  );
}
