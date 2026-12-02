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

  const filterTabs: { id: SeatStatusFilterType; label: string; count: number; colorClass: string; dotClass: string }[] = [
    { id: "ALL", label: "All Seats", count: allCount, colorClass: "text-[#0D2137]", dotClass: "bg-slate-400" },
    { id: "AVAILABLE", label: "Available", count: availableCount, colorClass: "text-emerald-700", dotClass: "bg-[#10B981]" },
    { id: "OCCUPIED", label: "Occupied", count: occupiedCount, colorClass: "text-blue-700", dotClass: "bg-[#3B82F6]" },
    { id: "EXPIRING", label: "Expiring Soon", count: expiringCount, colorClass: "text-amber-700", dotClass: "bg-[#F59E0B]" },
    { id: "MAINTENANCE", label: "Maintenance", count: maintenanceCount, colorClass: "text-slate-600", dotClass: "bg-[#94A3B8]" },
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:px-6 shadow-2xs space-y-4">
      {/* Floor and Shift Selector Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 border-b border-[#F1F5F9]">
        {/* Shift selector pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {shifts.map((shift) => {
            const isSelected = selectedShiftId === shift.id;
            return (
              <button
                key={shift.id}
                type="button"
                onClick={() => onSelectShift(shift.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? "bg-[#00A896] text-white shadow-sm shadow-[#00A896]/20"
                    : "text-slate-600 hover:text-[#0D2137] hover:bg-slate-100"
                }`}
              >
                <span>{shift.name}</span>
                <span className="ml-1.5 opacity-75 font-normal">
                  ({shift.startTime} – {shift.endTime})
                </span>
              </button>
            );
          })}
        </div>

        {/* Floor switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-50 border border-[#E2E8F0] rounded-xl self-start sm:self-auto shadow-2xs">
          <button
            type="button"
            onClick={() => onSelectFloor(1)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              selectedFloor === 1
                ? "bg-[#0D2137] text-white shadow-xs"
                : "text-[#64748B] hover:text-[#0D2137]"
            }`}
          >
            Floor 1 (Seats 01–40)
          </button>
          <button
            type="button"
            onClick={() => onSelectFloor(2)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              selectedFloor === 2
                ? "bg-[#0D2137] text-white shadow-xs"
                : "text-[#64748B] hover:text-[#0D2137]"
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
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                  isActive
                    ? "bg-[#0D2137] text-white border-[#0D2137] shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${tab.dotClass}`} />
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold ${
                    isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-[#64748B] hidden md:block">
          Active Shift: <span className="font-bold text-[#0D2137]">{currentShift.name}</span>
        </div>
      </div>
    </div>
  );
}
