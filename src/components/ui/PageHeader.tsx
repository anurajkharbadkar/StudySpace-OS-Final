"use client";

import React, { useEffect, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "./Button";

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
        <h1 className="font-display text-page-title font-bold tracking-tight text-ink truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-secondary text-ink-3 mt-0.5">{subtitle}</p>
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
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
              </Button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="More actions"
                  className="absolute right-0 mt-1.5 w-56 rounded-control border border-line bg-surface shadow-lift p-2 z-40 space-y-0.5"
                >
                  {overflowItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        variant={item.danger ? "danger" : "ghost"}
                        size="sm"
                        icon={Icon}
                        onClick={() => {
                          setMenuOpen(false);
                          item.onClick();
                        }}
                        className={`w-full !justify-start !border-0 ${
                          item.danger
                            ? "mt-1 !bg-transparent hover:!bg-bad-bg !text-bad"
                            : "!text-ink hover:!bg-sunken"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                      </Button>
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
