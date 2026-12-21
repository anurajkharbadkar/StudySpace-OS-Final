import React from "react";
import { LucideIcon, TrendingUp, TrendingDown, Minus, ChevronRight } from "lucide-react";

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

/**
 * Shared KPI tile aligned with Design Directive Section 7.1:
 * `sunken` surface, `14px` tile radius, `14px` padding, overline label,
 * Display 800 figure with tabular numerals, and >=13px meta text.
 */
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
      iconBg: "bg-surface text-ink",
      valueColor: "text-ink",
    },
    warning: {
      iconBg: "bg-warn-bg text-warn",
      valueColor: "text-warn",
    },
    danger: {
      iconBg: "bg-bad-bg text-bad",
      valueColor: "text-bad",
    },
    success: {
      iconBg: "bg-ok-bg text-ok",
      valueColor: "text-ink",
    },
  };

  const style = variantStyles[variant];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className={`min-w-0 bg-sunken rounded-tile p-3.5 border border-line transition-colors duration-[120ms] ${
        onClick
          ? "cursor-pointer hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
          : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-overline uppercase tracking-[0.07em] font-bold text-ink-2 truncate">
          {label}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <div
            className={`w-7 h-7 rounded-control flex items-center justify-center ${style.iconBg} shrink-0`}
          >
            <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          {onClick && (
            <ChevronRight
              aria-hidden="true"
              className="w-4 h-4 text-ink-2 shrink-0"
              strokeWidth={1.75}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-1 min-w-0">
        <span
          className={`font-display text-figure-lg font-extrabold tracking-tight tabular-nums ${style.valueColor}`}
        >
          {value}
        </span>
        {subValue && (
          <span className="text-caption text-ink-2 break-words">{subValue}</span>
        )}
      </div>

      {trend && (
        <div className="flex items-center gap-1.5 text-caption font-medium">
          <span
            className={`px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
              trend.positive
                ? "bg-ok-bg text-ok"
                : trend.neutral
                ? "bg-surface text-ink-2"
                : "bg-bad-bg text-bad"
            }`}
          >
            {trend.positive ? (
              <TrendingUp className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : trend.neutral ? (
              <Minus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{trend.text}</span>
          </span>
        </div>
      )}
    </div>
  );
}
