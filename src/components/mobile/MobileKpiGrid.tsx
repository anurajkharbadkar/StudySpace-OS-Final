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
    default: "border-[#E2E8F0] text-[#0D2137]",
    success: "border-[#A7F3D0] text-[#059669]",
    warning: "border-[#FDE68A] text-[#D97706]",
    danger: "border-[#FECACA] text-[#DC2626]",
  };

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:hidden">
      {items.map((item) => {
        const cls = toneStyles[item.tone ?? "default"];
        return (
          <div
            key={item.label}
            onClick={item.onClick}
            className={`bg-white rounded-xl px-3 py-2.5 border ${cls} min-w-0 ${
              item.onClick ? "cursor-pointer active:scale-[0.99] transition-transform" : ""
            }`}
          >
            <div className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider truncate">
              {item.label}
            </div>
            <div className="text-lg font-bold tracking-tight num-tabular mt-0.5 truncate">
              {item.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
