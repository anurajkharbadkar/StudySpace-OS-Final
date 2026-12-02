import React from "react";
import { LucideIcon, TrendingUp, TrendingDown, Minus } from "lucide-react";

interface MetricCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  trend?: {
    text: string;
    positive?: boolean;
    neutral?: boolean;
  };
  icon: LucideIcon;
  variant?: "default" | "warning" | "danger" | "success";
  onClick?: () => void;
}

export function MetricCard({
  label,
  value,
  subValue,
  trend,
  icon: Icon,
  variant = "default",
  onClick,
}: MetricCardProps) {
  const variantStyles = {
    default: {
      border: "border-[#E2E8F0]",
      iconBg: "bg-[#F1F5F9] text-[#0D2137]",
      valueColor: "text-[#0D2137]",
    },
    warning: {
      border: "border-[#FDE68A]",
      iconBg: "bg-[#FFFBEB] text-[#D97706]",
      valueColor: "text-[#D97706]",
    },
    danger: {
      border: "border-[#FECACA]",
      iconBg: "bg-[#FEF2F2] text-[#DC2626]",
      valueColor: "text-[#DC2626]",
    },
    success: {
      border: "border-[#A7F3D0]",
      iconBg: "bg-[#E6F7F5] text-[#00A896]",
      valueColor: "text-[#0D2137]",
    },
  };

  const style = variantStyles[variant];

  return (
    <div
      onClick={onClick}
      className={`min-w-0 bg-white rounded-xl p-4 sm:p-5 border ${style.border} shadow-[0_1px_3px_rgba(0,0,0,0.04)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.06)] transition-all ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-[#64748B] uppercase tracking-wider truncate">{label}</span>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${style.iconBg} shrink-0`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1.5 min-w-0">
        <span className={`text-xl sm:text-2xl xl:text-3xl font-bold tracking-tight num-tabular ${style.valueColor}`}>
          {value}
        </span>
        {subValue && <span className="text-xs font-medium text-[#64748B] break-words">{subValue}</span>}
      </div>

      {trend && (
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span
            className={`px-1.5 py-0.5 rounded flex items-center gap-1 ${
              trend.positive
                ? "bg-[#ECFDF5] text-[#059669]"
                : trend.neutral
                ? "bg-[#F1F5F9] text-[#64748B]"
                : "bg-[#FEF2F2] text-[#DC2626]"
            }`}
          >
            {trend.positive ? (
              <TrendingUp className="w-3 h-3 text-emerald-600 inline mr-0.5" />
            ) : trend.neutral ? (
              <Minus className="w-3 h-3 text-slate-400 inline mr-0.5" />
            ) : (
              <TrendingDown className="w-3 h-3 text-rose-600 inline mr-0.5" />
            )} {trend.text}
          </span>
        </div>
      )}
    </div>
  );
}
