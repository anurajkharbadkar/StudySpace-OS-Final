"use client";

import React, { useEffect, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { buttonClasses } from "./Button";

export interface PageHeaderOverflowItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  danger?: boolean;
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
        <h1 className="text-xl leading-7 font-semibold tracking-tight text-fg truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-caption text-fg-3 mt-0.5">{subtitle}</p>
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
                className={buttonClasses({
                  variant: "secondary",
                  size: "md",
                  className: "w-10 lg:w-9 px-0",
                })}
              >
                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="More actions"
                  className="absolute right-0 mt-1.5 w-52 rounded-control border border-line bg-surface elevation-1 p-2 z-40 space-y-0.5"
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
                        className={`w-full min-h-11 lg:min-h-10 px-3 rounded-tag text-left text-sm font-medium flex items-center gap-2.5 transition-colors duration-[120ms] cursor-pointer ${
                          item.danger
                            ? "text-bad hover:bg-bad-tint border-t border-line mt-1 pt-2"
                            : "text-fg hover:bg-sunken"
                        }`}
                      >
                        {Icon && (
                          <Icon
                            className="w-4 h-4 text-fg-2 shrink-0"
                            strokeWidth={1.75}
                          />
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
