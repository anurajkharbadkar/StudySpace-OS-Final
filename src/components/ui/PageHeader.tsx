import React from "react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  inlineOnMobile?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
  inlineOnMobile = false,
}: PageHeaderProps) {
  return (
    <div
      className={
        inlineOnMobile
          ? "flex items-center justify-between gap-2"
          : "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      }
    >
      <div className="flex items-center gap-2 min-w-0">
        {Icon && (
          <div className="w-8 h-8 rounded-xl bg-[#E6F7F5] text-[#00A896] border border-[#99E2D8]/60 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0D2137] truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block text-xs sm:text-sm text-[#64748B] mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div
          className={
            inlineOnMobile
              ? "flex flex-wrap items-center gap-2 shrink-0"
              : "w-full sm:w-auto flex flex-wrap items-center gap-2 self-start sm:self-auto"
          }
        >
          {actions}
        </div>
      )}
    </div>
  );
}
