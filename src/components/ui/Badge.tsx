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

export function Badge({ variant, children, size = "sm", dot = true }: BadgeProps) {
  const styles: Record<BadgeVariant, { bg: string; text: string; dotColor: string }> = {
    active: {
      bg: "bg-[#ECFDF5] border border-[#A7F3D0]",
      text: "text-[#059669]",
      dotColor: "bg-[#10B981]",
    },
    available: {
      bg: "bg-[#F0FDF4] border border-[#BBF7D0]",
      text: "text-[#16A34A]",
      dotColor: "bg-[#22C55E]",
    },
    expiring: {
      bg: "bg-[#FFFBEB] border border-[#FDE68A]",
      text: "text-[#D97706]",
      dotColor: "bg-[#F59E0B]",
    },
    overdue: {
      bg: "bg-[#FEF2F2] border border-[#FECACA]",
      text: "text-[#DC2626]",
      dotColor: "bg-[#EF4444]",
    },
    occupied: {
      bg: "bg-[#EFF6FF] border border-[#BFDBFE]",
      text: "text-[#2563EB]",
      dotColor: "bg-[#3B82F6]",
    },
    blocked: {
      bg: "bg-[#F1F5F9] border border-[#CBD5E1]",
      text: "text-[#64748B]",
      dotColor: "bg-[#94A3B8]",
    },
    neutral: {
      bg: "bg-[#F8FAFC] border border-[#E2E8F0]",
      text: "text-[#475569]",
      dotColor: "bg-[#94A3B8]",
    },
    cash: {
      bg: "bg-[#ECFDF5] border border-[#A7F3D0]",
      text: "text-[#047857]",
      dotColor: "bg-[#10B981]",
    },
    upi: {
      bg: "bg-[#E6F7F5] border border-[#99E2D8]",
      text: "text-[#00877A]",
      dotColor: "bg-[#00A896]",
    },
    bank: {
      bg: "bg-[#F5F3FF] border border-[#DDD6FE]",
      text: "text-[#7C3AED]",
      dotColor: "bg-[#8B5CF6]",
    },
    on_time: {
      bg: "bg-[#ECFDF5] border border-[#A7F3D0]",
      text: "text-[#059669]",
      dotColor: "bg-[#10B981]",
    },
    grace_period: {
      bg: "bg-[#FFFBEB] border border-[#FDE68A]",
      text: "text-[#D97706]",
      dotColor: "bg-[#F59E0B]",
    },
    overstay: {
      bg: "bg-[#FFFBEB] border border-[#FDE68A]",
      text: "text-[#D97706]",
      dotColor: "bg-[#F59E0B]",
    },
    critical_overstay: {
      bg: "bg-[#FEF2F2] border border-[#FECACA]",
      text: "text-[#DC2626]",
      dotColor: "bg-[#EF4444]",
    },
  };

  const current = styles[variant];
  const sizeClasses = size === "sm" ? "px-2 py-0.5 text-xs font-semibold" : "px-2.5 py-1 text-sm font-semibold";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full ${sizeClasses} ${current.bg} ${current.text} transition-colors tracking-tight`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${current.dotColor} shrink-0`} />}
      {children}
    </span>
  );
}
