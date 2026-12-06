import React from "react";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  inlineOnMobile?: boolean;
  hideOnMobile?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  actions,
  inlineOnMobile = false,
  hideOnMobile = false,
}: PageHeaderProps) {
  return (
    <div
      className={
        hideOnMobile
          ? "hidden lg:flex lg:items-center lg:justify-between gap-2.5"
          : inlineOnMobile
          ? "flex items-center justify-end lg:justify-between gap-2"
          : "flex flex-col sm:flex-row sm:items-center sm:justify-end lg:justify-between gap-2.5"
      }
    >
      {/* Title shown on Desktop (lg+); on Mobile (< lg) TopNavbar carries the module title */}
      <div className="hidden lg:block min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-[#0D2137] truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>
        )}
      </div>

      {actions && (
        <div
          className={
            inlineOnMobile
              ? "flex flex-wrap items-center gap-2 shrink-0"
              : "w-full lg:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2"
          }
        >
          {actions}
        </div>
      )}
    </div>
  );
}
