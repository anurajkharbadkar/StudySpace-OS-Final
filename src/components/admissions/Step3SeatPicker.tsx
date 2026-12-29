"use client";

import React, { useMemo } from "react";
import { Grid3X3, Check, AlertTriangle } from "lucide-react";
import type { RoomLayout, Seat, SeatingType, Shift } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { SeatMapSkeleton } from "@/components/seats/SeatGrid";
import { deriveDefaultRoomLayoutFromSeats } from "@/lib/domain/seat-layout";
import { getSeatZoneAndAmenities } from "@/components/seats/SeatCard";
import {
  VisualSeatMapPicker,
  type VisualMapRoom,
  type VisualMapSeat,
} from "@/components/seats/VisualSeatMapPicker";

interface Step3SeatPickerProps {
  seats: Seat[];
  layouts?: RoomLayout[];
  isLoadingLayouts?: boolean;
  shift?: Shift;
  floor: number;
  onSelectFloor: (floor: number) => void;
  selectedSeatId: string;
  onSelectSeat: (seatId: string) => void;
  requiredSeatType?: SeatingType;
  disabled?: boolean;
  error?: string;
}

export function Step3SeatPicker({
  seats,
  layouts = [],
  isLoadingLayouts = false,
  shift,
  floor,
  onSelectFloor,
  selectedSeatId,
  onSelectSeat,
  requiredSeatType,
  disabled = false,
  error,
}: Step3SeatPickerProps) {
  const activeSeats = useMemo(
    () => seats.filter((s) => s.isActive !== false),
    [seats]
  );

  const seatMap = useMemo(
    () => new Set(activeSeats.map((s) => s.id)),
    [activeSeats]
  );

  const normalizedRooms: VisualMapRoom[] = useMemo(() => {
    if (isLoadingLayouts) return [];
    const floorNums = Array.from(
      new Set([
        ...activeSeats.map((s) => s.floor),
        ...layouts.map((l) => l.floor),
      ])
    )
      .filter((f) => f >= 1)
      .sort((a, b) => a - b);

    const roomsList: VisualMapRoom[] = [];
    for (const f of floorNums.length > 0 ? floorNums : [1]) {
      const floorLayouts = layouts
        .filter(
          (l) =>
            l.floor === f &&
            l.cells.some((c) => c.cellType === "SEAT" && c.seatId && seatMap.has(c.seatId))
        )
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

      if (floorLayouts.length > 0) {
        const coveredSeatIds = new Set<string>();
        for (const r of floorLayouts) {
          r.cells.forEach((c) => {
            if (c.cellType === "SEAT" && c.seatId) coveredSeatIds.add(c.seatId);
          });
          roomsList.push({
            id: r.id,
            name: r.name,
            floor: r.floor,
            zone: r.zone,
            rows: r.rows,
            cols: r.cols,
            cells: r.cells.map((c) => ({
              row: c.row,
              col: c.col,
              cellType: c.cellType,
              seatId: c.seatId,
              label: c.label,
            })),
          });
        }
        const remainingFloorSeats = activeSeats.filter(
          (s) => s.floor === f && !coveredSeatIds.has(s.id)
        );
        if (remainingFloorSeats.length > 0) {
          const fallback = deriveDefaultRoomLayoutFromSeats(
            remainingFloorSeats,
            f,
            remainingFloorSeats[0]?.tenantId || ""
          );
          roomsList.push({
            id: `${fallback.id}-extra`,
            name: "Additional Desks",
            floor: f,
            zone: fallback.zone,
            rows: fallback.rows,
            cols: fallback.cols,
            cells: fallback.cells,
          });
        }
      } else {
        const floorSeats = activeSeats.filter((s) => s.floor === f);
        if (floorSeats.length > 0) {
          const fallback = deriveDefaultRoomLayoutFromSeats(
            floorSeats,
            f,
            floorSeats[0]?.tenantId || ""
          );
          roomsList.push({
            id: fallback.id,
            name: fallback.name,
            floor: f,
            zone: fallback.zone,
            rows: fallback.rows,
            cols: fallback.cols,
            cells: fallback.cells,
          });
        }
      }
    }
    return roomsList;
  }, [activeSeats, isLoadingLayouts, layouts, seatMap]);

  const normalizedSeats: VisualMapSeat[] = useMemo(
    () =>
      activeSeats.map((s) => ({
        id: s.id,
        seatCode: s.seatCode,
        type: s.type,
        status: s.status,
        zone: s.zone,
        rowLabel: s.rowLabel,
        occupiedLabel: s.currentStudentName,
        blockedReason: s.blockedReason,
      })),
    [activeSeats]
  );

  const selectedSeat = activeSeats.find((s) => s.id === selectedSeatId);
  const selectedAmenities = selectedSeat
    ? getSeatZoneAndAmenities(
        selectedSeat.seatCode,
        selectedSeat.floor,
        selectedSeat.zone
      )
    : null;

  return (
    <div className="space-y-4" data-testid="admissions-step-3">
      <div className="border-b border-line pb-3">
        <h2 className="text-base font-semibold text-fg flex items-center gap-2">
          <Grid3X3 className="w-5 h-5 text-accent" />
          Select {requiredSeatType === "ROTATIONAL" ? "Rotational Pool" : "Reserved Desk"}
          {shift?.name ? ` (${shift.name})` : ""}
        </h2>
        <p className="text-caption text-fg-3 mt-0.5">
          Tap an open green seat on the floor plan.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-control bg-bad-bg border border-line text-bad text-caption font-medium flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoadingLayouts ? (
        <SeatMapSkeleton rooms={1} containedCanvas />
      ) : (
        <VisualSeatMapPicker
          rooms={normalizedRooms}
          seats={normalizedSeats}
          floor={floor}
          onSelectFloor={onSelectFloor}
          selectedSeatId={selectedSeatId}
          onSelectSeat={onSelectSeat}
          requiredSeatType={requiredSeatType}
          disabled={disabled}
        />
      )}

      {selectedSeat && selectedAmenities && (
        <div className="px-3.5 py-2.5 bg-accent-soft border border-accent/25 rounded-control text-caption flex items-center justify-between gap-2">
          <span className="font-semibold text-fg flex items-center gap-1.5">
            <Check className="w-4 h-4 text-accent shrink-0" />
            <span>
              Selected Seat <span className="font-mono">{selectedSeat.seatCode}</span> (Floor {selectedSeat.floor})
            </span>
          </span>
          <Badge variant="active">{selectedAmenities.zoneName}</Badge>
        </div>
      )}
    </div>
  );
}
