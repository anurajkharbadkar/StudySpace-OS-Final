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
  | "on_time"
  | "grace_period"
  | "overstay"
  | "critical_overstay";

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  size?: "sm" | "md";
  dot?: boolean;
}

export function Badge({ variant, children, size = "sm", dot = false }: BadgeProps) {
  const styles: Record<BadgeVariant, { text: string; dotColor: string }> = {
    active: {
      text: "text-[#047857] dark:text-emerald-400",
      dotColor: "bg-[#10B981]",
    },
    available: {
      text: "text-[#15803D] dark:text-emerald-400",
      dotColor: "bg-[#22C55E]",
    },
    expiring: {
      text: "text-[#B45309] dark:text-amber-400",
      dotColor: "bg-[#F59E0B]",
    },
    overdue: {
      text: "text-[#B91C1C] dark:text-rose-400",
      dotColor: "bg-[#EF4444]",
    },
    occupied: {
      text: "text-[#1D4ED8] dark:text-blue-400",
      dotColor: "bg-[#3B82F6]",
    },
    blocked: {
      text: "text-[#475569] dark:text-slate-400",
      dotColor: "bg-[#94A3B8]",
    },
    neutral: {
      text: "text-[#475569] dark:text-slate-400",
      dotColor: "bg-[#94A3B8]",
    },
    cash: {
      text: "text-[#047857] dark:text-emerald-400",
      dotColor: "bg-[#10B981]",
    },
    upi: {
      text: "text-[#00796B] dark:text-teal-400",
      dotColor: "bg-[#00A896]",
    },
    bank: {
      text: "text-[#6D28D9] dark:text-violet-400",
      dotColor: "bg-[#8B5CF6]",
    },
    on_time: {
      text: "text-[#047857] dark:text-emerald-400",
      dotColor: "bg-[#10B981]",
    },
    grace_period: {
      text: "text-[#B45309] dark:text-amber-400",
      dotColor: "bg-[#F59E0B]",
    },
    overstay: {
      text: "text-[#B45309] dark:text-amber-400",
      dotColor: "bg-[#F59E0B]",
    },
    critical_overstay: {
      text: "text-[#B91C1C] dark:text-rose-400",
      dotColor: "bg-[#EF4444]",
    },
  };

  const current = styles[variant];
  const sizeClasses =
    size === "sm"
      ? "text-[11px] font-bold uppercase tracking-wider"
      : "text-xs font-bold uppercase tracking-wider";

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${sizeClasses} ${current.text} whitespace-nowrap transition-colors`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`} />}
      {children}
    </span>
  );
}
