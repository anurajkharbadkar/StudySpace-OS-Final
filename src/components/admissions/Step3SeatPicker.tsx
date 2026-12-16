"use client";

import React from "react";
import { Grid3X3, Check, Zap, Lamp, Archive, Armchair, AlertTriangle } from "lucide-react";
import { Seat, Shift } from "@/types";
import { Badge } from "@/components/ui/Badge";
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
    <div className="space-y-5" data-testid="admissions-step-3">
      {/* Header & Floor Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-accent" />
            Select Dedicated Desk ({shift.name})
          </h2>
          <p className="text-caption text-fg-3 mt-0.5">
            Step 3: Choose an open, conflict-free station. Occupied and maintenance desks are locked.
          </p>
        </div>

        {/* Floor Switcher */}
        <div className="flex items-center gap-1 p-1 bg-sunken border border-line rounded-control self-start sm:self-auto">
          <button
            type="button"
            data-testid="seat-picker-floor-1"
            onClick={() => onSelectFloor(1)}
            className={`min-h-9 px-3 py-1.5 rounded-tag text-caption font-semibold transition-colors cursor-pointer ${
              floor === 1 ? "bg-surface text-fg border border-line" : "text-fg-3 hover:text-fg"
            }`}
          >
            Floor 1
          </button>
          <button
            type="button"
            data-testid="seat-picker-floor-2"
            onClick={() => onSelectFloor(2)}
            className={`min-h-9 px-3 py-1.5 rounded-tag text-caption font-semibold transition-colors cursor-pointer ${
              floor === 2 ? "bg-surface text-fg border border-line" : "text-fg-3 hover:text-fg"
            }`}
          >
            Floor 2
          </button>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 text-caption bg-sunken p-3 rounded-control border border-line">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 font-medium text-fg-2">
            <span className="w-2.5 h-2.5 rounded-full bg-ok-dot" />
            Vacant ({availableCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-fg-2">
            <span className="w-2.5 h-2.5 rounded-full bg-info-dot" />
            Occupied ({occupiedCount})
          </span>
          <span className="flex items-center gap-1.5 font-medium text-fg-2">
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-dot" />
            Maintenance ({maintenanceCount})
          </span>
        </div>

        <span className="text-overline text-fg-3">
          Showing Floor {floor} (40 stations)
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-control bg-bad-tint border border-line text-bad text-caption font-medium flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Interactive Desk Grid */}
      <div className="p-4 rounded-control border border-line bg-surface">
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
                className={`p-2 rounded-control border text-center transition-colors flex flex-col items-center justify-between min-h-[60px] ${
                  isSelected
                    ? "bg-accent border-accent text-on-accent ring-2 ring-accent/30 font-semibold cursor-pointer"
                    : isSelectable
                    ? "bg-surface border-line-strong hover:border-accent hover:bg-accent-soft text-fg cursor-pointer"
                    : "bg-neutral-tint border-line text-fg-3 opacity-60 cursor-not-allowed"
                }`}
              >
                <span className="text-caption font-mono font-semibold tabular-nums block">
                  {seat.seatCode.replace("S-", "")}
                </span>

                <span
                  className={`text-overline font-semibold uppercase block ${
                    isSelected
                      ? "text-on-accent"
                      : isSelectable
                      ? "text-ok"
                      : "text-fg-3"
                  }`}
                >
                  {isSelected ? "SEL" : isFlexible ? "FLEX" : isAvailable ? "FREE" : isBlocked ? "HOLD" : "BUSY"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Desk Preview Details */}
      {selectedSeat && selectedAmenities && (
        <div className="p-4 bg-accent-soft border border-accent/25 rounded-control text-caption space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-fg text-sm flex items-center gap-1.5">
              <Check className="w-4 h-4 text-accent" />
              Locked Station: Seat <span className="font-mono">{selectedSeat.seatCode}</span> (Floor {selectedSeat.floor})
            </span>
            <Badge variant="active">{selectedAmenities.zoneName}</Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-accent/20 text-fg-2">
            <span className="flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-warn" />
              Power Socket: {selectedAmenities.hasPowerSocket ? "Yes" : "No"}
            </span>
            <span className="flex items-center gap-1">
              <Lamp className="w-3.5 h-3.5 text-info" />
              Desk Lamp: {selectedAmenities.hasDeskLamp ? "Yes" : "No"}
            </span>
            <span className="flex items-center gap-1">
              <Armchair className="w-3.5 h-3.5 text-ok" />
              Ergonomic Chair: Yes
            </span>
            <span className="flex items-center gap-1">
              <Archive className="w-3.5 h-3.5 text-accent" />
              Locker: {selectedAmenities.hasLockerAttached ? "Attached" : "Optional"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
