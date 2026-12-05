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
  Pencil,
} from "lucide-react";
import type { LayoutCellType, RoomLayout, Seat } from "@/types";
import { SeatCard } from "./SeatCard";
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
  searchQuery?: string;
  liveCheckedInStudentIds?: Set<string>;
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
  onEditSeatMeta?: (seat: Seat) => void;
}

export function SeatGrid({
  floor,
  seats,
  layout,
  layouts,
  statusFilter,
  searchQuery = "",
  liveCheckedInStudentIds,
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
  onEditSeatMeta,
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
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const statusMatches = (s: Seat): boolean => {
    if (statusFilter === "ALL") return true;
    if (statusFilter === "AVAILABLE") return s.status === "AVAILABLE";
    if (statusFilter === "OCCUPIED") return s.status === "OCCUPIED";
    if (statusFilter === "EXPIRING") return s.status === "EXPIRING";
    if (statusFilter === "MAINTENANCE") return s.status === "BLOCKED";
    return true;
  };

  const queryMatches = (s: Seat): boolean => {
    if (!normalizedQuery) return true;
    return (
      s.seatCode.toLowerCase().includes(normalizedQuery) ||
      (s.currentStudentName?.toLowerCase().includes(normalizedQuery) ?? false) ||
      (s.currentStudentPhone?.includes(normalizedQuery) ?? false)
    );
  };

  const filteredSeatIds = new Set(
    activeSeats.filter(statusMatches).map((s) => s.id)
  );

  const floorRooms: RoomLayout[] =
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
        <DoorOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
      ) : cellType === "RECEPTION" ? (
        <Monitor className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
      ) : cellType === "LOCKER_BANK" ? (
        <Lock className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
      ) : (
        <Columns3 className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400" />
      );

    return (
      <div className="h-[68px] rounded-xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/60 flex flex-col items-center justify-center gap-1 px-1.5 text-[11px] font-medium text-[#475569] dark:text-slate-300 select-none">
        {icon}
        <span className="truncate max-w-full">{label || cellType}</span>
      </div>
    );
  };

  if (!isEditing && filteredSeatIds.size === 0 && activeSeats.length > 0) {
    return (
      <div className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 p-8 text-center space-y-1.5">
        <p className="font-semibold text-[#0D2137] dark:text-slate-100 text-sm">
          No seats match &apos;{statusFilter}&apos;
        </p>
        <p className="text-xs text-[#64748B] dark:text-slate-400">
          Try selecting another filter, shift, or floor.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="seat-grid" className="space-y-5">
      {/* Subtle floor zone metadata & legend strip directly on page canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E7279] dark:text-slate-400">
        <div className="flex items-center gap-2 flex-wrap">
          {zoneCounts.size > 0 ? (
            Array.from(zoneCounts.entries()).map(([zoneKey, count]) => (
              <span
                key={zoneKey}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 text-xs font-medium text-[#0D2137] dark:text-slate-200"
              >
                <span>{ZONE_LABELS[zoneKey as keyof typeof ZONE_LABELS] ?? zoneKey}</span>
                <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                  {count}
                </span>
              </span>
            ))
          ) : (
            <span className="text-xs font-medium text-[#5E7279] dark:text-slate-400">
              {floor === 1 ? "Silent Study Hall" : "Reading Room"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            Vacant
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#00A896]" />
            Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Expiring
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
            Blocked
          </span>
        </div>
      </div>

      {/* Room Cards (Single surface level, zero nested canvas boxes) */}
      <div className="space-y-5">
        {floorRooms.map((room) => {
          const isActiveRoom = !activeRoomId || activeRoomId === room.id;
          const displayRows = Math.max(1, room.rows);
          const displayCols = Math.max(1, room.cols);
          const cellMap = new Map(
            room.cells.map((c) => [`${c.row}:${c.col}`, c])
          );

          const roomSeats = room.cells
            .map((c) => (c.cellType === "SEAT" && c.seatId ? seatMap.get(c.seatId) : undefined))
            .filter((s): s is Seat => Boolean(s));
          const roomSeatCount = roomSeats.length;
          const roomOccupiedCount = roomSeats.filter(
            (s) => s.status === "OCCUPIED" || s.status === "EXPIRING"
          ).length;
          const occupancyPct =
            roomSeatCount > 0
              ? Math.round((roomOccupiedCount / roomSeatCount) * 100)
              : 0;

          return (
            <section
              key={room.id}
              data-testid={`room-block-${room.id}`}
              onClick={() => {
                if (isEditing && onSelectRoom && !isActiveRoom) {
                  onSelectRoom(room.id);
                }
              }}
              className={`-mx-4 sm:mx-0 bg-white dark:bg-slate-900 border-y sm:border sm:rounded-2xl transition-colors overflow-hidden ${
                isEditing && isActiveRoom
                  ? "border-[#00A896] ring-2 ring-[#00A896]/15"
                  : isEditing
                  ? "border-[#E2E8F0] dark:border-slate-800 opacity-85 hover:opacity-100 cursor-pointer"
                  : "border-[#E2E8F0] dark:border-slate-800"
              }`}
            >
              {/* Room Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isEditing && isActiveRoom && onRenameRoom ? (
                    <input
                      type="text"
                      aria-label={`Room name for ${room.name}`}
                      value={room.name}
                      onChange={(e) => onRenameRoom(room.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="min-h-[38px] px-2.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-bold text-[#0D2137] dark:text-slate-100 focus:outline-hidden focus:border-[#00A896] w-48 sm:w-64"
                    />
                  ) : (
                    <h2 className="text-sm font-bold text-[#0D2137] dark:text-slate-100 truncate">
                      {room.name}
                    </h2>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] dark:bg-slate-800 text-xs font-mono tabular-nums font-medium text-[#475569] dark:text-slate-300 whitespace-nowrap">
                    {roomOccupiedCount}/{roomSeatCount} filled
                  </span>
                </div>

                {!isEditing ? (
                  <div className="flex items-center gap-2.5">
                    <div
                      className="hidden sm:block w-24 h-1.5 rounded-full bg-[#F1F5F9] dark:bg-slate-800 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-[#00A896] transition-all duration-300"
                        style={{ width: `${occupancyPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#5E7279] dark:text-slate-400">
                      {occupancyPct}%
                    </span>
                  </div>
                ) : (
                  isActiveRoom && (
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {onAddRow && onRemoveRow && (
                        <div className="inline-flex items-center gap-1 bg-[#F8FAFC] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded-lg px-1.5 py-0.5">
                          <span className="text-[#64748B] dark:text-slate-400 font-semibold px-1">
                            Rows
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove row from ${room.name}`}
                            onClick={() => onRemoveRow(room.id)}
                            className="w-8 h-8 rounded flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 text-[#0D2137] dark:text-slate-200 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums font-bold text-[#0D2137] dark:text-slate-100 min-w-[18px] text-center">
                            {displayRows}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add row to ${room.name}`}
                            onClick={() => onAddRow(room.id)}
                            className="w-8 h-8 rounded flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 text-[#00A896] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {onAddCol && onRemoveCol && (
                        <div className="inline-flex items-center gap-1 bg-[#F8FAFC] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded-lg px-1.5 py-0.5">
                          <span className="text-[#64748B] dark:text-slate-400 font-semibold px-1">
                            Cols
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove column from ${room.name}`}
                            onClick={() => onRemoveCol(room.id)}
                            className="w-8 h-8 rounded flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 text-[#0D2137] dark:text-slate-200 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums font-bold text-[#0D2137] dark:text-slate-100 min-w-[18px] text-center">
                            {displayCols}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add column to ${room.name}`}
                            onClick={() => onAddCol(room.id)}
                            className="w-8 h-8 rounded flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 text-[#00A896] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}

                      {floorRooms.length > 1 && onDeleteRoom && (
                        <button
                          type="button"
                          aria-label={`Delete room ${room.name}`}
                          onClick={() => onDeleteRoom(room.id)}
                          className="w-9 h-9 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center cursor-pointer"
                          title="Delete room"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>

              {/* Architectural Desk Matrix (Contained Horizontal Scroll on Wide Layouts) */}
              <div className="p-4 sm:p-5 overflow-x-auto scroll-x">
                <div className="inline-flex flex-col gap-2.5 min-w-max">
                  {Array.from({ length: displayRows }, (_, r) => {
                    const rowLabel = String.fromCharCode(65 + (r % 26));
                    return (
                      <div key={r} className="flex items-center gap-2.5">
                        <div className="w-5 text-center font-mono text-xs font-bold text-[#94A3B8] select-none shrink-0">
                          {rowLabel}
                        </div>
                        <div
                          className="grid gap-2.5"
                          style={{
                            gridTemplateColumns: `repeat(${displayCols}, minmax(76px, 92px))`,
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
                                  className={`h-[68px] rounded-xl flex items-center justify-center transition-colors ${
                                    canEditThisRoom
                                      ? `border border-dashed cursor-pointer ${
                                          isDropTarget
                                            ? "border-[#00A896] bg-[#E6F7F5]"
                                            : "border-[#CBD5E1] hover:border-[#00A896]/60 hover:bg-[#F8FAFC]"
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
                                  className="h-[68px]"
                                />
                              );
                            }

                            if (!isEditing && !filteredSeatIds.has(seat.id)) {
                              return (
                                <div
                                  key={seat.id}
                                  aria-hidden="true"
                                  className="h-[68px] rounded-xl border border-dashed border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC]/60 dark:bg-slate-800/30"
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
                                  className={`relative h-[68px] rounded-xl border px-2.5 py-2 flex flex-col justify-between select-none transition-all ${
                                    canEditThisRoom
                                      ? "cursor-grab active:cursor-grabbing"
                                      : ""
                                  } ${
                                    isDropTarget
                                      ? "border-[#00A896] bg-[#E6F7F5] ring-2 ring-[#00A896]"
                                      : seat.status === "OCCUPIED"
                                      ? "bg-[#E6F7F5] text-[#006B60] border-[#99E2D8]"
                                      : "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-100 border-[#CBD5E1] hover:border-[#00A896]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono text-xs font-bold whitespace-nowrap truncate">
                                      {seat.seatCode}
                                    </span>
                                    {canEditThisRoom && onEditSeatMeta && activeBrush === "MOVE" ? (
                                      <button
                                        type="button"
                                        aria-label={`Edit properties for ${seat.seatCode}`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onEditSeatMeta(seat);
                                        }}
                                        className="w-6 h-6 -mr-1 rounded flex items-center justify-center text-[#64748B] hover:text-[#00A896] hover:bg-[#F1F5F9] cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                    ) : (
                                      <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[#64748B] whitespace-nowrap truncate">
                                    {seat.zone
                                      ? ZONE_LABELS[seat.zone].split(" ")[0]
                                      : seat.type === "FLEXIBLE"
                                      ? "Flexible"
                                      : "Dedicated"}
                                  </span>
                                </div>
                              );
                            }

                            const isLiveCheckedIn = Boolean(
                              seat.currentStudentId &&
                                liveCheckedInStudentIds?.has(seat.currentStudentId)
                            );

                            return (
                              <SeatCard
                                key={seat.id}
                                seat={seat}
                                isSelected={seat.id === selectedSeatId}
                                isLiveCheckedIn={isLiveCheckedIn}
                                isDimmed={normalizedQuery.length > 0 && !queryMatches(seat)}
                                onClick={onSelectSeat}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
