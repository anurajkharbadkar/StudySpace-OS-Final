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
  const styles: Record<BadgeVariant, { pill: string; dotColor: string }> = {
    active: {
      pill: "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] dark:bg-emerald-950/60 dark:border-emerald-800/60 dark:text-emerald-300",
      dotColor: "bg-[#10B981]",
    },
    available: {
      pill: "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] dark:bg-emerald-950/60 dark:border-emerald-800/60 dark:text-emerald-300",
      dotColor: "bg-[#22C55E]",
    },
    expiring: {
      pill: "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] dark:bg-amber-950/60 dark:border-amber-800/60 dark:text-amber-300",
      dotColor: "bg-[#F59E0B]",
    },
    overdue: {
      pill: "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-rose-950/60 dark:border-rose-800/60 dark:text-rose-300",
      dotColor: "bg-[#EF4444]",
    },
    occupied: {
      pill: "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8] dark:bg-blue-950/60 dark:border-blue-800/60 dark:text-blue-300",
      dotColor: "bg-[#3B82F6]",
    },
    blocked: {
      pill: "bg-[#F1F5F9] border-[#CBD5E1] text-[#475569] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300",
      dotColor: "bg-[#94A3B8]",
    },
    neutral: {
      pill: "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300",
      dotColor: "bg-[#94A3B8]",
    },
    cash: {
      pill: "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] dark:bg-emerald-950/60 dark:border-emerald-800/60 dark:text-emerald-300",
      dotColor: "bg-[#10B981]",
    },
    upi: {
      pill: "bg-[#E6F7F5] border-[#99E2D8] text-[#00796B] dark:bg-teal-950/60 dark:border-teal-800/60 dark:text-teal-300",
      dotColor: "bg-[#00A896]",
    },
    bank: {
      pill: "bg-[#F5F3FF] border-[#DDD6FE] text-[#6D28D9] dark:bg-violet-950/60 dark:border-violet-800/60 dark:text-violet-300",
      dotColor: "bg-[#8B5CF6]",
    },
    on_time: {
      pill: "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] dark:bg-emerald-950/60 dark:border-emerald-800/60 dark:text-emerald-300",
      dotColor: "bg-[#10B981]",
    },
    grace_period: {
      pill: "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] dark:bg-amber-950/60 dark:border-amber-800/60 dark:text-amber-300",
      dotColor: "bg-[#F59E0B]",
    },
    overstay: {
      pill: "bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] dark:bg-amber-950/60 dark:border-amber-800/60 dark:text-amber-300",
      dotColor: "bg-[#F59E0B]",
    },
    critical_overstay: {
      pill: "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] dark:bg-rose-950/60 dark:border-rose-800/60 dark:text-rose-300",
      dotColor: "bg-[#EF4444]",
    },
  };

  const current = styles[variant];
  const sizeClasses =
    size === "sm"
      ? "px-2.5 py-0.5 text-[11px] font-semibold tracking-wide"
      : "px-3 py-1 text-xs font-semibold tracking-wide";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${sizeClasses} ${current.pill} whitespace-nowrap transition-colors`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`} />}
      {children}
    </span>
  );
}
