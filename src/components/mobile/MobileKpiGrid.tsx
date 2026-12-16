"use client";

import React from "react";

export interface MobileKpiItem {
  label: string;
  value: string | number;
  tone?: "default" | "success" | "warning" | "danger";
  onClick?: () => void;
}

export function MobileKpiGrid({ items }: { items: MobileKpiItem[] }) {
  const toneStyles: Record<NonNullable<MobileKpiItem["tone"]>, string> = {
    default: "border-line text-fg",
    success: "border-line text-ok",
    warning: "border-line text-warn",
    danger: "border-line text-bad",
  };

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:hidden">
      {items.map((item) => {
        const cls = toneStyles[item.tone ?? "default"];
        return (
          <div
            key={item.label}
            onClick={item.onClick}
            className={`bg-surface rounded-control px-3 py-2.5 border ${cls} min-w-0 ${
              item.onClick ? "cursor-pointer active:scale-[0.99] transition-transform" : ""
            }`}
          >
            <div className="text-overline font-semibold text-fg-3 uppercase tracking-wider truncate">
              {item.label}
            </div>
            <div className="text-lg font-semibold tracking-tight tabular-nums mt-0.5 truncate">
              {item.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
