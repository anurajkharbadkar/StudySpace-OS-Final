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
      border: "border-line",
      iconBg: "bg-sunken text-fg",
      valueColor: "text-fg",
    },
    warning: {
      border: "border-line",
      iconBg: "bg-warn-tint text-warn",
      valueColor: "text-warn",
    },
    danger: {
      border: "border-line",
      iconBg: "bg-bad-tint text-bad",
      valueColor: "text-bad",
    },
    success: {
      border: "border-line",
      iconBg: "bg-ok-tint text-ok",
      valueColor: "text-fg",
    },
  };

  const style = variantStyles[variant];

  return (
    <div
      onClick={onClick}
      className={`min-w-0 bg-surface rounded-container p-4 sm:p-5 border ${style.border} transition-colors duration-[120ms] ${
        onClick ? "cursor-pointer hover:bg-sunken/50" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-caption text-fg-3 truncate">{label}</span>
        <div
          className={`w-8 h-8 rounded-control flex items-center justify-center ${style.iconBg} shrink-0`}
        >
          <Icon className="w-4 h-4" strokeWidth={1.75} />
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1.5 min-w-0">
        <span
          className={`text-figure-lg lg:text-figure-xl font-semibold tracking-tight tabular-nums ${style.valueColor}`}
        >
          {value}
        </span>
        {subValue && (
          <span className="text-caption text-fg-3 break-words">{subValue}</span>
        )}
      </div>

      {trend && (
        <div className="flex items-center gap-1.5 text-caption font-medium">
          <span
            className={`px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
              trend.positive
                ? "bg-ok-tint text-ok"
                : trend.neutral
                ? "bg-sunken text-fg-3"
                : "bg-bad-tint text-bad"
            }`}
          >
            {trend.positive ? (
              <TrendingUp className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            ) : trend.neutral ? (
              <Minus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            )}
            <span>{trend.text}</span>
          </span>
        </div>
      )}
    </div>
  );
}
