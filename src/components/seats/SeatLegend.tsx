"use client";

import React from "react";

export function SeatLegend({
  showSelected = true,
  showExpiring = true,
  showBlocked = true,
  showFlexible = true,
  showSharedShifts = false,
}: {
  showSelected?: boolean;
  showExpiring?: boolean;
  showBlocked?: boolean;
  showFlexible?: boolean;
  showSharedShifts?: boolean;
}) {
  return (
    <>
      <span className="inline-flex items-center gap-1.5 shrink-0">
        <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-ok bg-surface inline-block" />
        Vacant
      </span>
      {showSelected && (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-ok-dot bg-ok-dot inline-block" />
          Selected
        </span>
      )}
      <span className="inline-flex items-center gap-1.5 shrink-0">
        <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-seat-occ-border bg-seat-occ inline-block" />
        Occupied
      </span>
      {showExpiring && (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-lamp bg-lamp/25 inline-block" />
          Expiring
        </span>
      )}
      {showBlocked && (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-line-strong bg-sunken inline-block" />
          Blocked
        </span>
      )}
      {showFlexible && (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-dashed border-ok bg-surface inline-block" />
          FLEXIBLE
        </span>
      )}
      {showSharedShifts && (
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <span className="relative w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-seat-occ-border bg-seat-occ inline-block">
            <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-2 h-0.5 rounded-pill bg-accent" />
          </span>
          Shared shifts
        </span>
      )}
    </>
  );
}
