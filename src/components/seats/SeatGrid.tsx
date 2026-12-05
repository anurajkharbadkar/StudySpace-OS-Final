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
import type {
  LayoutCellType,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { SeatCard } from "./SeatCard";
import { ElasticSeatCanvas } from "./ElasticSeatCanvas";
import { SeatStatusFilterType } from "./SeatFilterBar";
import {
  deriveDefaultRoomLayoutFromSeats,
  ZONE_LABELS,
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
  onDeleteRoom?: (roomId: string) => void;
  onAddRow?: (roomId: string) => void;
  onRemoveRow?: (roomId: string) => void;
  onAddCol?: (roomId: string) => void;
  onRemoveCol?: (roomId: string) => void;
  activeBrush?: SeatEditBrush;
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
  onDeleteRoom,
  onAddRow,
  onRemoveRow,
  onAddCol,
  onRemoveCol,
  activeBrush = "MOVE",
  onMoveOrSwapCell,
  onCellClickEdit,
  onEditSeatMeta,
  onQuickSetSeatType,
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
  const vacantInScope = scopedSeats.filter(
    (s) => s.status === "AVAILABLE"
  ).length;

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
        <Columns3 className="w-3.5 h-3.5 text-[#64748B]" />
      );

    return (
      <div className="h-[46px] rounded-lg border border-dashed border-[#CBD5E1] bg-slate-50 flex items-center justify-center gap-1 px-1.5 text-[11px] font-medium text-[#475569] select-none">
        {icon}
        <span className="truncate">{label || cellType}</span>
      </div>
    );
  };

  const canvasHeaderLeft = (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-bold text-[#0D2137] dark:text-slate-100">
        Floor {floor}
      </span>
      {zoneCounts.size > 0 ? (
        Array.from(zoneCounts.entries()).map(([zoneKey, count]) => (
          <span
            key={zoneKey}
            className="text-xs text-[#64748B] dark:text-slate-400 font-medium"
          >
            {ZONE_LABELS[zoneKey as keyof typeof ZONE_LABELS] ?? zoneKey} ({count})
          </span>
        ))
      ) : (
        <span className="text-xs text-[#64748B] dark:text-slate-400 font-medium">
          {floor === 1 ? "Silent Study Hall" : "Reading Room"}
        </span>
      )}
    </div>
  );

  const legendFooterLeft = (
    <>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-[#22C55E] bg-white inline-block" />
        Vacant
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-[#16A34A] bg-[#16A34A] inline-block" />
        Selected
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-[#E2E8F0] bg-[#E2E8F0] inline-block" />
        Occupied
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-[#F59E0B] bg-[#FEF3C7] inline-block" />
        Expiring
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-[#CBD5E1] bg-[#F1F5F9] inline-block" />
        Blocked / Not Available
      </span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
        <span className="w-3.5 h-3.5 rounded-[3px] border border-dashed border-[#22C55E] bg-white inline-block" />
        FLEXIBLE
      </span>
    </>
  );

  const minimalCountFooterRight = isEditing ? (
    <span>{activeSeats.length} desks on floor</span>
  ) : (
    <span>
      {vacantInScope} / {scopedSeats.length} Vacant
    </span>
  );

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
      headerLeft={canvasHeaderLeft}
      footerLeft={legendFooterLeft}
      footerRight={minimalCountFooterRight}
      fitTriggerKey={`${floor}-${floorRooms.length}-${roomFilter}-${isEditing ? "edit" : "view"}`}
    >
      <div
        data-testid="seat-grid"
        className={`flex flex-col items-start gap-7 ${
          isEditing ? "[--seat-w:58px]" : "[--seat-w:32px]"
        }`}
      >
        {floorRooms.map((room) => {
          const isActiveRoom = !activeRoomId || activeRoomId === room.id;
          const displayRows = Math.max(1, room.rows);
          const displayCols = Math.max(1, room.cols);
          const cellMap = new Map(
            room.cells.map((c) => [`${c.row}:${c.col}`, c])
          );

          return (
            <section
              key={room.id}
              data-testid={`room-block-${room.id}`}
              onClick={() => {
                if (isEditing && onSelectRoom && !isActiveRoom) {
                  onSelectRoom(room.id);
                }
              }}
              className={
                isEditing
                  ? `rounded-2xl border bg-white/95 p-3.5 sm:p-4 transition-colors space-y-3 ${
                      isActiveRoom
                        ? "border-[#00A896] ring-2 ring-[#00A896]/15"
                        : "border-[#E2E8F0] opacity-85 hover:opacity-100 cursor-pointer"
                    }`
                  : "w-full space-y-3"
              }
            >
              {/* Section Divider Header (Clean Centered Label + Hairline Rule in View Mode) */}
              {!isEditing ? (
                <div className="w-full pb-2 border-b border-[#E2E8F0] text-center">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                    {room.name}
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
                  <div className="flex items-center gap-2 min-w-0">
                    {isActiveRoom && onRenameRoom ? (
                      <input
                        type="text"
                        aria-label={`Room name for ${room.name}`}
                        value={room.name}
                        onChange={(e) => onRenameRoom(room.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-bold text-[#0D2137] focus:outline-hidden focus:border-[#00A896] w-48 sm:w-60"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#0D2137] whitespace-nowrap">
                        {room.name}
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

              {/* Heatmap Grid */}
              <div className="inline-flex flex-col gap-1.5">
                {Array.from({ length: displayRows }, (_, r) => {
                  const rowLabel = String.fromCharCode(65 + (r % 26));
                  return (
                    <div key={r} className="flex items-center gap-4 sm:gap-6">
                      <div className="w-4 text-left text-xs font-medium text-[#64748B] select-none shrink-0">
                        {rowLabel}
                      </div>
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
                                className={`${
                                  isEditing ? "h-[46px]" : "w-8 h-8"
                                } rounded-[4px] flex items-center justify-center transition-colors ${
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
                                className={`${
                                  canEditThisRoom
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  isDropTarget
                                    ? "ring-2 ring-[#00A896] rounded-lg"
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
                                className="h-[46px]"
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
                            return (
                              <div
                                key={seat.id}
                                draggable={canEditThisRoom && activeBrush === "MOVE"}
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
                                  } else if (dropHandlers.onClick) {
                                    dropHandlers.onClick();
                                  }
                                }}
                                title={
                                  isTypeBrush
                                    ? `Click to set ${seat.seatCode} as ${
                                        activeBrush === "SET_FLEXIBLE"
                                          ? "FLEXIBLE"
                                          : "DEDICATED"
                                      }`
                                    : "Drag to move seat or click pencil to edit"
                                }
                                className={`relative h-[46px] rounded-lg border px-1.5 py-1 flex flex-col justify-between select-none transition-all ${
                                  seat.type === "FLEXIBLE"
                                    ? "border-dashed"
                                    : "border-solid"
                                } ${
                                  canEditThisRoom && isTypeBrush
                                    ? "cursor-pointer hover:ring-2 hover:ring-[#00A896]"
                                    : canEditThisRoom
                                    ? "cursor-grab active:cursor-grabbing"
                                    : ""
                                } ${
                                  isDropTarget
                                    ? "border-[#00A896] bg-[#E6F7F5] ring-2 ring-[#00A896]"
                                    : seat.type === "FLEXIBLE"
                                    ? "bg-sky-50/70 text-sky-900 border-sky-400"
                                    : "bg-white text-[#0D2137] border-[#CBD5E1] hover:border-[#00A896]"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-mono text-[11px] font-bold truncate">
                                    {seat.seatCode}
                                  </span>
                                  {canEditThisRoom &&
                                  onEditSeatMeta &&
                                  activeBrush === "MOVE" ? (
                                    <button
                                      type="button"
                                      aria-label={`Edit properties for ${seat.seatCode}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onEditSeatMeta(seat);
                                      }}
                                      className="w-5 h-5 -mr-0.5 rounded flex items-center justify-center text-[#64748B] hover:text-[#00A896] hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <GripVertical className="w-3 h-3 opacity-40 shrink-0" />
                                  )}
                                </div>
                                <span className="text-[10px] font-mono font-semibold opacity-75 truncate leading-none">
                                  {seat.type}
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
