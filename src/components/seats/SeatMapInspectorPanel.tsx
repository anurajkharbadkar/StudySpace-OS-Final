"use client";

import React from "react";
import {
  Lock,
  Minus,
  Move,
  Plus,
  Trash2,
  Wand2,
} from "lucide-react";
import type { RoomLayout, Seat, SeatZone } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { TextField } from "@/components/ui/Field";
import { formatZoneLabel } from "@/lib/domain/seat-layout";
import type { SeatEditBrush } from "./SeatGrid";

export const INSPECTOR_ZONE_OPTIONS = [
  { value: "AC_SILENT", label: "AC Silent Zone" },
  { value: "NON_AC", label: "Non-AC General" },
  { value: "PREMIUM_CUBICLE", label: "Premium Cubicles" },
  { value: "DISCUSSION", label: "Discussion Zone" },
  { value: "WOMEN_ONLY", label: "Women-Only Zone" },
];

export interface SeatMapInspectorPanelProps {
  floor: number;
  draftLayouts: RoomLayout[];
  activeRoom: RoomLayout | null;
  floorSeats: Seat[];
  activeBrush: SeatEditBrush;
  moveSourceCell: { roomId: string; row: number; col: number } | null;
  isSavingLayout: boolean;
  onSelectRoom: (roomId: string) => void;
  onAddRoom: () => void;
  onDeleteRoom: (roomId: string) => void;
  onRenameRoom: (roomId: string, name: string) => void;
  onChangeRoomZone: (roomId: string, zone: SeatZone) => void;
  onAddRow: (roomId: string) => void;
  onRemoveRow: (roomId: string) => void;
  onAddCol: (roomId: string) => void;
  onRemoveCol: (roomId: string) => void;
  onOpenGenerateGrid: (roomId: string) => void;
  onCancelMove: () => void;
}

const TOOL_HINTS: Partial<Record<SeatEditBrush, string>> = {
  INSPECT: "Tap any seat to inspect, rename type, or mark for move. Tap a Door to rotate.",
  MOVE: "Tap a seat, door, or desk, then tap where to move or swap it (drag also works on desktop).",
  SET_RESERVED: "Tap any seat on the grid to mark it Reserved (solid border).",
  SET_ROTATIONAL: "Tap any seat on the grid to mark it Rotational (dashed border).",
  SEAT: "Tap any empty slot on the grid to add a new seat.",
  DOOR: "Tap an empty slot to place a Door, or tap an existing Door to rotate it.",
  RECEPTION: "Tap an empty slot on the grid to place a front desk marker.",
  AISLE: "Tap any empty slot to mark an aisle space.",
  CLEAR: "Tap any unoccupied seat, door, or desk to delete it from the grid.",
};

/**
 * Synced inspector panel used both in the desktop sidebar and mobile sheet
 * while customizing an existing multi-floor seat map.
 */
export function SeatMapInspectorPanel({
  floor,
  draftLayouts,
  activeRoom,
  floorSeats,
  activeBrush,
  moveSourceCell,
  isSavingLayout,
  onSelectRoom,
  onAddRoom,
  onDeleteRoom,
  onRenameRoom,
  onChangeRoomZone,
  onAddRow,
  onRemoveRow,
  onAddCol,
  onRemoveCol,
  onOpenGenerateGrid,
  onCancelMove,
}: SeatMapInspectorPanelProps) {
  const getRoomSeatStats = (room: RoomLayout) => {
    const ids = new Set(
      room.cells
        .filter((c) => c.cellType === "SEAT" && c.seatId)
        .map((c) => c.seatId!)
    );
    const roomSeats = floorSeats.filter((s) => ids.has(s.id));
    const occupiedCount = roomSeats.filter(
      (s) => s.status === "OCCUPIED" || s.status === "EXPIRING"
    ).length;
    return { seatCount: ids.size, occupiedCount };
  };

  const activeStats = activeRoom
    ? getRoomSeatStats(activeRoom)
    : { seatCount: 0, occupiedCount: 0 };
  const activeZone = activeRoom?.zone || "AC_SILENT";

  return (
    <div className="space-y-4 text-secondary">
      {/* Rooms on Current Floor */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
            Floor {floor} Rooms ({draftLayouts.length})
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={isSavingLayout}
            onClick={onAddRoom}
            className="!px-0 !min-h-8 text-accent font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Room</span>
          </Button>
        </div>

        <div className="space-y-1.5">
          {draftLayouts.map((room) => {
            const isSelected = activeRoom?.id === room.id;
            const stats = getRoomSeatStats(room);
            return (
              <div
                key={room.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectRoom(room.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectRoom(room.id);
                  }
                }}
                className={`w-full px-3 py-2.5 rounded-control border text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? "border-accent bg-accent-soft/50"
                    : "border-line bg-surface hover:bg-sunken/60"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg truncate">
                    {room.name}
                  </p>
                  <p className="text-caption text-fg-3 tabular-nums">
                    {stats.seatCount} {stats.seatCount === 1 ? "seat" : "seats"} ({room.rows}×{room.cols} grid)
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {stats.occupiedCount > 0 && (
                    <Badge variant="expiring">
                      <Lock className="w-3 h-3" />
                      <span>{stats.occupiedCount}</span>
                    </Badge>
                  )}
                  {draftLayouts.length > 1 && stats.occupiedCount === 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isSavingLayout}
                      aria-label={`Delete room ${room.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteRoom(room.id);
                      }}
                      className="!w-8 !h-8 !min-h-8 text-fg-3 hover:text-bad"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Room Properties */}
      {activeRoom && (
        <div className="pt-3 border-t border-line space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
              Room Settings
            </span>
            <span className="text-caption font-semibold text-fg-2 tabular-nums">
              {activeStats.seatCount} seats
            </span>
          </div>

          <TextField
            id={`inspector-room-name-${activeRoom.id}`}
            label="Room Name"
            value={activeRoom.name}
            onChange={(e) => onRenameRoom(activeRoom.id, e.target.value)}
            placeholder="Main Study Hall"
          />

          <div className="space-y-1.5">
            <label
              htmlFor={`inspector-room-zone-${activeRoom.id}`}
              className="block text-secondary font-medium text-ink-2"
            >
              Zone
            </label>
            <SelectDropdown
              id={`inspector-room-zone-${activeRoom.id}`}
              fullWidth
              value={activeZone}
              onChange={(e) =>
                onChangeRoomZone(activeRoom.id, e.target.value as SeatZone)
              }
            >
              {INSPECTOR_ZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {!INSPECTOR_ZONE_OPTIONS.some((opt) => opt.value === activeZone) && (
                <option value={activeZone}>{formatZoneLabel(activeZone)}</option>
              )}
            </SelectDropdown>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 rounded-control border border-line bg-sunken/50 space-y-1.5">
              <span className="block text-caption font-medium text-fg-3">
                Rows
              </span>
              <div className="flex items-center justify-between gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove row from ${activeRoom.name}`}
                  onClick={() => onRemoveRow(activeRoom.id)}
                  className="!w-9 !h-9 !min-h-9 !bg-surface !border !border-line"
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span className="text-sm font-semibold tabular-nums text-fg">
                  {activeRoom.rows}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Add row to ${activeRoom.name}`}
                  onClick={() => onAddRow(activeRoom.id)}
                  className="!w-9 !h-9 !min-h-9 !bg-surface !border !border-line !text-accent"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="p-2.5 rounded-control border border-line bg-sunken/50 space-y-1.5">
              <span className="block text-caption font-medium text-fg-3">
                Grid Columns
              </span>
              <div className="flex items-center justify-between gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove column from ${activeRoom.name}`}
                  onClick={() => onRemoveCol(activeRoom.id)}
                  className="!w-9 !h-9 !min-h-9 !bg-surface !border !border-line"
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <span className="text-sm font-semibold tabular-nums text-fg">
                  {activeRoom.cols}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Add column to ${activeRoom.name}`}
                  onClick={() => onAddCol(activeRoom.id)}
                  className="!w-9 !h-9 !min-h-9 !bg-surface !border !border-line !text-accent"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => onOpenGenerateGrid(activeRoom.id)}
            className="w-full justify-center"
          >
            <Wand2 className="w-4 h-4 text-accent" />
            <span>Generate / Reset Grid</span>
          </Button>
        </div>
      )}

      {/* Active Tool Guidance & Touch Move Status */}
      <div className="pt-3 border-t border-line space-y-2">
        {activeBrush === "MOVE" && moveSourceCell ? (
          <div className="p-3 rounded-control bg-accent-soft border border-accent/30 flex items-center justify-between gap-2 text-caption">
            <span className="font-medium text-fg">
              Item selected — tap destination cell on the grid
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancelMove}
              className="!min-h-8 !px-2 !text-accent shrink-0"
            >
              Cancel
            </Button>
          </div>
        ) : (
          <p className="text-caption text-fg-3 leading-relaxed">
            <Move className="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5 text-accent" />
            {TOOL_HINTS[activeBrush] ?? TOOL_HINTS.INSPECT}
          </p>
        )}
      </div>
    </div>
  );
}
