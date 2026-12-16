"use client";

import React from "react";
import { Shift, Seat } from "@/types";

export type SeatStatusFilterType = "ALL" | "AVAILABLE" | "OCCUPIED" | "EXPIRING" | "MAINTENANCE";

interface SeatFilterBarProps {
  shifts: Shift[];
  selectedShiftId: string;
  onSelectShift: (shiftId: string) => void;
  selectedFloor: number;
  onSelectFloor: (floor: number) => void;
  statusFilter: SeatStatusFilterType;
  onSelectStatusFilter: (filter: SeatStatusFilterType) => void;
  floorSeats: Seat[];
}

export function SeatFilterBar({
  shifts,
  selectedShiftId,
  onSelectShift,
  selectedFloor,
  onSelectFloor,
  statusFilter,
  onSelectStatusFilter,
  floorSeats,
}: SeatFilterBarProps) {
  const currentShift = shifts.find((sh) => sh.id === selectedShiftId) || shifts[0];

  // Counts for active floor
  const allCount = floorSeats.length;
  const availableCount = floorSeats.filter((s) => s.status === "AVAILABLE").length;
  const occupiedCount = floorSeats.filter((s) => s.status === "OCCUPIED").length;
  const expiringCount = floorSeats.filter((s) => s.status === "EXPIRING").length;
  const maintenanceCount = floorSeats.filter((s) => s.status === "BLOCKED").length;

  const filterTabs: { id: SeatStatusFilterType; label: string; count: number; dotClass: string }[] = [
    { id: "ALL", label: "All Seats", count: allCount, dotClass: "bg-neutral-dot" },
    { id: "AVAILABLE", label: "Available", count: availableCount, dotClass: "bg-ok-dot" },
    { id: "OCCUPIED", label: "Occupied", count: occupiedCount, dotClass: "bg-info-dot" },
    { id: "EXPIRING", label: "Expiring Soon", count: expiringCount, dotClass: "bg-warn-dot" },
    { id: "MAINTENANCE", label: "Maintenance", count: maintenanceCount, dotClass: "bg-neutral-dot" },
  ];

  return (
    <div className="bg-surface rounded-container border border-line p-4 sm:px-6 space-y-4">
      {/* Floor and Shift Selector Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-line">
        {/* Shift selector pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {shifts.map((shift) => {
            const isSelected = selectedShiftId === shift.id;
            return (
              <button
                key={shift.id}
                type="button"
                onClick={() => onSelectShift(shift.id)}
                className={`min-h-[36px] lg:min-h-[32px] px-3.5 py-1.5 rounded-control text-caption font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? "bg-chip-active text-chip-active-fg"
                    : "text-fg-2 hover:text-fg hover:bg-sunken"
                }`}
              >
                <span>{shift.name}</span>
                <span className="ml-1.5 opacity-80 font-normal tabular-nums">
                  ({shift.startTime} – {shift.endTime})
                </span>
              </button>
            );
          })}
        </div>

        {/* Floor switcher */}
        <div className="inline-flex items-center gap-1 p-1 bg-sunken border border-line rounded-control self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onSelectFloor(1)}
            className={`min-h-[36px] lg:min-h-[32px] px-3 py-1.5 rounded-tag text-caption font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              selectedFloor === 1
                ? "bg-surface text-fg border border-line"
                : "text-fg-3 hover:text-fg"
            }`}
          >
            Floor 1 (Seats 01–40)
          </button>
          <button
            type="button"
            onClick={() => onSelectFloor(2)}
            className={`min-h-[36px] lg:min-h-[32px] px-3 py-1.5 rounded-tag text-caption font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              selectedFloor === 2
                ? "bg-surface text-fg border border-line"
                : "text-fg-3 hover:text-fg"
            }`}
          >
            Floor 2 (Seats 41–80)
          </button>
        </div>
      </div>

      {/* Interactive Status Filters */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Seat Status Filters">
          {filterTabs.map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectStatusFilter(tab.id)}
                className={`min-h-[36px] lg:min-h-[32px] flex items-center gap-2 px-3 py-1 rounded-full text-caption font-semibold transition-colors cursor-pointer border ${
                  isActive
                    ? "bg-chip-active text-chip-active-fg border-transparent"
                    : "bg-sunken text-fg-2 border-line hover:text-fg"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${tab.dotClass}`} />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-tag text-overline font-semibold tabular-nums ${
                    isActive ? "bg-surface/20 text-chip-active-fg" : "bg-surface text-fg-2"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-caption text-fg-3 hidden md:block">
          Active Shift: <span className="font-semibold text-fg">{currentShift.name}</span>
        </div>
      </div>
    </div>
  );
}
