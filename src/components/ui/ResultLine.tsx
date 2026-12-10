"use client";

import React from "react";
import { SortControl, type SortOption } from "./SortControl";

export interface ResultLineProps<K extends string = string> {
  count: number;
  /** Singular/plural noun e.g. "receipts" or "students" (rendered as "7 receipts"). */
  noun: string;
  sortOptions: SortOption<K>[];
  sortValue: K;
  defaultSortValue?: K;
  onSortChange: (key: K) => void;
  onSortReset?: () => void;
  className?: string;
}

/**
 * Standardized 28px ResultLine: "<count> <noun> · <SortLabel> ▾".
 * Uses a CSS dot separator so textContent remains free of forbidden glyph characters.
 */
export function ResultLine<K extends string = string>({
  count,
  noun,
  sortOptions,
  sortValue,
  defaultSortValue,
  onSortChange,
  onSortReset,
  className = "",
}: ResultLineProps<K>) {
  return (
    <div
      className={`min-h-[28px] flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 tabular-nums whitespace-nowrap ${className}`}
    >
      <span>
        <span className="font-semibold text-[#0D2137] dark:text-slate-200">
          {count}
        </span>{" "}
        {noun}
      </span>
      <span
        aria-hidden="true"
        className="inline-block w-1 h-1 rounded-full bg-[#CBD5E1] dark:bg-slate-600 shrink-0"
      />
      <SortControl
        value={sortValue}
        defaultValue={defaultSortValue}
        onChange={onSortChange}
        onReset={onSortReset}
        options={sortOptions}
        showPrefix={false}
      />
    </div>
  );
}
