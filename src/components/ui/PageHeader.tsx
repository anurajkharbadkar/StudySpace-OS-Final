"use client";

import React, { useEffect, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

export interface PageHeaderOverflowItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  onClick: () => void;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  overflowItems?: PageHeaderOverflowItem[];
  inlineOnMobile?: boolean;
  hideOnMobile?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  actions,
  overflowItems = [],
  inlineOnMobile = false,
  hideOnMobile = false,
}: PageHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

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
        <h1 className="text-xl font-bold tracking-tight text-[#0D2137] dark:text-slate-100 truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">{subtitle}</p>
        )}
      </div>

      {(actions || overflowItems.length > 0) && (
        <div
          className={
            inlineOnMobile
              ? "flex flex-wrap items-center gap-2 shrink-0"
              : "w-full lg:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2"
          }
        >
          {actions}
          {overflowItems.length > 0 && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-800 hover:text-[#0D2137] dark:hover:text-white transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="More actions"
                  className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-1 z-50 space-y-0.5"
                >
                  {overflowItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          item.onClick();
                        }}
                        className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold text-[#0D2137] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        {Icon && (
                          <Icon className="w-3.5 h-3.5 text-[#00A896] shrink-0" />
                        )}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
