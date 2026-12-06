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
          className="w-8 h-8 rounded-[5px] flex items-center justify-center select-none hover:bg-slate-100/80 transition-colors"
          title={`Door (${clock} o'clock) | Click to rotate, drag to move`}
        >
          <svg
            viewBox="0 0 32 32"
            style={{ transform: `rotate(${deg}deg)` }}
            className="w-7 h-7 overflow-visible transition-transform duration-200"
            aria-label={`Door at ${clock} o'clock`}
          >
            {/* Subtle low-curvature architectural door arc */}
            <path
              d="M 3 8 Q 16 11.5 29 8"
              fill="none"
              stroke="#64748B"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M 6 12 Q 16 14.5 26 12"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1.3"
              strokeDasharray="2.5 2.5"
              strokeLinecap="round"
            />
            <text
              x="16"
              y="24"
              textAnchor="middle"
              fill="#64748B"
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
        className="w-8 h-8 rounded-[5px] border border-dashed border-[#CBD5E1] bg-slate-50 flex items-center justify-center text-[#475569] select-none"
        title={label || "Desk"}
      >
        <Monitor className="w-3.5 h-3.5 text-blue-700" />
      </div>
    );
  };

  if (!isEditing && filteredSeatIds.size === 0 && activeSeats.length > 0) {
    return (
      <div className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-6 text-center space-y-1.5">
        <p className="font-semibold text-[#0D2137] dark:text-slate-100 text-sm">
          No seats match &apos;{statusFilter}&apos;
        </p>
        <p className="text-xs text-[#64748B] dark:text-slate-400">
          Try adjusting your filters or selecting another floor.
        </p>
      </div>
    );
  }

  return (
    <ElasticSeatCanvas
      disabledPan={isEditing}
      fitTriggerKey={`${floor}-${floorRooms.length}-${roomFilter}-${isEditing ? "edit" : "view"}`}
    >
      {zoneCounts.size === 0 && (
        <p className="text-center text-[11px] font-medium text-[#94A3B8] mb-3">
          {floor === 1 ? "Silent Study Hall" : "Reading Room"}
        </p>
      )}
      <div
        data-testid="seat-grid"
        className="flex flex-col items-start gap-7 [--seat-w:32px]"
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
                <div className="w-full pb-2 border-b border-[#E2E8F0] dark:border-slate-800 text-center flex items-center justify-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-300">
                    {room.name}
                  </span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] dark:bg-slate-800 text-[#475569] dark:text-slate-300">
                    {formatZoneLabel(roomZone)}
                  </span>
                </div>
              ) : (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${
                    isActiveRoom ? "border-[#00A896]/50" : "border-[#E2E8F0]"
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
                        className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold text-[#0D2137] focus:outline-hidden focus:border-[#00A896] w-36 sm:w-48 max-w-full"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#0D2137] whitespace-nowrap">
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
                        className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[11px] font-semibold text-[#0D2137] focus:outline-hidden focus:border-[#00A896] w-32 sm:w-40 max-w-full"
                      />
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569]">
                        {formatZoneLabel(roomZone)}
                      </span>
                    )}
                  </div>

                {isEditing && isActiveRoom && (
                  <div
                    className="flex flex-wrap items-center gap-2 text-[11px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onAddRow && onRemoveRow && (
                      <div className="inline-flex items-center gap-1 bg-slate-50 border border-[#E2E8F0] rounded-lg px-1.5 py-0.5">
                        <span className="text-slate-500 font-semibold px-1">
                          Rows
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove row from ${room.name}`}
                          onClick={() => onRemoveRow(room.id)}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-white text-slate-700 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono tabular-nums font-bold text-[#0D2137] min-w-[18px] text-center">
                          {displayRows}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add row to ${room.name}`}
                          onClick={() => onAddRow(room.id)}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-white text-[#00A896] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {onAddCol && onRemoveCol && (
                      <div className="inline-flex items-center gap-1 bg-slate-50 border border-[#E2E8F0] rounded-lg px-1.5 py-0.5">
                        <span className="text-slate-500 font-semibold px-1">
                          Cols
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove column from ${room.name}`}
                          onClick={() => onRemoveCol(room.id)}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-white text-slate-700 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono tabular-nums font-bold text-[#0D2137] min-w-[18px] text-center">
                          {displayCols}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add column to ${room.name}`}
                          onClick={() => onAddCol(room.id)}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-white text-[#00A896] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    {floorRooms.length > 1 && onDeleteRoom && (
                      <button
                        type="button"
                        aria-label={`Delete room ${room.name}`}
                        onClick={() => onDeleteRoom(room.id)}
                        className="w-8 h-8 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center cursor-pointer"
                        title="Delete room"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Heatmap Grid with Google Sheets Hover (+) Row/Col Indicators & Auto-Expand Edge Drop Zones */}
              <div className="inline-flex flex-col gap-1.5">
                {/* Google Sheets Column Hover (+) Bar (Customize Mode) */}
                {isEditing && isActiveRoom && (
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div className="w-5 shrink-0" />
                    <div
                      className="grid gap-1.5"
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
                            <button
                              type="button"
                              onClick={() => onInsertCol(room.id, c)}
                              title={`Insert column before Col ${c + 1}`}
                              aria-label={`Insert column at ${c + 1}`}
                              className="w-4 h-4 rounded-full bg-[#00A896] text-white flex items-center justify-center opacity-0 group-hover/col:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-xs"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {onAddCol && (
                      <button
                        type="button"
                        onClick={() => onAddCol(room.id)}
                        title="Add column at end"
                        aria-label="Add column"
                        className="w-5 h-5 rounded-full border border-dashed border-[#00A896] text-[#00A896] hover:bg-[#E6F7F5] flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {Array.from({ length: displayRows }, (_, r) => {
                  const rowLabel = String.fromCharCode(65 + (r % 26));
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
                        isEditing ? "gap-2 sm:gap-3" : "gap-4 sm:gap-6"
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
                            <button
                              type="button"
                              onClick={() => onInsertRow(room.id, r)}
                              title={`Insert row before Row ${r + 1}`}
                              aria-label={`Insert row at ${r + 1}`}
                              className="w-4 h-4 rounded-full bg-[#00A896] text-white flex items-center justify-center opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shadow-xs"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="w-4 text-left text-xs font-medium text-[#64748B] select-none shrink-0">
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
                                className={`w-8 h-8 rounded-[5px] flex items-center justify-center transition-colors ${
                                  canEditThisRoom
                                    ? `border border-dashed cursor-pointer ${
                                        isDropTarget
                                          ? "border-[#00A896] bg-[#E6F7F5]"
                                          : "border-slate-200 hover:border-[#00A896] hover:bg-teal-50/40"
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
                                    ? "ring-2 ring-[#00A896] rounded-[5px]"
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
                                className="w-8 h-8 rounded-[4px]"
                              />
                            );
                          }

                          if (isEditing) {
                            const isTypeBrush =
                              activeBrush === "SET_DEDICATED" ||
                              activeBrush === "SET_FLEXIBLE";
                            const isFlexible = seat.type === "FLEXIBLE";
                            return (
                              <button
                                key={seat.id}
                                type="button"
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
                                className={`w-8 h-8 rounded-[5px] border flex items-center justify-center font-mono text-xs font-medium tabular-nums select-none transition-all ${
                                  isFlexible ? "border-dashed" : "border-solid"
                                } ${
                                  canEditThisRoom && isTypeBrush
                                    ? "cursor-pointer hover:ring-2 hover:ring-[#00A896]"
                                    : canEditThisRoom && activeBrush === "MOVE"
                                    ? "cursor-pointer hover:ring-2 hover:ring-[#00A896]/60"
                                    : canEditThisRoom
                                    ? "cursor-pointer"
                                    : ""
                                } ${
                                  isDropTarget
                                    ? "border-[#00A896] bg-[#E6F7F5] text-[#0D2137] ring-2 ring-[#00A896]"
                                    : "bg-white border-[#22C55E] text-[#16A34A] hover:bg-[#F0FDF4]"
                                }`}
                              >
                                {formatCompactSeatNumber(seat.seatCode)}
                              </button>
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
                    <button
                      type="button"
                      onClick={() => onAddRow(room.id)}
                      title="Add row at bottom"
                      aria-label="Add row"
                      className="w-5 h-5 rounded-full border border-dashed border-[#00A896] text-[#00A896] hover:bg-[#E6F7F5] flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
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
