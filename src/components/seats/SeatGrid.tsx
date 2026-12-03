"use client";

import React, { useState } from "react";
import {
  DoorOpen,
  Monitor,
  Columns3,
  Lock,
  GripVertical,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import type { LayoutCellType, RoomLayout, Seat } from "@/types";
import { SeatCard } from "./SeatCard";
import { ElasticSeatCanvas } from "./ElasticSeatCanvas";
import { SeatStatusFilterType } from "./SeatFilterBar";
import {
  deriveDefaultRoomLayoutFromSeats,
  ZONE_LABELS,
} from "@/lib/domain/seat-layout";

interface SeatGridProps {
  floor: number;
  seats: Seat[];
  layout?: RoomLayout;
  layouts?: RoomLayout[];
  statusFilter: SeatStatusFilterType;
  selectedSeatId?: string;
  onSelectSeat: (seat: Seat) => void;
  isEditing?: boolean;
  activeRoomId?: string;
  onSelectRoom?: (roomId: string) => void;
  onRenameRoom?: (roomId: string, name: string) => void;
  onDeleteRoom?: (roomId: string) => void;
  onAddRow?: (roomId: string) => void;
  onRemoveRow?: (roomId: string) => void;
  onAddCol?: (roomId: string) => void;
  onRemoveCol?: (roomId: string) => void;
  activeBrush?: "MOVE" | LayoutCellType | "CLEAR";
  onMoveOrSwapCell?: (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
    roomId: string
  ) => void;
  onCellClickEdit?: (row: number, col: number, roomId: string) => void;
}

export function SeatGrid({
  floor,
  seats,
  layout,
  layouts,
  statusFilter,
  selectedSeatId,
  onSelectSeat,
  isEditing = false,
  activeRoomId,
  onSelectRoom,
  onRenameRoom,
  onDeleteRoom,
  onAddRow,
  onRemoveRow,
  onAddCol,
  onRemoveCol,
  activeBrush = "MOVE",
  onMoveOrSwapCell,
  onCellClickEdit,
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

  const filteredSeatIds = new Set(
    activeSeats
      .filter((s) => {
        if (statusFilter === "ALL") return true;
        if (statusFilter === "AVAILABLE") return s.status === "AVAILABLE";
        if (statusFilter === "OCCUPIED") return s.status === "OCCUPIED";
        if (statusFilter === "EXPIRING") return s.status === "EXPIRING";
        if (statusFilter === "MAINTENANCE") return s.status === "BLOCKED";
        return true;
      })
      .map((s) => s.id)
  );

  const floorRooms: RoomLayout[] =
    layouts && layouts.length > 0
      ? layouts
      : [
          layout ??
            deriveDefaultRoomLayoutFromSeats(
              activeSeats,
              floor,
              activeSeats[0]?.tenantId || "tenant-apex"
            ),
        ];

  const seatMap = new Map(activeSeats.map((s) => [s.id, s]));

  const zoneCounts = new Map<string, number>();
  for (const s of activeSeats) {
    if (s.zone) {
      zoneCounts.set(s.zone, (zoneCounts.get(s.zone) ?? 0) + 1);
    }
  }

  const renderLandmark = (cellType: string, label?: string) => {
    const icon =
      cellType === "DOOR" ? (
        <DoorOpen className="w-3.5 h-3.5 text-emerald-700" />
      ) : cellType === "RECEPTION" ? (
        <Monitor className="w-3.5 h-3.5 text-blue-700" />
      ) : cellType === "LOCKER_BANK" ? (
        <Lock className="w-3.5 h-3.5 text-amber-700" />
      ) : (
        <Columns3 className="w-3.5 h-3.5 text-slate-500" />
      );

    return (
      <div className="h-[60px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-0.5 px-1.5 text-[10px] font-semibold text-slate-600 select-none">
        {icon}
        <span className="truncate max-w-full">{label || cellType}</span>
      </div>
    );
  };

  const canvasHeaderLeft = (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-bold text-[#0D2137]">
          Floor {floor} Canvas
        </span>
        {zoneCounts.size > 0 ? (
          Array.from(zoneCounts.entries()).map(([zoneKey, count]) => (
            <span
              key={zoneKey}
              className="text-xs text-slate-500 font-medium"
            >
              {ZONE_LABELS[zoneKey as keyof typeof ZONE_LABELS] ?? zoneKey} ({count})
            </span>
          ))
        ) : (
          <span className="text-xs text-slate-500 font-medium">
            {floor === 1 ? "Silent Study Hall" : "Reading Room"}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Available
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#00A896]" />
          Occupied
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          Expiring
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-red-500" />
          Blocked
        </span>
      </div>
    </div>
  );

  if (!isEditing && filteredSeatIds.size === 0 && activeSeats.length > 0) {
    return (
      <div className="w-full bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-2xs space-y-4">
        {canvasHeaderLeft}
        <div className="p-10 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-1.5">
          <p className="font-bold text-slate-700 text-sm">
            No seats match &apos;{statusFilter}&apos;
          </p>
          <p className="text-xs text-slate-500">
            Try selecting another filter or floor.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ElasticSeatCanvas
      disabledPan={isEditing}
      headerLeft={canvasHeaderLeft}
      fitTriggerKey={`${floor}-${floorRooms.length}-${isEditing ? "edit" : "view"}`}
    >
      <div
        data-testid="seat-grid"
        className="flex flex-wrap items-start gap-6 [--seat-w:72px] sm:[--seat-w:78px]"
      >
        {floorRooms.map((room) => {
          const isActiveRoom = !activeRoomId || activeRoomId === room.id;
          const displayRows = Math.max(1, room.rows);
          const displayCols = Math.max(1, room.cols);
          const cellMap = new Map(
            room.cells.map((c) => [`${c.row}:${c.col}`, c])
          );
          const roomSeatCount = room.cells.filter(
            (c) => c.cellType === "SEAT" && c.seatId && seatMap.has(c.seatId)
          ).length;

          return (
            <section
              key={room.id}
              data-testid={`room-block-${room.id}`}
              onClick={() => {
                if (isEditing && onSelectRoom && !isActiveRoom) {
                  onSelectRoom(room.id);
                }
              }}
              className={`rounded-2xl border bg-white/95 p-3.5 sm:p-4 shadow-2xs transition-all space-y-3 ${
                isEditing && isActiveRoom
                  ? "border-[#00A896] ring-2 ring-[#00A896]/15"
                  : isEditing
                  ? "border-slate-200 opacity-85 hover:opacity-100 cursor-pointer"
                  : "border-[#E2E8F0]"
              }`}
            >
              {/* Room Header Bar (Architectural Room Zone + Inline Row/Col Controls) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  {isEditing && isActiveRoom && onRenameRoom ? (
                    <input
                      type="text"
                      aria-label={`Room name for ${room.name}`}
                      value={room.name}
                      onChange={(e) => onRenameRoom(room.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0D2137] focus:outline-hidden focus:border-[#00A896] w-52 sm:w-64"
                    />
                  ) : (
                    <span className="text-xs font-bold text-[#0D2137] whitespace-nowrap">
                      {room.name}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono tabular-nums font-semibold text-slate-600 whitespace-nowrap">
                    {roomSeatCount} seats
                  </span>
                </div>

                {isEditing && isActiveRoom && (
                  <div
                    className="flex flex-wrap items-center gap-2 text-[11px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onAddRow && onRemoveRow && (
                      <div className="inline-flex items-center gap-1 bg-slate-50 border border-[#E2E8F0] rounded-lg px-1.5 py-0.5">
                        <span className="text-slate-500 font-semibold px-1">Rows</span>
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
                        <span className="text-slate-500 font-semibold px-1">Cols</span>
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

              {/* Room Grid Cells */}
              <div className="inline-flex flex-col gap-2">
                {Array.from({ length: displayRows }, (_, r) => {
                  const rowLabel = String.fromCharCode(65 + (r % 26));
                  return (
                    <div key={r} className="flex items-center gap-2">
                      <div className="w-5 text-center font-mono text-xs font-bold text-slate-400 select-none shrink-0">
                        {rowLabel}
                      </div>
                      <div
                        className="grid gap-2"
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
                                    setDragOverCell({ roomId: room.id, row: r, col: c });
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
                                  if (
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
                                  if (activeBrush !== "MOVE" && onCellClickEdit) {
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
                                className={`h-[60px] rounded-xl flex items-center justify-center transition-colors ${
                                  canEditThisRoom
                                    ? `border border-dashed cursor-pointer ${
                                        isDropTarget
                                          ? "border-[#00A896] bg-[#E6F7F5]"
                                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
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
                                  setDragSource({ roomId: room.id, row: r, col: c })
                                }
                                onDragEnd={() => {
                                  setDragSource(null);
                                  setDragOverCell(null);
                                }}
                                {...dropHandlers}
                                className={`${
                                  canEditThisRoom
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${isDropTarget ? "ring-2 ring-[#00A896] rounded-xl" : ""}`}
                              >
                                {renderLandmark(cell.cellType, cell.label)}
                              </div>
                            );
                          }

                          const seat = cell.seatId ? seatMap.get(cell.seatId) : undefined;
                          if (!seat) {
                            return (
                              <div
                                key={`${r}-${c}`}
                                {...dropHandlers}
                                className="h-[60px]"
                              />
                            );
                          }

                          if (!isEditing && !filteredSeatIds.has(seat.id)) {
                            return (
                              <div
                                key={seat.id}
                                aria-hidden="true"
                                className="h-[60px] rounded-xl border border-dashed border-slate-200 bg-slate-50/40"
                              />
                            );
                          }

                          if (isEditing) {
                            return (
                              <div
                                key={seat.id}
                                draggable={canEditThisRoom}
                                onDragStart={() =>
                                  setDragSource({ roomId: room.id, row: r, col: c })
                                }
                                onDragEnd={() => {
                                  setDragSource(null);
                                  setDragOverCell(null);
                                }}
                                {...dropHandlers}
                                title="Drag to move seat"
                                className={`relative h-[60px] rounded-xl border px-2 py-1.5 flex flex-col justify-between select-none transition-all ${
                                  canEditThisRoom
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  isDropTarget
                                    ? "border-[#00A896] bg-[#E6F7F5] ring-2 ring-[#00A896]"
                                    : seat.status === "OCCUPIED"
                                      ? "bg-[#E6F7F5] text-[#006B60] border-[#99E2D8]"
                                      : "bg-white text-[#0D2137] border-emerald-300 hover:border-[#00A896]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-[11px] font-bold whitespace-nowrap">
                                    {seat.seatCode}
                                  </span>
                                  <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                                </div>
                                <span className="text-[9px] uppercase opacity-70 whitespace-nowrap truncate">
                                  {seat.status === "OCCUPIED"
                                    ? "Occupied"
                                    : seat.type === "FLEXIBLE"
                                      ? "Float"
                                      : "Fixed"}
                                </span>
                              </div>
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
              </div>
            </section>
          );
        })}
      </div>
    </ElasticSeatCanvas>
  );
}
