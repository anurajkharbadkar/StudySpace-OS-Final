"use client";

import React, { useState } from "react";
import { DoorOpen, Monitor, Columns3, Lock, GripVertical } from "lucide-react";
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
  statusFilter: SeatStatusFilterType;
  selectedSeatId?: string;
  onSelectSeat: (seat: Seat) => void;
  isEditing?: boolean;
  activeBrush?: "MOVE" | LayoutCellType | "CLEAR";
  onMoveOrSwapCell?: (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number
  ) => void;
  onCellClickEdit?: (row: number, col: number) => void;
}

export function SeatGrid({
  floor,
  seats,
  layout,
  statusFilter,
  selectedSeatId,
  onSelectSeat,
  isEditing = false,
  activeBrush = "MOVE",
  onMoveOrSwapCell,
  onCellClickEdit,
}: SeatGridProps) {
  const [dragSource, setDragSource] = useState<{ row: number; col: number } | null>(
    null
  );
  const [dragOverCell, setDragOverCell] = useState<{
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

  const baseLayout =
    layout ??
    deriveDefaultRoomLayoutFromSeats(
      activeSeats,
      floor,
      activeSeats[0]?.tenantId || "tenant-apex"
    );

  // In edit mode, give a slightly roomier canvas so seats can be dragged into open spaces
  const displayRows = isEditing ? Math.max(baseLayout.rows, 8) : baseLayout.rows;
  const displayCols = isEditing ? Math.max(baseLayout.cols, 12) : baseLayout.cols;

  const seatMap = new Map(activeSeats.map((s) => [s.id, s]));
  const cellMap = new Map(
    baseLayout.cells.map((c) => [`${c.row}:${c.col}`, c])
  );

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
      <div className="min-h-[56px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-0.5 px-1.5 text-[10px] font-semibold text-slate-600 select-none">
        {icon}
        <span className="truncate max-w-full">{label || cellType}</span>
      </div>
    );
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-hidden bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-2xs space-y-4">
      {/* Minimal Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-[#0D2137]">{baseLayout.name}</span>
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

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#00A896]" />
            Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Expiring
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500" />
            Blocked
          </span>
        </div>
      </div>

      <p className="sm:hidden text-xs text-slate-500">Swipe sideways to see all seats</p>

      {/* Grid or Empty State */}
      {!isEditing && filteredSeatIds.size === 0 ? (
        <div className="p-10 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 space-y-1.5">
          <p className="font-bold text-slate-700 text-sm">
            No seats match &apos;{statusFilter}&apos;
          </p>
          <p className="text-xs text-slate-500">
            Try selecting another filter or floor.
          </p>
        </div>
      ) : (
        <ElasticSeatCanvas disabledPan={isEditing}>
          <div
            data-testid="seat-grid"
            className="w-full max-w-full"
          >
            <div className="inline-flex flex-col gap-2 min-w-max">
            {Array.from({ length: displayRows }, (_, r) => {
              const rowLabel = String.fromCharCode(65 + (r % 26));
              return (
                <div key={r} className="flex items-center gap-2">
                  <div className="w-6 text-center font-mono text-xs font-bold text-slate-400 select-none shrink-0">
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
                      const isDropTarget =
                        isEditing &&
                        dragOverCell?.row === r &&
                        dragOverCell?.col === c;

                      const dropHandlers = isEditing
                        ? {
                            onDragOver: (e: React.DragEvent) => {
                              e.preventDefault();
                              if (
                                dragOverCell?.row !== r ||
                                dragOverCell?.col !== c
                              ) {
                                setDragOverCell({ row: r, col: c });
                              }
                            },
                            onDragLeave: () => {
                              if (
                                dragOverCell?.row === r &&
                                dragOverCell?.col === c
                              ) {
                                setDragOverCell(null);
                              }
                            },
                            onDrop: (e: React.DragEvent) => {
                              e.preventDefault();
                              setDragOverCell(null);
                              if (dragSource && onMoveOrSwapCell) {
                                onMoveOrSwapCell(
                                  dragSource.row,
                                  dragSource.col,
                                  r,
                                  c
                                );
                              }
                              setDragSource(null);
                            },
                            onClick: () => {
                              if (activeBrush !== "MOVE" && onCellClickEdit) {
                                onCellClickEdit(r, c);
                              }
                            },
                          }
                        : {};

                      // Empty / Aisle cell
                      if (!cell || cell.cellType === "AISLE") {
                        return (
                          <div
                            key={`${r}-${c}`}
                            {...dropHandlers}
                            aria-hidden={!isEditing}
                            className={`min-h-[56px] rounded-xl flex items-center justify-center transition-colors ${
                              isEditing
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

                      // Landmark cell
                      if (cell.cellType !== "SEAT") {
                        return (
                          <div
                            key={`${r}-${c}`}
                            draggable={isEditing}
                            onDragStart={() => setDragSource({ row: r, col: c })}
                            onDragEnd={() => {
                              setDragSource(null);
                              setDragOverCell(null);
                            }}
                            {...dropHandlers}
                            className={`${
                              isEditing ? "cursor-grab active:cursor-grabbing" : ""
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
                            className="min-h-[56px]"
                          />
                        );
                      }

                      if (!isEditing && !filteredSeatIds.has(seat.id)) {
                        return (
                          <div
                            key={seat.id}
                            aria-hidden="true"
                            className="min-h-[56px] rounded-xl border border-dashed border-slate-200 bg-slate-50/40"
                          />
                        );
                      }

                      if (isEditing) {
                        return (
                          <div
                            key={seat.id}
                            draggable
                            onDragStart={() => setDragSource({ row: r, col: c })}
                            onDragEnd={() => {
                              setDragSource(null);
                              setDragOverCell(null);
                            }}
                            {...dropHandlers}
                            title="Drag to move seat anywhere"
                            className={`relative min-h-[56px] rounded-xl border px-2 py-1.5 flex flex-col justify-between cursor-grab active:cursor-grabbing select-none transition-all ${
                              isDropTarget
                                ? "border-[#00A896] bg-[#E6F7F5] ring-2 ring-[#00A896]"
                                : seat.status === "OCCUPIED"
                                  ? "bg-[#E6F7F5] text-[#006B60] border-[#99E2D8]"
                                  : "bg-white text-[#0D2137] border-emerald-300 hover:border-[#00A896]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono text-[11px] font-bold">
                                {seat.seatCode}
                              </span>
                              <GripVertical className="w-3 h-3 opacity-50" />
                            </div>
                            <span className="text-[9px] uppercase opacity-70">
                              {seat.status === "OCCUPIED" ? "Occupied" : seat.type === "FLEXIBLE" ? "Float" : "Fixed"}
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
          </div>
        </ElasticSeatCanvas>
      )}
    </div>
  );
}
