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
  subtitle,
  actions,
  inlineOnMobile = false,
}: PageHeaderProps) {
  if (!actions && !subtitle) return null;

  return (
    <div
      className={
        inlineOnMobile
          ? "flex items-center justify-between gap-2"
          : "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
      }
    >
      {subtitle ? (
        <p className="hidden sm:block text-xs text-[#64748B]">{subtitle}</p>
      ) : (
        <div className="hidden sm:block" />
      )}

      {actions && (
        <div
          className={
            inlineOnMobile
              ? "flex flex-wrap items-center gap-2 shrink-0"
              : "w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2"
          }
        >
          {actions}
        </div>
      )}
    </div>
  );
}
