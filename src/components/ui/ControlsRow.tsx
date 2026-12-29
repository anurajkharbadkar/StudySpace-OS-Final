"use client";

import React, { useState } from "react";
import { SearchBar, type SearchBarVariant } from "./SearchBar";
import { FilterChips, type FilterChipOption } from "./FilterChips";
import { ResultLine } from "./ResultLine";
import type { SortOption } from "./SortControl";
import { StickyScrollRail } from "./StickyScrollRail";

export interface ControlsRowProps<
  F extends string | number = string,
  K extends string = string
> {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchVariant?: SearchBarVariant;
  searchAutoFocus?: boolean;
  searchEndAdornment?: React.ReactNode;
  searchEndAdornmentMobileOnly?: boolean;
  chips: Array<FilterChipOption<F>>;
  filterValue: F;
  guidedFilterValue?: F;
  onFilterChange: (value: F) => void;
  filterAriaLabel?: string;
  extraControl?: React.ReactNode;
  resultCount: number;
  resultNoun: string;
  sortOptions: SortOption<K>[];
  sortValue: K;
  defaultSortValue?: K;
  onSortChange: (key: K) => void;
  onSortReset?: () => void;
  /** Pin the quick filter chips & inline search bar below TopNavbar on mobile/tablet scroll. */
  stickyOnScroll?: boolean;
  dataGuide?: string;
  className?: string;
}

/**
 * Shared borderless controls layer used by list modules:
 * - Default search: Phone (< lg) Search -> FilterChips -> ResultLine; Desktop (lg+) single row
 * - Minimal search: trigger button docked inline on the right of FilterChips; tapping smoothly
 *   slides down the SearchBar directly above the pinned FilterChips bar below TopNavbar.
 */
export function ControlsRow<
  F extends string | number = string,
  K extends string = string
>({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchVariant = "minimal",
  searchAutoFocus = false,
  searchEndAdornment,
  searchEndAdornmentMobileOnly = false,
  chips,
  filterValue,
  guidedFilterValue,
  onFilterChange,
  filterAriaLabel,
  extraControl,
  resultCount,
  resultNoun,
  sortOptions,
  sortValue,
  defaultSortValue,
  onSortChange,
  onSortReset,
  stickyOnScroll = true,
  dataGuide,
  className = "",
}: ControlsRowProps<F, K>) {
  const [minimalExpanded, setMinimalExpanded] = useState(false);
  const isMinimal = searchVariant === "minimal";
  const isMinimalOpen = isMinimal && (minimalExpanded || searchQuery.length > 0);

  return (
    <div className={`contents lg:flex lg:flex-row lg:items-center lg:gap-3 ${className}`}>
      <StickyScrollRail
        enabled={stickyOnScroll}
        dataGuide={dataGuide}
        className="lg:flex-1 lg:min-w-0"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3 w-full">
          {(!isMinimal || isMinimalOpen) && (
            <div
              className={
                isMinimal
                  ? "animate-search-reveal overflow-clip px-1 -mx-1 py-1 -my-1 lg:overflow-visible lg:p-0 lg:m-0"
                  : ""
              }
            >
              <SearchBar
                variant={searchVariant}
                value={searchQuery}
                onChange={onSearchChange}
                placeholder={searchPlaceholder}
                autoFocus={searchAutoFocus || (isMinimal && minimalExpanded)}
                expanded={isMinimal ? isMinimalOpen : undefined}
                onExpandedChange={isMinimal ? setMinimalExpanded : undefined}
                endAdornment={searchEndAdornment}
                endAdornmentMobileOnly={searchEndAdornmentMobileOnly}
                expandedClassName=""
                className="w-full lg:w-64 shrink-0"
              />
            </div>
          )}

          {isMinimal && !isMinimalOpen ? (
            <div className="flex items-center gap-2 w-full lg:w-auto lg:flex-1 min-w-0">
              <FilterChips
                ariaLabel={filterAriaLabel}
                value={filterValue}
                guidedValue={guidedFilterValue}
                onChange={onFilterChange}
                options={chips}
                className="flex-1 min-w-0"
              />
              {searchEndAdornment && (
                <div
                  className={`shrink-0 ${
                    searchEndAdornmentMobileOnly ? "lg:hidden" : ""
                  }`}
                >
                  {searchEndAdornment}
                </div>
              )}
              <SearchBar
                variant="minimal"
                value={searchQuery}
                onChange={onSearchChange}
                placeholder={searchPlaceholder}
                expanded={false}
                onExpandedChange={setMinimalExpanded}
              />
            </div>
          ) : (
            <FilterChips
              ariaLabel={filterAriaLabel}
              value={filterValue}
              guidedValue={guidedFilterValue}
              onChange={onFilterChange}
              options={chips}
              className="w-full lg:w-auto lg:flex-1 min-w-0"
            />
          )}
        </div>
      </StickyScrollRail>

      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 min-w-0 w-full lg:w-auto lg:ml-auto lg:shrink-0">
        {extraControl && (
          <div className="shrink-0 max-w-full">{extraControl}</div>
        )}
        <ResultLine
          count={resultCount}
          noun={resultNoun}
          sortOptions={sortOptions}
          sortValue={sortValue}
          defaultSortValue={defaultSortValue}
          onSortChange={onSortChange}
          onSortReset={onSortReset}
          className="min-w-0 max-w-full ml-auto"
        />
      </div>
    </div>
  );
}
