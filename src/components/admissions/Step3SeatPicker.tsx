"use client";

import React from "react";
import { Grid3X3, Check, Zap, Lamp, Archive, Armchair, AlertTriangle } from "lucide-react";
import type { RoomLayout, Seat, SeatingType, Shift } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatZoneLabel } from "@/lib/domain/seat-layout";
import { getSeatZoneAndAmenities } from "@/components/seats/SeatCard";

interface Step3SeatPickerProps {
  seats: Seat[];
  layouts?: RoomLayout[];
  shift: Shift;
  floor: number;
  onSelectFloor: (floor: number) => void;
  selectedSeatId: string;
  onSelectSeat: (seatId: string) => void;
  requiredSeatType?: SeatingType;
  error?: string;
}

export function Step3SeatPicker({
  seats,
  layouts = [],
  shift,
  floor,
  onSelectFloor,
  selectedSeatId,
  onSelectSeat,
  requiredSeatType,
  error,
}: Step3SeatPickerProps) {
  const availableFloors = Array.from(
    new Set([
      ...seats.filter((s) => s.isActive !== false).map((s) => s.floor),
      ...layouts.map((l) => l.floor),
    ])
  )
    .filter((f) => f >= 1)
    .sort((a, b) => a - b);
  const floorOptions = availableFloors.length > 0 ? availableFloors : [1];

  const floorSeats = seats.filter((s) => s.isActive !== false && s.floor === floor);
  const floorLayouts = layouts
    .filter((l) => l.floor === floor)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  const selectedSeat = seats.find((s) => s.id === selectedSeatId);

  const availableCount = floorSeats.filter((s) => s.status === "AVAILABLE").length;
  const occupiedCount = floorSeats.filter((s) => s.status === "OCCUPIED" || s.status === "EXPIRING").length;
  const maintenanceCount = floorSeats.filter((s) => s.status === "BLOCKED").length;

  const selectedAmenities = selectedSeat
    ? getSeatZoneAndAmenities(
        selectedSeat.seatCode,
        selectedSeat.floor,
        selectedSeat.zone
      )
    : null;

  return (
    <div className="space-y-5" data-testid="admissions-step-3">
      {/* Header & Floor Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="text-base font-semibold text-fg flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-accent" />
            Select {requiredSeatType === "FLEXIBLE" ? "Floating Pool" : "Dedicated Desk"} ({shift?.name || "Shift"})
          </h2>
          <p className="text-caption text-fg-3 mt-0.5">
            Step 3: Choose an open, conflict-free {requiredSeatType === "FLEXIBLE" ? "floating" : "dedicated"} station. Occupied and incompatible desks are locked.
          </p>
        </div>

        {/* Floor Switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-sunken border border-line rounded-control self-start sm:self-auto">
          {floorOptions.map((f) => (
            <Button
              key={f}
              type="button"
              variant={floor === f ? "secondary" : "ghost"}
              size="sm"
              data-testid={`seat-picker-floor-${f}`}
              onClick={() => onSelectFloor(f)}
              className={`!min-h-9 !px-3 !py-1.5 !rounded-tag !text-caption !font-semibold ${
                floor === f
                  ? "!bg-surface !text-fg !border-line"
                  : "!border-transparent !text-fg-3 hover:!text-fg"
              }`}
            >
              Floor {f}
            </Button>
          ))}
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

        <span className="text-overline text-fg-3 tabular-nums">
          Showing Floor {floor} ({floorSeats.length} {floorSeats.length === 1 ? "station" : "stations"})
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-control bg-bad-bg border border-line text-bad text-caption font-medium flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Interactive Desk Grid (Grouped by Room when layouts exist) */}
      <div className="p-4 rounded-control border border-line bg-surface space-y-5">
        {(() => {
          const renderSeatButton = (seat: Seat) => {
            const isAvailable = seat.status === "AVAILABLE";
            const isFlexible = seat.type === "FLEXIBLE";
            const isBlocked = seat.status === "BLOCKED";
            const matchesPlanType = !requiredSeatType || seat.type === requiredSeatType;
            const isSelectable = !isBlocked && (isAvailable || isFlexible) && matchesPlanType;
            const isSelected = selectedSeatId === seat.id;
            const isOccupied = seat.status === "OCCUPIED" || seat.status === "EXPIRING";

            return (
              <Button
                key={seat.id}
                type="button"
                variant="ghost"
                data-testid={`picker-seat-${seat.seatCode}`}
                disabled={!isSelectable}
                onClick={() => isSelectable && onSelectSeat(seat.id)}
                title={
                  isBlocked
                    ? `Seat ${seat.seatCode} | Blocked for maintenance`
                    : !matchesPlanType
                    ? `Seat ${seat.seatCode} | Requires a ${seat.type === "FLEXIBLE" ? "Floating" : "Dedicated"} plan`
                    : isFlexible
                    ? `Seat ${seat.seatCode} | Floating pool`
                    : isOccupied
                    ? `Seat ${seat.seatCode} | Occupied by ${seat.currentStudentName || "Student"}`
                    : `Seat ${seat.seatCode} | Available`
                }
                className={`!h-auto !p-2 !rounded-seat !border !flex !flex-col !items-center !justify-between !min-h-[60px] ${
                  isSelected
                    ? "!bg-accent !border-accent !text-on-accent ring-2 ring-accent/30 !font-semibold"
                    : isSelectable
                    ? "!bg-accent-soft !border-accent/25 !text-accent hover:!border-accent"
                    : "!bg-sunken !border-line !text-fg-3 opacity-60"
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
                  {isSelected
                    ? "SEL"
                    : !matchesPlanType
                    ? isFlexible
                      ? "FLOAT"
                      : "FIXED"
                    : isFlexible
                    ? "FLOAT"
                    : isAvailable
                    ? "FREE"
                    : isBlocked
                    ? "HOLD"
                    : "BUSY"}
                </span>
              </Button>
            );
          };

          if (floorLayouts.length === 0) {
            return (
              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                {floorSeats.map(renderSeatButton)}
              </div>
            );
          }

          const assignedIds = new Set<string>();
          const sections = floorLayouts
            .map((room) => {
              const cellSeatIds = new Set(
                room.cells
                  .filter((c) => c.cellType === "SEAT" && c.seatId)
                  .map((c) => c.seatId!)
              );
              const seatsInRoom = floorSeats.filter(
                (s) => s.roomId === room.id || cellSeatIds.has(s.id)
              );
              seatsInRoom.forEach((s) => assignedIds.add(s.id));
              return { room, seatsInRoom };
            })
            .filter((sec) => sec.seatsInRoom.length > 0);

          const unassigned = floorSeats.filter((s) => !assignedIds.has(s.id));

          return (
            <>
              {sections.map(({ room, seatsInRoom }) => (
                <div key={room.id} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-line">
                    <div className="flex items-center gap-2">
                      <span className="text-caption font-semibold text-fg">
                        {room.name}
                      </span>
                      <Badge variant="neutral">
                        {formatZoneLabel(room.zone)}
                      </Badge>
                    </div>
                    <span className="text-caption text-fg-3 tabular-nums">
                      {seatsInRoom.filter((s) => s.status === "AVAILABLE").length} / {seatsInRoom.length} free
                    </span>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                    {seatsInRoom.map(renderSeatButton)}
                  </div>
                </div>
              ))}
              {unassigned.length > 0 && (
                <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                  {unassigned.map(renderSeatButton)}
                </div>
              )}
            </>
          );
        })()}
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
