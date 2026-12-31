"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

const OVERFLOW_MENU_WIDTH = 224;

export function PageHeader({
  title,
  subtitle,
  actions,
  overflowItems = [],
  inlineOnMobile = false,
  hideOnMobile = false,
}: PageHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const updateMenuPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const width = Math.min(OVERFLOW_MENU_WIDTH, window.innerWidth - 16);
    const left = Math.max(
      8,
      Math.min(rect.right - width, window.innerWidth - width - 8)
    );
    const top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 200));
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setMenuOpen(false);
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

  const hasOnlyOverflow = !actions && overflowItems.length > 0;

  return (
    <div
      className={
        hasOnlyOverflow
          ? "flex items-start sm:items-center justify-between gap-2.5"
          : inlineOnMobile
          ? "flex items-center justify-between gap-2"
          : "flex flex-wrap items-center justify-between gap-x-2 sm:gap-x-3 gap-y-2"
      }
    >
      {/* Title shown on all viewports; global TopNavbar stays persistent with workspace & dynamic controls */}
      <div className={hasOnlyOverflow ? "min-w-0 flex-1" : "min-w-0"}>
        <h1 className="font-display text-price sm:text-page-title font-bold tracking-tight text-ink truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-secondary text-ink-3 mt-0.5">{subtitle}</p>
        )}
      </div>

      {(actions || overflowItems.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 max-w-full sm:shrink-0">
          {actions}
          {overflowItems.length > 0 && (
            <div ref={triggerRef} className={hideOnMobile ? "hidden lg:block relative" : "relative"}>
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
              {menuOpen &&
                typeof document !== "undefined" &&
                createPortal(
                  <div
                    ref={menuRef}
                    role="menu"
                    aria-label="More actions"
                    style={{
                      position: "fixed",
                      top: coords.top,
                      left: coords.left,
                      width: OVERFLOW_MENU_WIDTH,
                    }}
                    className="rounded-control border border-line bg-surface shadow-lift p-2 z-[65] space-y-0.5"
                  >
                    {overflowItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          variant={item.danger ? "danger" : "ghost"}
                          size="md"
                          icon={Icon}
                          onClick={() => {
                            setMenuOpen(false);
                            item.onClick();
                          }}
                          className={`!flex w-full !justify-start !text-left !border-0 !text-row !font-medium ${
                            item.danger
                              ? "mt-1 !bg-transparent hover:!bg-bad-bg !text-bad"
                              : "!text-ink hover:!bg-sunken"
                          }`}
                        >
                          <span className="min-w-0 flex-1 text-left truncate">
                            {item.label}
                          </span>
                        </Button>
                      );
                    })}
                  </div>,
                  document.body
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
