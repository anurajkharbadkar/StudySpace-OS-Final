"use client";

import React, { useState } from "react";
import {
  Monitor,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  LayoutCellType,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
  Shift,
} from "@/types";
import {
  getSeatMultiShiftSummaryMap,
  type SeatOccupancyStudentInput,
} from "@/lib/domain/seat-occupancy";
import { SeatCard, formatCompactSeatNumber } from "./SeatCard";
import { ElasticSeatCanvas } from "./ElasticSeatCanvas";
import { SeatStatusFilterType } from "./SeatFilterBar";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import {
  deriveDefaultRoomLayoutFromSeats,
  formatZoneLabel,
} from "@/lib/domain/seat-layout";

export type SeatEditBrush =
  | "INSPECT"
  | "MOVE"
  | "SET_RESERVED"
  | "SET_ROTATIONAL"
  | LayoutCellType
  | "CLEAR";

const ROOM_ZONE_OPTIONS = [
  { value: "AC_SILENT", label: "AC Silent Zone" },
  { value: "NON_AC", label: "Non-AC General" },
  { value: "PREMIUM_CUBICLE", label: "Premium Cubicles" },
  { value: "DISCUSSION", label: "Discussion Zone" },
  { value: "WOMEN_ONLY", label: "Women-Only Zone" },
];

interface SeatGridProps {
  floor: number;
  seats: Seat[];
  layout?: RoomLayout;
  layouts?: RoomLayout[];
  statusFilter: SeatStatusFilterType;
  roomFilter?: string;
  typeFilter?: "ALL" | SeatingType;
  zoneFilter?: "ALL" | SeatZone;
  shifts?: Shift[];
  students?: ReadonlyArray<SeatOccupancyStudentInput>;
  selectedSeatId?: string;
  onSelectSeat: (seat: Seat) => void;
  isEditing?: boolean;
  activeRoomId?: string;
  onSelectRoom?: (roomId: string) => void;
  onRenameRoom?: (roomId: string, name: string) => void;
  onChangeRoomZone?: (roomId: string, zone: SeatZone) => void;
  onDeleteRoom?: (roomId: string) => void;
  onAddRow?: (roomId: string) => void;
  onRemoveRow?: (roomId: string) => void;
  onInsertRow?: (roomId: string, atRow: number) => void;
  onAddCol?: (roomId: string) => void;
  onRemoveCol?: (roomId: string) => void;
  onInsertCol?: (roomId: string, atCol: number) => void;
  activeBrush?: SeatEditBrush;
  draggingPaletteType?: LayoutCellType | null;
  onDropPaletteCell?: (
    roomId: string,
    row: number,
    col: number,
    cellType: LayoutCellType
  ) => void;
  onMoveOrSwapCell?: (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
    roomId: string
  ) => void;
  onCellClickEdit?: (row: number, col: number, roomId: string) => void;
  onEditSeatMeta?: (seat: Seat) => void;
  onQuickSetSeatType?: (seat: Seat, type: SeatingType) => void;
  onRotateDoorCell?: (roomId: string, row: number, col: number) => void;
  moveSourceCell?: { roomId: string; row: number; col: number } | null;
  onTapMoveCell?: (roomId: string, row: number, col: number) => void;
  containedCanvas?: boolean;
  hideInlineRoomHeaderInputs?: boolean;
  canvasClassName?: string;
}

export function SeatGrid({
  floor,
  seats,
  layout,
  layouts,
  statusFilter,
  roomFilter = "ALL",
  typeFilter = "ALL",
  zoneFilter = "ALL",
  shifts = [],
  students = [],
  selectedSeatId,
  onSelectSeat,
  isEditing = false,
  activeRoomId,
  onSelectRoom,
  onRenameRoom,
  onChangeRoomZone,
  onDeleteRoom,
  onAddRow,
  onRemoveRow,
  onInsertRow,
  onAddCol,
  onRemoveCol,
  onInsertCol,
  activeBrush = "MOVE",
  draggingPaletteType = null,
  onDropPaletteCell,
  onMoveOrSwapCell,
  onCellClickEdit,
  onEditSeatMeta,
  onQuickSetSeatType,
  onRotateDoorCell,
  moveSourceCell = null,
  onTapMoveCell,
  containedCanvas = false,
  hideInlineRoomHeaderInputs = false,
  canvasClassName,
}: SeatGridProps) {
  const [dragSource, setDragSource] = useState<{
    roomId: string;
    row: number;
    col: number;
  } | null>(null);
  const [dragOverCell, setDragOverCell] = useState<{
    roomId: string;
    row: number;
    col: number;
  } | null>(null);

  const activeSeats = seats.filter((s) => s.isActive !== false);

  const allRooms: RoomLayout[] =
    layouts && layouts.length > 0
      ? layouts
      : [
          layout ??
            deriveDefaultRoomLayoutFromSeats(
              activeSeats,
              floor,
              activeSeats[0]?.tenantId || ""
            ),
        ];

  const seatRoomZoneById = new Map<string, SeatZone>();
  for (const r of allRooms) {
    if (!r.zone) continue;
    for (const c of r.cells) {
      if (c.cellType === "SEAT" && c.seatId) {
        seatRoomZoneById.set(c.seatId, r.zone);
      }
    }
  }

  const matchesFilters = (s: Seat): boolean => {
    if (statusFilter === "AVAILABLE" && s.status !== "AVAILABLE") return false;
    if (statusFilter === "OCCUPIED" && s.status !== "OCCUPIED") return false;
    if (statusFilter === "EXPIRING" && s.status !== "EXPIRING") return false;
    if (statusFilter === "MAINTENANCE" && s.status !== "BLOCKED") return false;
    if (typeFilter !== "ALL" && s.type !== typeFilter) return false;
    if (zoneFilter !== "ALL") {
      const effectiveZone = s.zone ?? seatRoomZoneById.get(s.id);
      if (effectiveZone !== zoneFilter) return false;
    }
    return true;
  };

  const floorRooms =
    !isEditing && roomFilter !== "ALL"
      ? allRooms.filter((r) => r.id === roomFilter)
      : allRooms;

  const visibleRoomSeatIds = new Set(
    floorRooms.flatMap((r) =>
      r.cells
        .filter((c) => c.cellType === "SEAT" && c.seatId)
        .map((c) => c.seatId!)
    )
  );

  const scopedSeats = activeSeats.filter(
    (s) =>
      (floorRooms.length === allRooms.length || visibleRoomSeatIds.has(s.id)) &&
      matchesFilters(s)
  );
  const filteredSeatIds = new Set(scopedSeats.map((s) => s.id));

  const seatMap = new Map(activeSeats.map((s) => [s.id, s]));
  const multiShiftSummaryMap = React.useMemo(
    () =>
      !isEditing && shifts.length > 1 && students.length > 0
        ? getSeatMultiShiftSummaryMap(activeSeats, students, shifts)
        : new Map(),
    [isEditing, activeSeats, students, shifts]
  );

  const zoneCounts = new Map<string, number>();
  for (const s of activeSeats) {
    if (s.zone) {
      zoneCounts.set(s.zone, (zoneCounts.get(s.zone) ?? 0) + 1);
    }
  }

  const renderLandmark = (cellType: string, label?: string) => {
    if (cellType === "DOOR") {
      const clock = label === "3" || label === "6" || label === "9" || label === "12" ? label : "6";
      const deg =
        clock === "12" ? 0 : clock === "3" ? 90 : clock === "6" ? 180 : 270;
      return (
        <div
          className="w-8 h-8 rounded-seat flex items-center justify-center select-none hover:bg-sunken transition-colors"
          title={`Door (${clock} o'clock) | Click to rotate, drag to move`}
        >
          <svg
            viewBox="0 0 32 32"
            style={{ transform: `rotate(${deg}deg)` }}
            className="w-7 h-7 overflow-visible transition-transform duration-200 text-fg-3"
            aria-label={`Door at ${clock} o'clock`}
          >
            {/* Subtle low-curvature architectural door arc */}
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
        title={label || "Desk"}
      >
        <Monitor className="w-3.5 h-3.5 text-accent" />
      </div>
    );
  };

  if (!isEditing && filteredSeatIds.size === 0 && activeSeats.length > 0) {
    return (
      <div className="w-full bg-surface rounded-card border border-line p-6 text-center space-y-1.5">
        <p className="font-semibold text-fg text-sm">
          {statusFilter !== "ALL"
            ? `No seats match '${statusFilter}'`
            : "No seats match these filters"}
        </p>
        <p className="text-caption text-fg-3">
          Try adjusting your filters or selecting another floor.
        </p>
      </div>
    );
  }

  return (
    <ElasticSeatCanvas
      disabledPan={isEditing}
      contained={containedCanvas}
      viewportClassName={canvasClassName}
      fitTriggerKey={`${floor}-${floorRooms
        .map((r) => `${r.id}:${r.rows}x${r.cols}`)
        .join("|")}-${roomFilter}-${isEditing ? "edit" : "view"}`}
    >
      {zoneCounts.size === 0 && (
        <p className="text-center text-overline font-medium text-fg-3 mb-3">
          {floor === 1 ? "Silent Study Hall" : "Reading Room"}
        </p>
      )}
      <div
        data-testid="seat-grid"
        className="flex flex-col items-start gap-6 [--seat-w:32px]"
      >
        {floorRooms.map((room) => {
          const isActiveRoom = !activeRoomId || activeRoomId === room.id;
          const displayRows = Math.max(1, room.rows);
          const displayCols = Math.max(1, room.cols);
          const cellMap = new Map(
            room.cells.map((c) => [`${c.row}:${c.col}`, c])
          );
          const firstSeatCell = room.cells.find(
            (c) => c.cellType === "SEAT" && c.seatId && seatMap.has(c.seatId)
          );
          const roomZone: SeatZone =
            room.zone ??
            (firstSeatCell?.seatId
              ? seatMap.get(firstSeatCell.seatId)?.zone
              : undefined) ??
            "AC_SILENT";

          // In View mode, hide empty rooms (no visible seats and no non-aisle landmarks)
          if (!isEditing) {
            const hasVisibleContent = room.cells.some((c) => {
              if (c.cellType === "AISLE" || c.row < 0) return false;
              if (c.cellType !== "SEAT") return true;
              return Boolean(c.seatId && filteredSeatIds.has(c.seatId));
            });
            if (!hasVisibleContent) return null;
          }

          return (
            <section
              key={room.id}
              data-testid={`room-block-${room.id}`}
              onClick={() => {
                if (isEditing && onSelectRoom && !isActiveRoom) {
                  onSelectRoom(room.id);
                }
              }}
              className={`w-full space-y-3 ${
                isEditing && !isActiveRoom
                  ? "opacity-75 hover:opacity-100 cursor-pointer"
                  : ""
              }`}
            >
              {/* Section Divider Header (Clean Centered Label + Hairline Rule in View Mode) */}
              {!isEditing ? (
                <div className="w-full pb-2 border-b border-line text-center flex items-center justify-center gap-2">
                  <span className="text-overline font-semibold uppercase tracking-wider text-fg-2">
                    {room.name}
                  </span>
                  <span className="text-overline font-medium px-2 py-0.5 rounded-full bg-sunken text-fg-2">
                    {formatZoneLabel(roomZone)}
                  </span>
                </div>
              ) : (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${
                    isActiveRoom ? "border-accent/50" : "border-line"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {!hideInlineRoomHeaderInputs && isActiveRoom && onRenameRoom ? (
                      <input
                        type="text"
                        aria-label={`Section name for ${room.name}`}
                        value={room.name}
                        onChange={(e) => onRenameRoom(room.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="Section / Hall name"
                        className="h-9 px-2.5 rounded-control border border-line-strong bg-surface text-caption font-semibold text-fg focus:outline-hidden focus:border-accent w-36 sm:w-44 max-w-full"
                      />
                    ) : (
                      <span className="text-caption font-semibold text-fg whitespace-nowrap">
                        {room.name}
                      </span>
                    )}

                    {!hideInlineRoomHeaderInputs && isActiveRoom && onChangeRoomZone ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <SelectDropdown
                          variant="compact"
                          aria-label={`Study zone for ${room.name}`}
                          value={roomZone}
                          onChange={(e) =>
                            onChangeRoomZone(room.id, e.target.value as SeatZone)
                          }
                        >
                          {ROOM_ZONE_OPTIONS.map((z) => (
                            <option key={z.value} value={z.value}>
                              {z.label}
                            </option>
                          ))}
                          {!ROOM_ZONE_OPTIONS.some((z) => z.value === roomZone) && (
                            <option value={roomZone}>{formatZoneLabel(roomZone)}</option>
                          )}
                        </SelectDropdown>
                      </div>
                    ) : (
                      <span className="text-overline font-medium px-2 py-0.5 rounded-full bg-sunken text-fg-2 whitespace-nowrap">
                        {formatZoneLabel(roomZone)}
                      </span>
                    )}
                  </div>

                {isEditing && isActiveRoom && (
                  <div
                    className="flex flex-wrap items-center gap-2 text-overline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onAddRow && onRemoveRow && (
                      <div className="inline-flex items-center gap-1 bg-sunken border border-line rounded-control px-1.5 py-0.5">
                        <span className="text-fg-3 font-semibold px-1">
                          Rows
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove row from ${room.name}`}
                          onClick={() => onRemoveRow(room.id)}
                          className="!w-8 !h-8 !min-h-8 !p-0 !rounded-tag hover:!bg-surface !text-fg-2"
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="tabular-nums font-semibold text-fg min-w-[18px] text-center">
                          {displayRows}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Add row to ${room.name}`}
                          onClick={() => onAddRow(room.id)}
                          className="!w-8 !h-8 !min-h-8 !p-0 !rounded-tag hover:!bg-surface !text-accent"
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    )}

                    {onAddCol && onRemoveCol && (
                      <div className="inline-flex items-center gap-1 bg-sunken border border-line rounded-control px-1.5 py-0.5">
                        <span className="text-fg-3 font-semibold px-1">
                          Cols
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove column from ${room.name}`}
                          onClick={() => onRemoveCol(room.id)}
                          className="!w-8 !h-8 !min-h-8 !p-0 !rounded-tag hover:!bg-surface !text-fg-2"
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="tabular-nums font-semibold text-fg min-w-[18px] text-center">
                          {displayCols}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Add column to ${room.name}`}
                          onClick={() => onAddCol(room.id)}
                          className="!w-8 !h-8 !min-h-8 !p-0 !rounded-tag hover:!bg-surface !text-accent"
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    )}

                    {floorRooms.length > 1 && onDeleteRoom && (
                      <Button
                        type="button"
                        variant="danger"
                        size="icon"
                        aria-label={`Delete room ${room.name}`}
                        onClick={() => onDeleteRoom(room.id)}
                        className="!w-9 !h-9 !min-h-9 !p-0"
                        title="Delete room"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Heatmap Grid with Row Alphabet Labels, Desktop Insert Indicators & Labeled Row/Col Append */}
              <div className="inline-flex flex-col gap-2">
                {/* Desktop Column Hover (+) Bar (Hidden on mobile touch to avoid tiny 20px noise) */}
                {isEditing && isActiveRoom && (
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className="w-5 shrink-0" />
                    <div
                      className="hidden lg:grid gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${displayCols}, var(--seat-w))`,
                      }}
                    >
                      {Array.from({ length: displayCols }, (_, c) => (
                        <div
                          key={`col-ind-${c}`}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const palette =
                              draggingPaletteType ||
                              (e.dataTransfer.getData(
                                "application/studyspace-palette"
                              ) as LayoutCellType | "");
                            if (palette && onDropPaletteCell) {
                              onDropPaletteCell(room.id, -1, c, palette);
                            } else if (
                              dragSource &&
                              dragSource.roomId === room.id &&
                              onMoveOrSwapCell
                            ) {
                              onMoveOrSwapCell(
                                dragSource.row,
                                dragSource.col,
                                -1,
                                c,
                                room.id
                              );
                            }
                            setDragSource(null);
                          }}
                          className="group/col h-5 flex items-center justify-center"
                        >
                          {onInsertCol && (
                            <Button
                              type="button"
                              variant="primary"
                              size="icon"
                              onClick={() => onInsertCol(room.id, c)}
                              title={`Insert column before Col ${c + 1}`}
                              aria-label={`Insert column at ${c + 1}`}
                              className="!w-5 !h-5 !min-h-5 !p-0 !rounded-full opacity-0 group-hover/col:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {Array.from({ length: displayRows }, (_, r) => {
                  let firstRowSeat: Seat | undefined;
                  for (let c = 0; c < displayCols; c++) {
                    const cell = cellMap.get(`${r}:${c}`);
                    if (cell?.cellType === "SEAT" && cell.seatId) {
                      const s = seatMap.get(cell.seatId);
                      if (s) {
                        firstRowSeat = s;
                        break;
                      }
                    }
                  }
                  const rowLabel = firstRowSeat
                    ? firstRowSeat.rowLabel || String.fromCharCode(65 + (r % 26))
                    : isEditing
                    ? String.fromCharCode(65 + (r % 26))
                    : "";
                  if (!isEditing) {
                    const rowHasContent = Array.from(
                      { length: displayCols },
                      (_, c) => cellMap.get(`${r}:${c}`)
                    ).some((cell) => {
                      if (!cell || cell.cellType === "AISLE") return false;
                      if (cell.cellType !== "SEAT") return true;
                      return Boolean(cell.seatId && filteredSeatIds.has(cell.seatId));
                    });
                    if (!rowHasContent) return null;
                  }
                  return (
                    <div
                      key={r}
                      className={`flex items-center ${
                        isEditing ? "gap-2 sm:gap-3" : "gap-3 sm:gap-4"
                      }`}
                    >
                      {/* Row Alphabet (Always legible on both View & Customize Mode; desktop shows hover + insert) */}
                      {isEditing && isActiveRoom ? (
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            const palette =
                              draggingPaletteType ||
                              (e.dataTransfer.getData(
                                "application/studyspace-palette"
                              ) as LayoutCellType | "");
                            if (palette && onDropPaletteCell) {
                              onDropPaletteCell(room.id, r, -1, palette);
                            } else if (
                              dragSource &&
                              dragSource.roomId === room.id &&
                              onMoveOrSwapCell
                            ) {
                              onMoveOrSwapCell(
                                dragSource.row,
                                dragSource.col,
                                r,
                                -1,
                                room.id
                              );
                            }
                            setDragSource(null);
                          }}
                          className="group/row relative w-5 h-8 flex items-center justify-center shrink-0"
                        >
                          <span className="text-caption font-semibold text-fg-3 select-none lg:group-hover/row:opacity-0 transition-opacity">
                            {rowLabel}
                          </span>
                          {onInsertRow && (
                            <Button
                              type="button"
                              variant="primary"
                              size="icon"
                              onClick={() => onInsertRow(room.id, r)}
                              title={`Insert row before Row ${rowLabel}`}
                              aria-label={`Insert row at ${r + 1}`}
                              className="!hidden lg:!inline-flex !absolute !w-5 !h-5 !min-h-5 !p-0 !rounded-full opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="w-4 text-left text-caption font-medium text-fg-3 select-none shrink-0">
                          {rowLabel}
                        </div>
                      )}
                      <div
                        className="grid gap-1.5"
                        style={{
                          gridTemplateColumns: `repeat(${displayCols}, var(--seat-w))`,
                        }}
                      >
                        {Array.from({ length: displayCols }, (_, c) => {
                          const cell = cellMap.get(`${r}:${c}`);
                          const canEditThisRoom = isEditing && isActiveRoom;
                          const isDropTarget =
                            canEditThisRoom &&
                            dragOverCell?.roomId === room.id &&
                            dragOverCell?.row === r &&
                            dragOverCell?.col === c;

                          const dropHandlers = canEditThisRoom
                            ? {
                                onDragOver: (e: React.DragEvent) => {
                                  e.preventDefault();
                                  if (
                                    dragOverCell?.roomId !== room.id ||
                                    dragOverCell?.row !== r ||
                                    dragOverCell?.col !== c
                                  ) {
                                    setDragOverCell({
                                      roomId: room.id,
                                      row: r,
                                      col: c,
                                    });
                                  }
                                },
                                onDragLeave: () => {
                                  if (
                                    dragOverCell?.roomId === room.id &&
                                    dragOverCell?.row === r &&
                                    dragOverCell?.col === c
                                  ) {
                                    setDragOverCell(null);
                                  }
                                },
                                onDrop: (e: React.DragEvent) => {
                                  e.preventDefault();
                                  setDragOverCell(null);
                                  const palette =
                                    draggingPaletteType ||
                                    (e.dataTransfer.getData(
                                      "application/studyspace-palette"
                                    ) as LayoutCellType | "");
                                  if (palette && onDropPaletteCell) {
                                    onDropPaletteCell(room.id, r, c, palette);
                                  } else if (
                                    dragSource &&
                                    dragSource.roomId === room.id &&
                                    onMoveOrSwapCell
                                  ) {
                                    onMoveOrSwapCell(
                                      dragSource.row,
                                      dragSource.col,
                                      r,
                                      c,
                                      room.id
                                    );
                                  }
                                  setDragSource(null);
                                },
                                onClick: () => {
                                  if (activeBrush === "MOVE" && onTapMoveCell) {
                                    onTapMoveCell(room.id, r, c);
                                  } else if (
                                    activeBrush !== "MOVE" &&
                                    activeBrush !== "INSPECT" &&
                                    activeBrush !== "SET_RESERVED" &&
                                    activeBrush !== "SET_ROTATIONAL" &&
                                    onCellClickEdit
                                  ) {
                                    onCellClickEdit(r, c, room.id);
                                  }
                                },
                              }
                            : {};

                          const isMoveSelected =
                            canEditThisRoom &&
                            moveSourceCell?.roomId === room.id &&
                            moveSourceCell.row === r &&
                            moveSourceCell.col === c;

                          if (!cell || cell.cellType === "AISLE") {
                            return (
                              <div
                                key={`${r}-${c}`}
                                {...dropHandlers}
                                aria-hidden={!canEditThisRoom}
                                className={`w-8 h-8 rounded-seat flex items-center justify-center transition-colors ${
                                  canEditThisRoom
                                    ? `border border-dashed cursor-pointer ${
                                        isDropTarget
                                          ? "border-accent bg-accent-soft"
                                          : activeBrush === "MOVE" && moveSourceCell
                                          ? "border-accent/60 bg-accent-soft/30 hover:border-accent hover:bg-accent-soft"
                                          : "border-line hover:border-accent hover:bg-accent-soft/60"
                                      }`
                                    : ""
                                }`}
                              />
                            );
                          }

                          if (cell.cellType !== "SEAT") {
                            return (
                              <div
                                key={`${r}-${c}`}
                                draggable={canEditThisRoom}
                                onDragStart={() =>
                                  setDragSource({
                                    roomId: room.id,
                                    row: r,
                                    col: c,
                                  })
                                }
                                onDragEnd={() => {
                                  setDragSource(null);
                                  setDragOverCell(null);
                                }}
                                {...dropHandlers}
                                onClick={(e) => {
                                  if (
                                    canEditThisRoom &&
                                    activeBrush === "MOVE" &&
                                    onTapMoveCell
                                  ) {
                                    e.stopPropagation();
                                    onTapMoveCell(room.id, r, c);
                                  } else if (
                                    canEditThisRoom &&
                                    cell.cellType === "DOOR" &&
                                    (activeBrush === "INSPECT" ||
                                      activeBrush === "DOOR") &&
                                    onRotateDoorCell
                                  ) {
                                    e.stopPropagation();
                                    onRotateDoorCell(room.id, r, c);
                                  } else if (dropHandlers.onClick) {
                                    dropHandlers.onClick();
                                  }
                                }}
                                className={`${
                                  canEditThisRoom
                                    ? "cursor-pointer lg:cursor-grab lg:active:cursor-grabbing"
                                    : ""
                                } ${
                                  isMoveSelected
                                    ? "ring-2 ring-accent rounded-seat bg-accent-soft"
                                    : isDropTarget
                                    ? "ring-2 ring-accent rounded-control"
                                    : ""
                                }`}
                              >
                                {renderLandmark(cell.cellType, cell.label)}
                              </div>
                            );
                          }

                          const seat = cell.seatId
                            ? seatMap.get(cell.seatId)
                            : undefined;
                          if (!seat) {
                            return (
                              <div
                                key={`${r}-${c}`}
                                {...dropHandlers}
                                className="w-8 h-8"
                              />
                            );
                          }

                          if (!isEditing && !filteredSeatIds.has(seat.id)) {
                            return (
                              <div
                                key={seat.id}
                                aria-hidden="true"
                                className="w-8 h-8 rounded-seat"
                              />
                            );
                          }

                          if (isEditing) {
                            const isTypeBrush =
                              activeBrush === "SET_RESERVED" ||
                              activeBrush === "SET_ROTATIONAL";
                            const isFlexible = seat.type === "ROTATIONAL";
                            return (
                              <Button
                                key={seat.id}
                                type="button"
                                variant="ghost"
                                size="icon"
                                draggable={canEditThisRoom}
                                onDragStart={() =>
                                  setDragSource({
                                    roomId: room.id,
                                    row: r,
                                    col: c,
                                  })
                                }
                                onDragEnd={() => {
                                  setDragSource(null);
                                  setDragOverCell(null);
                                }}
                                {...dropHandlers}
                                onClick={(e) => {
                                  if (
                                    canEditThisRoom &&
                                    activeBrush === "MOVE" &&
                                    onTapMoveCell
                                  ) {
                                    e.stopPropagation();
                                    onTapMoveCell(room.id, r, c);
                                  } else if (
                                    canEditThisRoom &&
                                    isTypeBrush &&
                                    onQuickSetSeatType
                                  ) {
                                    e.stopPropagation();
                                    onQuickSetSeatType(
                                      seat,
                                      activeBrush === "SET_ROTATIONAL"
                                        ? "ROTATIONAL"
                                        : "RESERVED"
                                    );
                                  } else if (
                                    canEditThisRoom &&
                                    activeBrush === "INSPECT" &&
                                    onEditSeatMeta
                                  ) {
                                    e.stopPropagation();
                                    onEditSeatMeta(seat);
                                  } else if (dropHandlers.onClick) {
                                    dropHandlers.onClick();
                                  }
                                }}
                                title={
                                  isTypeBrush
                                    ? `${seat.seatCode} | Tap to set as ${
                                        activeBrush === "SET_ROTATIONAL"
                                          ? "Rotational"
                                          : "Reserved"
                                      }`
                                    : activeBrush === "MOVE"
                                    ? `${seat.seatCode} | Tap to select & move or drag`
                                    : `${seat.seatCode} (${seat.type}) | Tap to edit`
                                }
                                aria-label={`Seat ${seat.seatCode}, ${seat.type}`}
                                className={`!min-w-8 !min-h-8 !w-8 !h-8 !p-0 !rounded-seat border-[1.5px] !font-mono !text-caption !font-semibold tabular-nums select-none ${
                                  isFlexible ? "border-dashed" : "border-solid"
                                } ${
                                  canEditThisRoom
                                    ? "cursor-pointer hover:ring-2 hover:ring-accent/60"
                                    : ""
                                } ${
                                  isMoveSelected
                                    ? "!border-accent !bg-accent !text-on-accent ring-2 ring-accent/40"
                                    : isDropTarget
                                    ? "!border-accent !bg-accent-soft !text-fg ring-2 ring-accent"
                                    : "!bg-surface !border-line-strong !text-fg hover:!border-accent hover:!bg-accent-soft"
                                }`}
                              >
                                {formatCompactSeatNumber(seat.seatCode)}
                              </Button>
                            );
                          }

                          return (
                            <SeatCard
                              key={seat.id}
                              seat={seat}
                              isSelected={seat.id === selectedSeatId}
                              multiShiftSummary={multiShiftSummaryMap.get(seat.id)}
                              onClick={onSelectSeat}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {/* Labeled Append Row / Column Controls (Replaces ambiguous bare floating + circles) */}
                {isEditing && isActiveRoom && (onAddRow || onAddCol) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 pl-6 sm:pl-7">
                    {onAddRow && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onAddRow(room.id)}
                        aria-label="Add row"
                        className="!min-h-8 !px-2.5 !text-caption whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 text-accent" />
                        <span>Add row</span>
                      </Button>
                    )}
                    {onAddCol && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onAddCol(room.id)}
                        aria-label="Add column"
                        className="!min-h-8 !px-2.5 !text-caption whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 text-accent" />
                        <span>Add col</span>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </ElasticSeatCanvas>
  );
}

/**
 * Placeholder grid shown while `/api/seats/layout` or context hydration settles so the UI
 * never flashes a derived single-room fallback layout before saved rooms arrive.
 */
export function SeatMapSkeleton({
  rooms = 2,
  containedCanvas = false,
  className = "",
}: {
  rooms?: number;
  containedCanvas?: boolean;
  className?: string;
}) {
  const roomCount = Math.max(1, rooms);
  return (
    <div
      data-testid="seat-map-skeleton"
      role="status"
      aria-label="Loading seat map"
      className={`${
        containedCanvas
          ? "rounded-card border border-line bg-page px-4 sm:px-6"
          : "-mx-4 sm:-mx-6 lg:-mx-8 bg-page border-t border-line px-4 sm:px-8"
      } py-6 space-y-8 animate-pulse overflow-hidden ${className}`.trim()}
    >
      {Array.from({ length: roomCount }, (_, roomIdx) => (
        <section key={roomIdx} className="space-y-3">
          <div className="flex items-center justify-center gap-2 pb-2 border-b border-line">
            <div className="h-3.5 w-32 bg-sunken rounded-control" />
            <div className="h-5 w-20 bg-sunken rounded-full" />
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-w-md mx-auto">
            {Array.from({ length: 18 }, (_, idx) => (
              <div
                key={idx}
                className="h-9 bg-sunken rounded-seat border border-line/60"
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
