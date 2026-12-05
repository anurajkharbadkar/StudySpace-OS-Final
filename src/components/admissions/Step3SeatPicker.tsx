"use client";

import React from "react";
import { Grid3X3, Check, Zap, Lamp, Archive, Armchair, AlertTriangle } from "lucide-react";
import { Seat, Shift } from "@/types";
import { getSeatZoneAndAmenities } from "@/components/seats/SeatCard";

interface Step3SeatPickerProps {
  seats: Seat[];
  shift: Shift;
  floor: number;
  onSelectFloor: (floor: number) => void;
  selectedSeatId: string;
  onSelectSeat: (seatId: string) => void;
  error?: string;
}

export function Step3SeatPicker({
  seats,
  shift,
  floor,
  onSelectFloor,
  selectedSeatId,
  onSelectSeat,
  error,
}: Step3SeatPickerProps) {
  const floorSeats = seats.filter((s) => s.floor === floor);
  const selectedSeat = seats.find((s) => s.id === selectedSeatId);

  const availableCount = floorSeats.filter((s) => s.status === "AVAILABLE").length;
  const occupiedCount = floorSeats.filter((s) => s.status === "OCCUPIED" || s.status === "EXPIRING").length;
  const maintenanceCount = floorSeats.filter((s) => s.status === "BLOCKED").length;

  const selectedAmenities = selectedSeat
    ? getSeatZoneAndAmenities(selectedSeat.seatCode, selectedSeat.floor)
    : null;

  return (
    <div className="space-y-5 animate-in fade-in" data-testid="admissions-step-3">
      {/* Header & Floor Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-bold text-[#0D2137] flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-[#00A896]" />
            Select Dedicated Desk ({shift.name})
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Step 3: Choose an open, conflict-free station. Occupied and maintenance desks are locked.
          </p>
        </div>

        {/* Floor Switcher */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            data-testid="seat-picker-floor-1"
            onClick={() => onSelectFloor(1)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              floor === 1 ? "bg-white text-[#0D2137] shadow-xs" : "text-[#64748B] hover:text-[#0D2137]"
            }`}
          >
            Floor 1
          </button>
          <button
            type="button"
            data-testid="seat-picker-floor-2"
            onClick={() => onSelectFloor(2)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              floor === 2 ? "bg-white text-[#0D2137] shadow-xs" : "text-[#64748B] hover:text-[#0D2137]"
            }`}
          >
            Floor 2
          </button>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 font-medium text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
            Vacant ({availableCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
            Occupied ({occupiedCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
            Maintenance ({maintenanceCount})
          </span>
        </div>

        <span className="text-[11px] text-[#64748B]">
          Showing Floor {floor} (40 stations)
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Interactive Desk Grid */}
      <div className="p-4 rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
          {floorSeats.map((seat) => {
            const isAvailable = seat.status === "AVAILABLE";
            const isFlexible = seat.type === "FLEXIBLE";
            const isBlocked = seat.status === "BLOCKED";
            const isSelectable = !isBlocked && (isAvailable || isFlexible);
            const isSelected = selectedSeatId === seat.id;
            const isOccupied = seat.status === "OCCUPIED" || seat.status === "EXPIRING";

            return (
              <button
                key={seat.id}
                type="button"
                data-testid={`picker-seat-${seat.seatCode}`}
                disabled={!isSelectable}
                onClick={() => isSelectable && onSelectSeat(seat.id)}
                title={
                  isBlocked
                    ? `Seat ${seat.seatCode} | Blocked for maintenance`
                    : isFlexible
                    ? `Seat ${seat.seatCode} | FLEXIBLE pool`
                    : isOccupied
                    ? `Seat ${seat.seatCode} | Occupied by ${seat.currentStudentName || "Student"}`
                    : `Seat ${seat.seatCode} | Available`
                }
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center justify-between min-h-[64px] ${
                  isSelected
                    ? "bg-[#00A896] border-[#00A896] text-white ring-2 ring-[#00A896]/30 font-bold shadow-xs cursor-pointer"
                    : isSelectable
                    ? "bg-white border-emerald-300 hover:border-[#00A896] hover:bg-emerald-50/30 text-slate-800 cursor-pointer shadow-2xs"
                    : "bg-slate-100 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed"
                }`}
              >
                <span className="text-xs font-mono font-bold block">
                  {seat.seatCode.replace("S-", "")}
                </span>

                <span
                  className={`text-[9px] font-semibold uppercase block ${
                    isSelected
                      ? "text-white"
                      : isSelectable
                      ? "text-emerald-700"
                      : "text-slate-400"
                  }`}
                >
                  {isSelected ? "SELECTED" : isFlexible ? "FLEX" : isAvailable ? "VACANT" : isBlocked ? "HOLD" : "BUSY"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Desk Preview Details */}
      {selectedSeat && selectedAmenities && (
        <div className="p-4 bg-[#E6F7F5] border border-[#99E2D8] rounded-xl text-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#0D2137] text-sm flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#00A896]" />
              Locked Station: Seat {selectedSeat.seatCode} (Floor {selectedSeat.floor})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#00A896] text-white font-bold text-[10px]">
              {selectedAmenities.zoneName}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#99E2D8]/50 text-slate-700">
            <span className="flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              Power Socket: {selectedAmenities.hasPowerSocket ? "Yes" : "No"}
            </span>
            <span className="flex items-center gap-1">
              <Lamp className="w-3.5 h-3.5 text-blue-600" />
              Desk Lamp: {selectedAmenities.hasDeskLamp ? "Yes" : "No"}
            </span>
            <span className="flex items-center gap-1">
              <Armchair className="w-3.5 h-3.5 text-emerald-600" />
              Ergonomic Chair: Yes
            </span>
            <span className="flex items-center gap-1">
              <Archive className="w-3.5 h-3.5 text-purple-600" />
              Locker: {selectedAmenities.hasLockerAttached ? "Attached" : "Optional"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
