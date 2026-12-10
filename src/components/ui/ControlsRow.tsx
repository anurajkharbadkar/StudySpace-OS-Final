"use client";

import React from "react";
import { SearchInput } from "./SearchInput";
import { FilterChips, type FilterChipOption } from "./FilterChips";
import { ResultLine } from "./ResultLine";
import type { SortOption } from "./SortControl";

export interface ControlsRowProps<
  F extends string | number = string,
  K extends string = string
> {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAutoFocus?: boolean;
  searchEndAdornment?: React.ReactNode;
  searchEndAdornmentMobileOnly?: boolean;
  chips: Array<FilterChipOption<F>>;
  filterValue: F;
  onFilterChange: (value: F) => void;
  filterAriaLabel?: string;
  resultCount: number;
  resultNoun: string;
  sortOptions: SortOption<K>[];
  sortValue: K;
  defaultSortValue?: K;
  onSortChange: (key: K) => void;
  onSortReset?: () => void;
  className?: string;
}

/**
 * Shared borderless controls layer used by all 5 list modules:
 * - Phone (< lg): 44px Search -> 36px horizontally scrolling FilterChips -> 28px ResultLine
 * - Desktop (lg+): Search (left) -> FilterChips (middle) -> ResultLine (right) on one single row
 */
export function ControlsRow<
  F extends string | number = string,
  K extends string = string
>({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchAutoFocus = false,
  searchEndAdornment,
  searchEndAdornmentMobileOnly = false,
  chips,
  filterValue,
  onFilterChange,
  filterAriaLabel,
  resultCount,
  resultNoun,
  sortOptions,
  sortValue,
  defaultSortValue,
  onSortChange,
  onSortReset,
  className = "",
}: ControlsRowProps<F, K>) {
  return (
    <div
      className={`flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 ${className}`}
    >
      <SearchInput
        value={searchQuery}
        onChange={onSearchChange}
        placeholder={searchPlaceholder}
        autoFocus={searchAutoFocus}
        endAdornment={searchEndAdornment}
        endAdornmentMobileOnly={searchEndAdornmentMobileOnly}
        className="w-full lg:w-64 shrink-0"
      />

      <FilterChips
        ariaLabel={filterAriaLabel}
        value={filterValue}
        onChange={onFilterChange}
        options={chips}
        className="w-full lg:w-auto lg:flex-1 min-w-0"
      />

      <ResultLine
        count={resultCount}
        noun={resultNoun}
        sortOptions={sortOptions}
        sortValue={sortValue}
        defaultSortValue={defaultSortValue}
        onSortChange={onSortChange}
        onSortReset={onSortReset}
        className="shrink-0 lg:ml-auto"
      />
    </div>
  );
}
