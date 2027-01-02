"use client";

import React, { useMemo, useState } from "react";
import { Monitor, ZoomIn, ZoomOut } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatZoneLabel } from "@/lib/domain/seat-layout";
import { formatCompactSeatNumber } from "@/components/seats/SeatCard";
import { SeatLegend } from "@/components/seats/SeatLegend";
import type { SeatingType, SeatZone } from "@/types";

export interface VisualMapSeat {
  id: string;
  seatCode: string;
  type: SeatingType;
  status: "AVAILABLE" | "OCCUPIED" | "EXPIRING" | "BLOCKED" | "HELD";
  zone?: SeatZone;
  rowLabel?: string;
  occupiedLabel?: string;
  blockedReason?: string;
}

export interface VisualMapCell {
  row: number;
  col: number;
  cellType: string;
  seatId?: string;
  label?: string;
}

export interface VisualMapRoom {
  id: string;
  name: string;
  floor: number;
  zone?: string;
  rows: number;
  cols: number;
  cells: VisualMapCell[];
}

interface VisualSeatMapPickerProps {
  rooms: VisualMapRoom[];
  seats: VisualMapSeat[];
  floor?: number;
  onSelectFloor?: (floor: number) => void;
  selectedSeatId?: string;
  onSelectSeat: (seatId: string) => void;
  requiredSeatType?: SeatingType;
  disabled?: boolean;
  shiftLabel?: string;
  studentFacing?: boolean;
}

interface MapSeatTileProps {
  seat: VisualMapSeat;
  isSelected: boolean;
  isSelectable: boolean;
  matchesPlanType: boolean;
  disabled?: boolean;
  studentFacing?: boolean;
  onSelect: (seatId: string) => void;
}

const MapSeatTile = React.memo(function MapSeatTile({
  seat,
  isSelected,
  isSelectable,
  matchesPlanType,
  disabled,
  studentFacing = false,
  onSelect,
}: MapSeatTileProps) {
  const isFlexible = seat.type === "ROTATIONAL";
  const isOccupied = seat.status === "OCCUPIED" || seat.status === "EXPIRING";
  const isHeld = seat.status === "HELD";
  const isBlocked = seat.status === "BLOCKED";
  const displayNum = formatCompactSeatNumber(seat.seatCode);
  const borderStyle = isFlexible ? "border-dashed" : "border-solid";

  let tileClasses =
    "!bg-surface !border-ok !text-ok hover:!bg-ok-bg/40";
  let statusTitle = "Vacant";

  if (isSelected) {
    tileClasses =
      "!bg-ok-dot !border-ok-dot !text-on-accent ring-2 ring-ok-dot/35 hover:brightness-95";
    statusTitle = "Selected";
  } else if (!matchesPlanType) {
    tileClasses = "!bg-sunken !border-line !text-fg-3 opacity-50";
    statusTitle = `Requires ${isFlexible ? "Rotational" : "Reserved"} plan`;
  } else if (isBlocked) {
    tileClasses =
      "!bg-sunken !border-line-strong !text-fg-3 opacity-75";
    statusTitle = seat.blockedReason ? `Blocked (${seat.blockedReason})` : "Maintenance";
  } else if (isHeld) {
    tileClasses = studentFacing
      ? "!bg-seat-occ !border-seat-occ-border !text-ink opacity-90"
      : "!bg-lamp/25 !border-lamp !text-lamp-ink opacity-90";
    statusTitle = studentFacing ? "Unavailable" : "Held";
  } else if (isOccupied) {
    tileClasses = "!bg-seat-occ !border-seat-occ-border !text-ink opacity-90";
    statusTitle = seat.occupiedLabel ? `Occupied (${seat.occupiedLabel})` : "Occupied";
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      data-testid={`picker-seat-${seat.seatCode}`}
      data-seat-id={seat.id}
      disabled={disabled || !isSelectable}
      onClick={() => isSelectable && !disabled && onSelect(seat.id)}
      title={`${seat.seatCode} | ${seat.type === "ROTATIONAL" ? "Rotational" : "Reserved"} | ${statusTitle}`}
      aria-label={`Seat ${seat.seatCode}, ${statusTitle}`}
      className={`relative !min-w-8 !min-h-8 !w-8 !h-8 !p-0 !rounded-seat border-[1.5px] ${borderStyle} !text-caption !font-mono !font-semibold tabular-nums after:content-[""] after:absolute after:-inset-1 lg:after:hidden ${tileClasses}`}
    >
      <span className="leading-none">{displayNum}</span>
    </Button>
  );
});

function renderLandmarkCell(cellType: string, label?: string) {
  if (cellType === "DOOR") {
    const clock =
      label === "3" || label === "6" || label === "9" || label === "12" ? label : "6";
    const deg =
      clock === "12" ? 0 : clock === "3" ? 90 : clock === "6" ? 180 : 270;
    return (
      <div
        className="w-8 h-8 rounded-seat flex items-center justify-center select-none"
        title="Entry / Door"
      >
        <svg
          viewBox="0 0 32 32"
          style={{ transform: `rotate(${deg}deg)` }}
          className="w-7 h-7 overflow-visible text-fg-3"
          aria-label="Door"
        >
          <path
            d="M 3 8 Q 16 11.5 29 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M 6 12 Q 16 14.5 26 12"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.3"
            strokeDasharray="2.5 2.5"
            strokeLinecap="round"
          />
          <text
            x="16"
            y="24"
            textAnchor="middle"
            fill="currentColor"
            fontSize="6.5"
            fontWeight="700"
            letterSpacing="0.8"
          >
            DOOR
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div
      className="w-8 h-8 rounded-seat border border-dashed border-line-strong bg-sunken flex items-center justify-center text-fg-2 select-none"
      title={label || cellType.replace(/_/g, " ")}
    >
      <Monitor className="w-3.5 h-3.5 text-accent" />
    </div>
  );
}

/**
 * Minimal, fast visual floor-plan picker shared across staff and student forms.
 * Mounts only the currently active room grid so multi-hall branches stay responsive.
 */
export function VisualSeatMapPicker({
  rooms,
  seats,
  floor: controlledFloor,
  onSelectFloor,
  selectedSeatId,
  onSelectSeat,
  requiredSeatType,
  disabled = false,
  studentFacing = false,
}: VisualSeatMapPickerProps) {
  const floorOptions = useMemo(() => {
    const unique = Array.from(new Set(rooms.map((r) => r.floor)))
      .filter((f) => f >= 1)
      .sort((a, b) => a - b);
    return unique.length > 0 ? unique : [1];
  }, [rooms]);

  const [uncontrolledFloor, setUncontrolledFloor] = useState<number>(floorOptions[0]);
  const activeFloor =
    controlledFloor && floorOptions.includes(controlledFloor)
      ? controlledFloor
      : uncontrolledFloor && floorOptions.includes(uncontrolledFloor)
      ? uncontrolledFloor
      : floorOptions[0];

  const handleFloorChange = (f: number) => {
    setUncontrolledFloor(f);
    onSelectFloor?.(f);
  };

  const seatMap = useMemo(() => new Map(seats.map((s) => [s.id, s])), [seats]);

  const floorRooms = useMemo(
    () => rooms.filter((r) => r.floor === activeFloor),
    [rooms, activeFloor]
  );

  const [activeRoomId, setActiveRoomId] = useState<string>("");
  const currentRoom =
    floorRooms.find((r) => r.id === activeRoomId) || floorRooms[0] || null;

  const [zoom, setZoom] = useState<number>(1);

  const isSeatSelectable = (s: VisualMapSeat): boolean => {
    const matchesPlanType = !requiredSeatType || s.type === requiredSeatType;
    return (
      matchesPlanType &&
      s.status !== "BLOCKED" &&
      s.status !== "HELD" &&
      (s.status === "AVAILABLE" || s.type === "ROTATIONAL")
    );
  };

  const floorStats = useMemo(() => {
    const roomSeatIds = new Set<string>();
    for (const rm of floorRooms) {
      for (const cell of rm.cells) {
        if (cell.cellType === "SEAT" && cell.seatId) roomSeatIds.add(cell.seatId);
      }
    }
    let available = 0;
    let occupied = 0;
    for (const sid of roomSeatIds) {
      const seat = seatMap.get(sid);
      if (!seat) continue;
      if (seat.status !== "BLOCKED" && (seat.status === "AVAILABLE" || seat.type === "ROTATIONAL")) {
        available += 1;
      } else {
        occupied += 1;
      }
    }
    return { total: roomSeatIds.size, available, occupied };
  }, [floorRooms, seatMap]);

  const currentRoomView = useMemo(() => {
    if (!currentRoom) return null;
    const cellMap = new Map<string, VisualMapCell>();
    for (const c of currentRoom.cells) {
      cellMap.set(`${c.row}:${c.col}`, c);
    }
    const rows = Math.max(1, currentRoom.rows);
    const cols = Math.max(1, currentRoom.cols);
    const seatRows: Array<{ rowIdx: number; rowLabel: string }> = [];
    for (let r = 0; r < rows; r++) {
      let hasContent = false;
      let firstLabel = "";
      for (let c = 0; c < cols; c++) {
        const cell = cellMap.get(`${r}:${c}`);
        if (!cell || cell.cellType === "AISLE") continue;
        hasContent = true;
        if (cell.cellType === "SEAT" && cell.seatId && !firstLabel) {
          const seat = seatMap.get(cell.seatId);
          firstLabel = seat?.rowLabel || String.fromCharCode(65 + (r % 26));
        }
      }
      if (hasContent) {
        seatRows.push({ rowIdx: r, rowLabel: firstLabel });
      }
    }
    return { room: currentRoom, cellMap, cols, seatRows };
  }, [currentRoom, seatMap]);

  if (!currentRoomView || currentRoomView.seatRows.length === 0) {
    return (
      <div className="p-4 rounded-control border border-line bg-sunken text-center text-caption text-fg-3">
        No seats configured for this floor yet.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Single Minimal Header Row: Floor / Hall Switcher + Inline Status Dots + Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {floorOptions.length > 1 && (
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-sunken border border-line rounded-control">
              {floorOptions.map((f) => (
                <Button
                  key={f}
                  type="button"
                  variant={activeFloor === f ? "secondary" : "ghost"}
                  size="sm"
                  data-testid={`seat-picker-floor-${f}`}
                  onClick={() => handleFloorChange(f)}
                  className={`!min-h-7 !px-2.5 !py-0.5 !rounded-tag !text-caption !font-semibold ${
                    activeFloor === f
                      ? "!bg-surface !text-fg !border-line"
                      : "!border-transparent !text-fg-3 hover:!text-fg"
                  }`}
                >
                  Floor {f}
                </Button>
              ))}
            </div>
          )}

          {floorRooms.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1">
              {floorRooms.map((rm) => {
                const active = rm.id === currentRoomView.room.id;
                return (
                  <Button
                    key={rm.id}
                    type="button"
                    variant={active ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setActiveRoomId(rm.id)}
                    className={`!min-h-7 !px-2.5 !py-0.5 !rounded-tag !text-caption ${
                      active
                        ? "!bg-accent-soft !text-accent !border-accent/30 !font-semibold"
                        : "!bg-surface !border-line !text-fg-2"
                    }`}
                  >
                    {rm.name}
                  </Button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-caption font-semibold text-fg truncate">
                {currentRoomView.room.name}
              </span>
              {currentRoomView.room.zone && (
                <Badge variant="neutral">
                  {formatZoneLabel(currentRoomView.room.zone)}
                </Badge>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-overline text-fg-3 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-ok-dot" />
            <span>{floorStats.available} free</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-info-dot" />
            <span>{floorStats.occupied} busy</span>
          </span>
          <span className="sr-only">
            Showing Floor {activeFloor} ({floorStats.total}{" "}
            {floorStats.total === 1 ? "station" : "stations"})
          </span>
          <div className="inline-flex items-center rounded-tag border border-line bg-surface overflow-hidden divide-x divide-line">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Zoom out seat map"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
              className="!w-7 !h-7 !min-h-7 !p-0 !rounded-none !border-0"
            >
              <ZoomOut className="w-3 h-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setZoom(1)}
              className="!h-7 !min-h-7 !px-1.5 !rounded-none !border-0 !text-overline tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Zoom in seat map"
              onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.15).toFixed(2))))}
              className="!w-7 !h-7 !min-h-7 !p-0 !rounded-none !border-0"
            >
              <ZoomIn className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </div>

      {/* Scroll-safe Visual Map Viewport (only mounts active hall) */}
      <div className="rounded-control border border-line bg-page p-3 sm:p-4 overflow-x-auto max-h-[340px] overflow-y-auto">
        <div
          className="inline-flex flex-col gap-1.5 min-w-max origin-top-left transition-transform duration-150 [--seat-w:32px]"
          style={zoom !== 1 ? { transform: `scale(${zoom})` } : undefined}
        >
          {currentRoomView.seatRows.map(({ rowIdx, rowLabel }) => (
            <div key={rowIdx} className="flex items-center gap-3">
              <div className="w-4 text-left text-caption font-medium text-fg-3 select-none shrink-0">
                {rowLabel}
              </div>
              <div
                className="grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${currentRoomView.cols}, var(--seat-w))`,
                }}
              >
                {Array.from({ length: currentRoomView.cols }, (_, colIdx) => {
                  const cell = currentRoomView.cellMap.get(`${rowIdx}:${colIdx}`);
                  if (!cell || cell.cellType === "AISLE") {
                    return <div key={`${rowIdx}-${colIdx}`} className="w-8 h-8" aria-hidden="true" />;
                  }
                  if (cell.cellType !== "SEAT") {
                    return (
                      <div key={`${rowIdx}-${colIdx}`}>
                        {renderLandmarkCell(cell.cellType, cell.label)}
                      </div>
                    );
                  }
                  const seat = cell.seatId ? seatMap.get(cell.seatId) : undefined;
                  if (!seat) {
                    return <div key={`${rowIdx}-${colIdx}`} className="w-8 h-8" aria-hidden="true" />;
                  }
                  const matchesPlanType =
                    !requiredSeatType || seat.type === requiredSeatType;
                  const selectable = isSeatSelectable(seat);
                  return (
                    <MapSeatTile
                      key={seat.id}
                      seat={seat}
                      isSelected={seat.id === selectedSeatId}
                      isSelectable={selectable}
                      matchesPlanType={matchesPlanType}
                      disabled={disabled}
                      studentFacing={studentFacing}
                      onSelect={onSelectSeat}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-caption text-fg-2 pt-0.5">
        <SeatLegend showExpiring={false} />
      </div>
    </div>
  );
}
