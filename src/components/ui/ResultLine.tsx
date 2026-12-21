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
      className={`min-h-6 flex items-center gap-1.5 sm:gap-2 text-caption text-fg-3 tabular-nums min-w-0 max-w-full ${className}`}
    >
      <span className="whitespace-nowrap shrink-0">
        <span className="font-semibold text-fg">{count}</span> {noun}
      </span>
      <span
        aria-hidden="true"
        className="inline-block w-[3px] h-[3px] rounded-full bg-line-strong shrink-0"
      />
      <SortControl
        value={sortValue}
        defaultValue={defaultSortValue}
        onChange={onSortChange}
        onReset={onSortReset}
        options={sortOptions}
        showPrefix={false}
        className="min-w-0 max-w-full"
      />
    </div>
  );
}
