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
} from "@/types";
import { SeatCard, formatCompactSeatNumber } from "./SeatCard";
import { ElasticSeatCanvas } from "./ElasticSeatCanvas";
import { SeatStatusFilterType } from "./SeatFilterBar";
import { Button } from "@/components/ui/Button";
import {
  deriveDefaultRoomLayoutFromSeats,
  formatZoneLabel,
} from "@/lib/domain/seat-layout";

export type SeatEditBrush =
  | "MOVE"
  | "SET_DEDICATED"
  | "SET_FLEXIBLE"
  | LayoutCellType
  | "CLEAR";

interface SeatGridProps {
  floor: number;
  seats: Seat[];
  layout?: RoomLayout;
  layouts?: RoomLayout[];
  statusFilter: SeatStatusFilterType;
  roomFilter?: string;
  typeFilter?: "ALL" | SeatingType;
  zoneFilter?: "ALL" | SeatZone;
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

  const matchesFilters = (s: Seat): boolean => {
    if (statusFilter === "AVAILABLE" && s.status !== "AVAILABLE") return false;
    if (statusFilter === "OCCUPIED" && s.status !== "OCCUPIED") return false;
    if (statusFilter === "EXPIRING" && s.status !== "EXPIRING") return false;
    if (statusFilter === "MAINTENANCE" && s.status !== "BLOCKED") return false;
    if (typeFilter !== "ALL" && s.type !== typeFilter) return false;
    if (zoneFilter !== "ALL" && s.zone !== zoneFilter) return false;
    return true;
  };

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
          No seats match &apos;{statusFilter}&apos;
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
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {isActiveRoom && onRenameRoom ? (
                      <input
                        type="text"
                        aria-label={`Section name for ${room.name}`}
                        value={room.name}
                        onChange={(e) => onRenameRoom(room.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="Section / Hall name"
                        className="h-9 px-2.5 rounded-control border border-line-strong bg-surface text-caption font-semibold text-fg focus:outline-hidden focus:border-accent w-36 sm:w-48 max-w-full"
                      />
                    ) : (
                      <span className="text-caption font-semibold text-fg whitespace-nowrap">
                        {room.name}
                      </span>
                    )}

                    {isActiveRoom && onChangeRoomZone ? (
                      <input
                        type="text"
                        aria-label={`Study zone for ${room.name}`}
                        value={formatZoneLabel(roomZone)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onChangeRoomZone(room.id, e.target.value)
                        }
                        placeholder="Zone (e.g. Silent Wing)"
                        className="h-9 px-2.5 rounded-control border border-line-strong bg-sunken text-caption font-medium text-fg focus:outline-hidden focus:border-accent w-32 sm:w-40 max-w-full"
                      />
                    ) : (
                      <span className="text-overline font-medium px-2 py-0.5 rounded-full bg-sunken text-fg-2">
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

              {/* Heatmap Grid with Google Sheets Hover (+) Row/Col Indicators & Auto-Expand Edge Drop Zones */}
              <div className="inline-flex flex-col gap-2">
                {/* Google Sheets Column Hover (+) Bar (Customize Mode) */}
                {isEditing && isActiveRoom && (
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className="w-5 shrink-0" />
                    <div
                      className="grid gap-2"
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
                              className="!w-5 !h-5 !min-h-5 !p-0 !rounded-full opacity-100 lg:opacity-0 lg:group-hover/col:opacity-100 focus:opacity-100 transition-opacity"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                    {onAddCol && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onAddCol(room.id)}
                        title="Add column at end"
                        aria-label="Add column"
                        className="!w-6 !h-6 !min-h-6 !p-0 !rounded-full !border !border-dashed !border-accent !text-accent hover:!bg-accent-soft opacity-70 hover:opacity-100 transition-opacity"
                      >
                        <Plus className="w-3 h-3" />
                      </Button>
                    )}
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
                      {/* View Mode: Row Alphabet | Customize Mode: Google Sheets Hover (+) Row Indicator */}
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
                          className="group/row w-5 h-8 flex items-center justify-center shrink-0"
                        >
                          {onInsertRow && (
                            <Button
                              type="button"
                              variant="primary"
                              size="icon"
                              onClick={() => onInsertRow(room.id, r)}
                              title={`Insert row before Row ${r + 1}`}
                              aria-label={`Insert row at ${r + 1}`}
                              className="!w-5 !h-5 !min-h-5 !p-0 !rounded-full opacity-100 lg:opacity-0 lg:group-hover/row:opacity-100 focus:opacity-100 transition-opacity"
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
                                  if (
                                    activeBrush !== "MOVE" &&
                                    activeBrush !== "SET_DEDICATED" &&
                                    activeBrush !== "SET_FLEXIBLE" &&
                                    onCellClickEdit
                                  ) {
                                    onCellClickEdit(r, c, room.id);
                                  }
                                },
                              }
                            : {};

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
                                    cell.cellType === "DOOR" &&
                                    (activeBrush === "MOVE" ||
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
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  isDropTarget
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
                              activeBrush === "SET_DEDICATED" ||
                              activeBrush === "SET_FLEXIBLE";
                            const isFlexible = seat.type === "FLEXIBLE";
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
                                    isTypeBrush &&
                                    onQuickSetSeatType
                                  ) {
                                    e.stopPropagation();
                                    onQuickSetSeatType(
                                      seat,
                                      activeBrush === "SET_FLEXIBLE"
                                        ? "FLEXIBLE"
                                        : "DEDICATED"
                                    );
                                  } else if (
                                    canEditThisRoom &&
                                    activeBrush === "MOVE" &&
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
                                    ? `${seat.seatCode} | Click to set as ${
                                        activeBrush === "SET_FLEXIBLE"
                                          ? "FLEXIBLE"
                                          : "DEDICATED"
                                      }`
                                    : `${seat.seatCode} (${seat.type}) | Drag to move or click to edit`
                                }
                                aria-label={`Seat ${seat.seatCode}, ${seat.type}`}
                                className={`!min-w-8 !min-h-8 !w-8 !h-8 !p-0 !rounded-seat border-[1.5px] !font-mono !text-caption !font-semibold tabular-nums select-none ${
                                  isFlexible ? "border-dashed" : "border-solid"
                                } ${
                                  canEditThisRoom && isTypeBrush
                                    ? "cursor-pointer hover:ring-2 hover:ring-accent"
                                    : canEditThisRoom && activeBrush === "MOVE"
                                    ? "cursor-pointer hover:ring-2 hover:ring-accent/60"
                                    : canEditThisRoom
                                    ? "cursor-pointer"
                                    : ""
                                } ${
                                  isDropTarget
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
                              onClick={onSelectSeat}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {/* Google Sheets Append Row (+) Indicator at Bottom (Customize Mode) */}
                {isEditing && isActiveRoom && onAddRow && (
                  <div className="flex items-center gap-2 sm:gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onAddRow(room.id)}
                      title="Add row at bottom"
                      aria-label="Add row"
                      className="!w-6 !h-6 !min-h-6 !p-0 !rounded-full !border !border-dashed !border-accent !text-accent hover:!bg-accent-soft opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <Plus className="w-3 h-3" />
                    </Button>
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
