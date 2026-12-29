"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Armchair,
  CheckSquare,
  DoorOpen,
  Layers,
  Monitor,
  Move,
  Plus,
  SlidersHorizontal,
  Trash2,
  Wand2,
} from "lucide-react";
import type {
  LayoutCellType,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { fieldControlClasses } from "@/components/ui/Field";
import { SeatGrid, type SeatEditBrush } from "@/components/seats/SeatGrid";
import { SeatMapInspectorPanel } from "@/components/seats/SeatMapInspectorPanel";
import {
  deriveDefaultRoomLayoutFromSeats,
  deriveRoomSeatAssignments,
  deriveSeatCodeFromRowCol,
  formatZoneLabel,
  generateRoomLayoutByRange,
} from "@/lib/domain/seat-layout";

export type SeatMetaUpdate = {
  id: string;
  seatCode?: string;
  rowLabel?: string;
  rowIndex?: number;
  colIndex?: number;
  zone?: SeatZone;
  type?: SeatingType;
  isActive?: boolean;
};

export interface SeatMapCustomizerState {
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  selectedFloor: number;
  deskCount: number;
}

export interface SeatMapCustomizerActions {
  cancel: () => void;
  save: (options?: { stayInEditMode?: boolean; nextFloor?: number }) => Promise<boolean>;
}

export interface SeatMapCustomizerProps {
  tenantId: string;
  branchId: string;
  currentRole: string;
  layouts: RoomLayout[];
  seats: Seat[];
  floors?: number[];
  selectedFloor?: number;
  onSelectedFloorChange?: (floor: number) => void;
  mapSeatForDisplay?: (seat: Seat) => Seat;
  maxSeats?: number;
  planName?: string;
  otherBranchesSeatCount?: number;
  embedded?: boolean;
  statusFilter?: "ALL" | "AVAILABLE" | "OCCUPIED" | "EXPIRING" | "MAINTENANCE";
  roomFilter?: string;
  typeFilter?: "ALL" | SeatingType;
  zoneFilter?: "ALL" | SeatZone;
  selectedSeatId?: string;
  onSelectSeat?: (seat: Seat) => void;
  initialOpenMobileInspector?: boolean;
  actionsRef?: React.MutableRefObject<SeatMapCustomizerActions | null>;
  onStateChange?: (state: SeatMapCustomizerState) => void;
  onRefreshLayouts: () => Promise<void>;
  onClose: () => void;
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

type ToolOption = {
  id: SeatEditBrush;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ACTION_TOOLS: ToolOption[] = [
  { id: "MOVE", label: "Move", icon: Move },
  { id: "CLEAR", label: "Delete", icon: Trash2 },
  { id: "SET_RESERVED", label: "Reserved", icon: CheckSquare },
  { id: "SET_ROTATIONAL", label: "Rotational", icon: Layers },
];

const PLACE_TOOLS: ToolOption[] = [
  { id: "SEAT", label: "+ Seat", icon: Armchair },
  { id: "DOOR", label: "Door", icon: DoorOpen },
  { id: "RECEPTION", label: "Desk", icon: Monitor },
];

/**
 * Shared full-featured interactive visual floor/room/seat editor used in both
 * `/seats` (Customize Map mode) and `/setup` Step 2 (`Rooms and seats`).
 */
export function SeatMapCustomizer({
  tenantId,
  branchId,
  currentRole,
  layouts,
  seats,
  floors: externalFloors = [1],
  selectedFloor: controlledFloor,
  onSelectedFloorChange,
  mapSeatForDisplay,
  maxSeats,
  planName,
  otherBranchesSeatCount = 0,
  embedded = false,
  statusFilter = "ALL",
  roomFilter = "ALL",
  typeFilter = "ALL",
  zoneFilter = "ALL",
  selectedSeatId,
  onSelectSeat,
  initialOpenMobileInspector = false,
  actionsRef,
  onStateChange,
  onRefreshLayouts,
  onClose,
  showToast,
}: SeatMapCustomizerProps) {
  const [uncontrolledFloor, setUncontrolledFloor] = useState<number>(
    () => controlledFloor ?? layouts[0]?.floor ?? externalFloors[0] ?? 1
  );
  const selectedFloor = controlledFloor ?? uncontrolledFloor;
  const setSelectedFloor = useCallback(
    (nextFloor: number) => {
      if (controlledFloor === undefined) {
        setUncontrolledFloor(nextFloor);
      }
      onSelectedFloorChange?.(nextFloor);
    },
    [controlledFloor, onSelectedFloorChange]
  );

  const getLayoutsForFloor = useCallback(
    (targetFloor: number): RoomLayout[] => {
      const saved = layouts.filter((l) => l.floor === targetFloor);
      if (saved.length > 0) {
        return JSON.parse(JSON.stringify(saved)) as RoomLayout[];
      }
      const floorOnlySeats = seats.filter(
        (s) => s.floor === targetFloor && s.isActive !== false
      );
      const derived = deriveDefaultRoomLayoutFromSeats(
        floorOnlySeats,
        targetFloor,
        tenantId
      );
      return [branchId ? { ...derived, branchId } : derived];
    },
    [layouts, seats, tenantId, branchId]
  );

  const initialLayouts = useMemo(
    () => getLayoutsForFloor(selectedFloor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [showMobileInspector, setShowMobileInspector] = useState(
    initialOpenMobileInspector
  );
  const [draftLayouts, setDraftLayouts] = useState<RoomLayout[]>(initialLayouts);
  const initialDraftJsonRef = useRef<string>(JSON.stringify(initialLayouts));
  const [activeRoomId, setActiveRoomId] = useState<string | null>(
    () => initialLayouts[0]?.id ?? null
  );
  const [draftNewSeats, setDraftNewSeats] = useState<Seat[]>([]);
  const [draftSeatUpdates, setDraftSeatUpdates] = useState<SeatMetaUpdate[]>([]);
  const [activeBrush, setActiveBrush] = useState<SeatEditBrush>("INSPECT");
  const [moveSourceCell, setMoveSourceCell] = useState<{
    roomId: string;
    row: number;
    col: number;
  } | null>(null);
  const [draggingPaletteType, setDraggingPaletteType] =
    useState<LayoutCellType | null>(null);
  const [pendingFloorSwitch, setPendingFloorSwitch] = useState<number | null>(
    null
  );
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmDeleteFloorOpen, setConfirmDeleteFloorOpen] = useState(false);

  const [editingSeatMeta, setEditingSeatMeta] = useState<Seat | null>(null);
  const [metaSeatCode, setMetaSeatCode] = useState("");
  const [metaZone, setMetaZone] = useState<SeatZone>("AC_SILENT");
  const [metaType, setMetaType] = useState<SeatingType>("RESERVED");

  const [showQuickGen, setShowQuickGen] = useState(false);
  const [genRows, setGenRows] = useState(5);
  const [genCols, setGenCols] = useState(8);
  const [genAisleAfter, setGenAisleAfter] = useState("4");
  const [genType, setGenType] = useState<SeatingType>("RESERVED");
  const [genZone, setGenZone] = useState<SeatZone>("General");
  const [genTargetRoomId, setGenTargetRoomId] = useState<string>("");

  const [isAddZoneOpen, setIsAddZoneOpen] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneRows, setNewZoneRows] = useState(4);
  const [newZoneCols, setNewZoneCols] = useState(6);
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const availableFloors = useMemo(
    () =>
      Array.from(
        new Set([
          ...externalFloors,
          ...layouts.map((l) => l.floor),
          ...seats.filter((s) => s.isActive !== false).map((s) => s.floor),
          selectedFloor,
        ])
      )
        .filter((f) => f >= 1)
        .sort((a, b) => a - b),
    [externalFloors, layouts, seats, selectedFloor]
  );

  const mergedSeats = useMemo(() => {
    const updateMap = new Map(draftSeatUpdates.map((u) => [u.id, u]));
    return [
      ...seats.map((s) => {
        const u = updateMap.get(s.id);
        return u ? { ...s, ...u } : s;
      }),
      ...draftNewSeats.map((s) => {
        const u = updateMap.get(s.id);
        return u ? { ...s, ...u } : s;
      }),
    ];
  }, [seats, draftNewSeats, draftSeatUpdates]);

  const rawFloorSeats = useMemo(
    () => mergedSeats.filter((s) => s.floor === selectedFloor && s.isActive !== false),
    [mergedSeats, selectedFloor]
  );

  const floorSeats = useMemo(
    () => (mapSeatForDisplay ? rawFloorSeats.map(mapSeatForDisplay) : rawFloorSeats),
    [rawFloorSeats, mapSeatForDisplay]
  );

  const totalDraftBranchSeats = useMemo(
    () => mergedSeats.filter((s) => s.isActive !== false).length,
    [mergedSeats]
  );
  const projectedWorkspaceSeats = otherBranchesSeatCount + totalDraftBranchSeats;
  const seatQuotaExceeded =
    typeof maxSeats === "number" &&
    maxSeats > 0 &&
    projectedWorkspaceSeats > maxSeats;

  const hasUnsavedChanges = useMemo(
    () =>
      draftNewSeats.length > 0 ||
      draftSeatUpdates.length > 0 ||
      JSON.stringify(draftLayouts) !== initialDraftJsonRef.current,
    [draftNewSeats.length, draftSeatUpdates.length, draftLayouts]
  );

  const loadDraftFloor = useCallback(
    (targetFloor: number) => {
      const cloned = getLayoutsForFloor(targetFloor);
      initialDraftJsonRef.current = JSON.stringify(cloned);
      setDraftLayouts(cloned);
      setActiveRoomId(cloned[0]?.id ?? null);
      setDraftNewSeats([]);
      setDraftSeatUpdates([]);
      setMoveSourceCell(null);
      setEditingSeatMeta(null);
    },
    [getLayoutsForFloor]
  );

  const performClose = useCallback(() => {
    setShowMobileInspector(false);
    setConfirmDiscardOpen(false);
    setPendingFloorSwitch(null);
    setConfirmDeleteFloorOpen(false);
    setMoveSourceCell(null);
    setShowQuickGen(false);
    setEditingSeatMeta(null);
    onClose();
  }, [onClose]);

  const handleCancelEdit = useCallback(() => {
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true);
      return;
    }
    performClose();
  }, [hasUnsavedChanges, performClose]);

  const handleSwitchEditFloor = (targetFloor: number) => {
    if (targetFloor === selectedFloor) return;
    if (hasUnsavedChanges) {
      setPendingFloorSwitch(targetFloor);
      return;
    }
    setSelectedFloor(targetFloor);
    loadDraftFloor(targetFloor);
  };

  const syncAutoDerivedCodesForRooms = useCallback(
    (nextRoomLayouts: RoomLayout[]) => {
      const derivedBySeatId = new Map<
        string,
        { seatCode: string; rowLabel: string; rowIndex: number; colIndex: number }
      >();
      nextRoomLayouts.forEach((room, roomIdx) => {
        const roomMap = deriveRoomSeatAssignments(room, selectedFloor, roomIdx + 1);
        roomMap.forEach((val, seatId) => derivedBySeatId.set(seatId, val));
      });

      const newSeatIdSet = new Set(draftNewSeats.map((ns) => ns.id));

      setDraftNewSeats((prev) =>
        prev.map((ns) => {
          const derived = derivedBySeatId.get(ns.id);
          return derived ? { ...ns, ...derived } : ns;
        })
      );

      setDraftSeatUpdates((prev) => {
        const nextMap = new Map<string, SeatMetaUpdate>(
          prev.map((u) => [u.id, { ...u }])
        );
        derivedBySeatId.forEach((derived, seatId) => {
          if (newSeatIdSet.has(seatId)) return;
          const existing = nextMap.get(seatId) ?? { id: seatId };
          nextMap.set(seatId, {
            ...existing,
            seatCode: derived.seatCode,
            rowLabel: derived.rowLabel,
            rowIndex: derived.rowIndex,
            colIndex: derived.colIndex,
          });
        });
        return Array.from(nextMap.values());
      });
    },
    [selectedFloor, draftNewSeats]
  );

  const handleQuickSetSeatType = (seat: Seat, nextType: SeatingType) => {
    const isNewDraftSeat = draftNewSeats.some((s) => s.id === seat.id);
    if (isNewDraftSeat) {
      setDraftNewSeats((prev) =>
        prev.map((s) => (s.id === seat.id ? { ...s, type: nextType } : s))
      );
    } else {
      setDraftSeatUpdates((prev) => {
        const existing = prev.find((u) => u.id === seat.id);
        const next: SeatMetaUpdate = {
          ...(existing ?? { id: seat.id }),
          type: nextType,
        };
        return [...prev.filter((u) => u.id !== seat.id), next];
      });
    }
  };

  const handleOpenEditSeatMeta = (seat: Seat) => {
    setEditingSeatMeta(seat);
    setMetaSeatCode(seat.seatCode);
    setMetaZone(seat.zone ?? "AC_SILENT");
    setMetaType(seat.type);
  };

  const handleApplySeatMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeatMeta) return;
    handleQuickSetSeatType(editingSeatMeta, metaType);
    setEditingSeatMeta(null);
  };

  const handleMoveOrSwapCell = (
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
    roomId: string
  ) => {
    if (fromRow === toRow && fromCol === toCol) return;

    const targetRoom = draftLayouts.find((r) => r.id === roomId);
    if (!targetRoom) return;

    const shiftRow = toRow < 0 ? 1 : 0;
    const shiftCol = toCol < 0 ? 1 : 0;
    const adjFromRow = fromRow + shiftRow;
    const adjFromCol = fromCol + shiftCol;
    const adjToRow = Math.max(0, toRow);
    const adjToCol = Math.max(0, toCol);

    const sourceCell = targetRoom.cells.find(
      (c) => c.row === fromRow && c.col === fromCol
    );
    if (!sourceCell) return;

    const destCell =
      shiftRow === 0 && shiftCol === 0
        ? targetRoom.cells.find((c) => c.row === toRow && c.col === toCol)
        : undefined;

    if (destCell) {
      if (destCell.seatId) {
        const seatObj = floorSeats.find((s) => s.id === destCell.seatId);
        if (
          seatObj &&
          (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
        ) {
          showToast(
            "Cannot replace an occupied seat. Reassign student first.",
            "warning"
          );
          return;
        }
        setDraftSeatUpdates((prev) => [
          ...prev.filter((u) => u.id !== destCell.seatId),
          { id: destCell.seatId!, isActive: false },
        ]);
        setDraftNewSeats((prev) =>
          prev.filter((ns) => ns.id !== destCell.seatId)
        );
      }

      const nextLayouts = draftLayouts.map((room) => {
        if (room.id !== roomId) return room;
        const filtered = room.cells
          .map((c) => ({
            ...c,
            row: c.row + shiftRow,
            col: c.col + shiftCol,
          }))
          .filter(
            (c) =>
              !(c.row === adjToRow && c.col === adjToCol) &&
              !(c.row === adjFromRow && c.col === adjFromCol)
          );
        return {
          ...room,
          rows: Math.max(room.rows + shiftRow, adjToRow + 1),
          cols: Math.max(room.cols + shiftCol, adjToCol + 1),
          cells: [...filtered, { ...sourceCell, row: adjToRow, col: adjToCol }],
        };
      });
      setDraftLayouts(nextLayouts);
      syncAutoDerivedCodesForRooms(nextLayouts);
      return;
    }

    const nextLayouts = draftLayouts.map((room) => {
      if (room.id !== roomId) return room;
      const nextCells = room.cells.map((c) => ({
        ...c,
        row: c.row + shiftRow,
        col: c.col + shiftCol,
      }));
      const fromIdx = nextCells.findIndex(
        (c) => c.row === adjFromRow && c.col === adjFromCol
      );
      if (fromIdx === -1) return room;

      nextCells[fromIdx] = {
        ...nextCells[fromIdx],
        row: adjToRow,
        col: adjToCol,
      };

      return {
        ...room,
        rows: Math.max(room.rows + shiftRow, adjToRow + 1),
        cols: Math.max(room.cols + shiftCol, adjToCol + 1),
        cells: nextCells,
      };
    });

    setDraftLayouts(nextLayouts);
    syncAutoDerivedCodesForRooms(nextLayouts);
  };

  const handleTapMoveCell = (roomId: string, row: number, col: number) => {
    const targetRoom = draftLayouts.find((r) => r.id === roomId);
    if (!targetRoom) return;
    const tappedCell = targetRoom.cells.find(
      (c) => c.row === row && c.col === col
    );

    if (!moveSourceCell) {
      if (!tappedCell || tappedCell.cellType === "AISLE") {
        showToast("Tap a seat, door, or desk first to move it.", "info");
        return;
      }
      setMoveSourceCell({ roomId, row, col });
      return;
    }

    if (
      moveSourceCell.roomId === roomId &&
      moveSourceCell.row === row &&
      moveSourceCell.col === col
    ) {
      setMoveSourceCell(null);
      return;
    }

    if (moveSourceCell.roomId !== roomId) {
      if (tappedCell && tappedCell.cellType !== "AISLE") {
        setMoveSourceCell({ roomId, row, col });
      } else {
        setMoveSourceCell(null);
        showToast("Move items within the same room grid.", "warning");
      }
      return;
    }

    handleMoveOrSwapCell(moveSourceCell.row, moveSourceCell.col, row, col, roomId);
    setMoveSourceCell(null);
  };

  const createDraftSeatAt = (
    targetRoom: RoomLayout,
    roomIndex: number,
    row: number,
    col: number
  ): Seat => {
    const { seatCode, rowLabel } = deriveSeatCodeFromRowCol({
      row,
      seatOrderInRow: col + 1,
      floor: selectedFloor,
      roomIndexOnFloor: roomIndex,
    });
    const firstCell = targetRoom.cells.find(
      (c) => c.cellType === "SEAT" && c.seatId
    );
    const targetZone: SeatZone =
      targetRoom.zone ??
      (firstCell?.seatId
        ? floorSeats.find((s) => s.id === firstCell.seatId)?.zone
        : undefined) ??
      "AC_SILENT";
    return {
      id: `seat-${tenantId}-f${selectedFloor}-${Date.now()}-${row}-${col}`,
      tenantId,
      ...(branchId ? { branchId } : {}),
      roomId: targetRoom.id,
      seatCode,
      floor: selectedFloor,
      zone: targetZone,
      rowIndex: row,
      colIndex: col,
      rowLabel,
      isActive: true,
      type: genType,
      status: "AVAILABLE",
    };
  };

  const handleCellClickEdit = (row: number, col: number, roomId: string) => {
    if (
      activeBrush === "INSPECT" ||
      activeBrush === "MOVE" ||
      activeBrush === "SET_RESERVED" ||
      activeBrush === "SET_ROTATIONAL"
    ) {
      return;
    }
    const targetRoom = draftLayouts.find((r) => r.id === roomId);
    if (!targetRoom) return;

    const existing = targetRoom.cells.find(
      (c) => c.row === row && c.col === col
    );

    if (activeBrush === "CLEAR") {
      if (!existing) return;
      if (existing.seatId) {
        const seatObj = floorSeats.find((s) => s.id === existing.seatId);
        if (
          seatObj &&
          (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
        ) {
          showToast(
            "Cannot remove an occupied seat. Reassign student first.",
            "warning"
          );
          return;
        }
        setDraftSeatUpdates((prev) => [
          ...prev.filter((u) => u.id !== existing.seatId),
          { id: existing.seatId!, isActive: false },
        ]);
        setDraftNewSeats((prev) => prev.filter((ns) => ns.id !== existing.seatId));
      }
      const nextLayouts = draftLayouts.map((r) =>
        r.id === roomId
          ? {
              ...r,
              cells: r.cells.filter((c) => !(c.row === row && c.col === col)),
            }
          : r
      );
      setDraftLayouts(nextLayouts);
      syncAutoDerivedCodesForRooms(nextLayouts);
      return;
    }

    if (activeBrush === "SEAT") {
      if (existing?.cellType === "SEAT") return;
      const roomIndex = Math.max(
        1,
        draftLayouts.findIndex((r) => r.id === roomId) + 1
      );
      const newSeat = createDraftSeatAt(targetRoom, roomIndex, row, col);
      const nextLayouts = draftLayouts.map((r) =>
        r.id === roomId
          ? {
              ...r,
              rows: Math.max(r.rows, row + 1),
              cols: Math.max(r.cols, col + 1),
              cells: [
                ...r.cells.filter((c) => !(c.row === row && c.col === col)),
                { row, col, cellType: "SEAT" as const, seatId: newSeat.id },
              ],
            }
          : r
      );
      setDraftNewSeats((prev) => [...prev, newSeat]);
      setDraftLayouts(nextLayouts);
      syncAutoDerivedCodesForRooms(nextLayouts);
      return;
    }

    const landmarkLabels: Record<string, string> = {
      DOOR: "6",
      RECEPTION: "Desk",
      AISLE: "Aisle",
    };

    if (existing?.seatId) {
      const seatObj = floorSeats.find((s) => s.id === existing.seatId);
      if (
        seatObj &&
        (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
      ) {
        showToast(
          "Move occupied seat before placing a landmark here.",
          "warning"
        );
        return;
      }
      setDraftSeatUpdates((prev) => [
        ...prev.filter((u) => u.id !== existing.seatId),
        { id: existing.seatId!, isActive: false },
      ]);
      setDraftNewSeats((prev) => prev.filter((ns) => ns.id !== existing.seatId));
    }

    setDraftLayouts((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? {
              ...r,
              rows: Math.max(r.rows, row + 1),
              cols: Math.max(r.cols, col + 1),
              cells: [
                ...r.cells.filter((c) => !(c.row === row && c.col === col)),
                {
                  row,
                  col,
                  cellType: activeBrush,
                  label: landmarkLabels[activeBrush] || activeBrush,
                },
              ],
            }
          : r
      )
    );
  };

  const handleDropPaletteCell = (
    roomId: string,
    rawRow: number,
    rawCol: number,
    cellType: LayoutCellType
  ) => {
    const targetRoom = draftLayouts.find((r) => r.id === roomId);
    if (!targetRoom) return;

    const shiftRow = rawRow < 0 ? 1 : 0;
    const shiftCol = rawCol < 0 ? 1 : 0;
    const row = Math.max(0, rawRow);
    const col = Math.max(0, rawCol);

    const existingCell =
      shiftRow === 0 && shiftCol === 0
        ? targetRoom.cells.find((c) => c.row === row && c.col === col)
        : undefined;
    if (existingCell?.seatId) {
      const seatObj = floorSeats.find((s) => s.id === existingCell.seatId);
      if (
        seatObj &&
        (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
      ) {
        showToast(
          "Cannot replace an occupied seat. Reassign student first.",
          "warning"
        );
        return;
      }
      setDraftSeatUpdates((prev) => [
        ...prev.filter((u) => u.id !== existingCell.seatId),
        { id: existingCell.seatId!, isActive: false },
      ]);
      setDraftNewSeats((prev) =>
        prev.filter((ns) => ns.id !== existingCell.seatId)
      );
    }

    if (cellType === "SEAT") {
      const roomIndex = Math.max(
        1,
        draftLayouts.findIndex((r) => r.id === roomId) + 1
      );
      const newSeat = createDraftSeatAt(targetRoom, roomIndex, row, col);
      const nextLayouts = draftLayouts.map((r) => {
        if (r.id !== roomId) return r;
        const shiftedCells = r.cells
          .map((c) => ({
            ...c,
            row: c.row + shiftRow,
            col: c.col + shiftCol,
          }))
          .filter((c) => !(c.row === row && c.col === col));
        return {
          ...r,
          rows: Math.max(r.rows + shiftRow, row + 1),
          cols: Math.max(r.cols + shiftCol, col + 1),
          cells: [
            ...shiftedCells,
            { row, col, cellType: "SEAT" as const, seatId: newSeat.id },
          ],
        };
      });

      setDraftNewSeats((prev) => [...prev, newSeat]);
      setDraftLayouts(nextLayouts);
      syncAutoDerivedCodesForRooms(nextLayouts);
      return;
    }

    const label = cellType === "DOOR" ? "6" : "Desk";
    const nextLayouts = draftLayouts.map((r) => {
      if (r.id !== roomId) return r;
      const shiftedCells = r.cells
        .map((c) => ({
          ...c,
          row: c.row + shiftRow,
          col: c.col + shiftCol,
        }))
        .filter((c) => !(c.row === row && c.col === col));
      return {
        ...r,
        rows: Math.max(r.rows + shiftRow, row + 1),
        cols: Math.max(r.cols + shiftCol, col + 1),
        cells: [...shiftedCells, { row, col, cellType, label }],
      };
    });

    setDraftLayouts(nextLayouts);
    if (shiftRow || shiftCol || existingCell?.seatId) {
      syncAutoDerivedCodesForRooms(nextLayouts);
    }
  };

  const handleRotateDoorCell = (roomId: string, row: number, col: number) => {
    const cycle = ["12", "3", "6", "9"];
    setDraftLayouts((prev) =>
      prev.map((r) => {
        if (r.id !== roomId) return r;
        return {
          ...r,
          cells: r.cells.map((c) => {
            if (c.row !== row || c.col !== col || c.cellType !== "DOOR") {
              return c;
            }
            const cur = cycle.includes(c.label || "") ? c.label! : "6";
            const nextLabel = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
            return { ...c, label: nextLabel };
          }),
        };
      })
    );
  };

  const handleRenameRoom = (roomId: string, name: string) => {
    setDraftLayouts((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, name } : r))
    );
  };

  const handleAddRow = (roomId: string) => {
    setDraftLayouts((prev) =>
      prev.map((r) =>
        r.id === roomId ? { ...r, rows: Math.min(26, r.rows + 1) } : r
      )
    );
  };

  const handleInsertRow = (roomId: string, atRow: number) => {
    const nextLayouts = draftLayouts.map((r) => {
      if (r.id !== roomId) return r;
      return {
        ...r,
        rows: Math.min(26, r.rows + 1),
        cells: r.cells.map((c) =>
          c.row >= atRow ? { ...c, row: c.row + 1 } : c
        ),
      };
    });
    setDraftLayouts(nextLayouts);
    syncAutoDerivedCodesForRooms(nextLayouts);
  };

  const handleRemoveRow = (roomId: string) => {
    const room = draftLayouts.find((r) => r.id === roomId);
    if (!room || room.rows <= 1) return;
    const lastRow = room.rows - 1;
    const cellsInRow = room.cells.filter((c) => c.row === lastRow);
    for (const c of cellsInRow) {
      if (c.seatId) {
        const seatObj = floorSeats.find((s) => s.id === c.seatId);
        if (
          seatObj &&
          (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
        ) {
          showToast(
            "Cannot remove row containing an occupied seat.",
            "warning"
          );
          return;
        }
      }
    }
    const removedSeatIds = cellsInRow
      .map((c) => c.seatId)
      .filter((id): id is string => Boolean(id));
    if (removedSeatIds.length > 0) {
      setDraftSeatUpdates((prev) => [
        ...prev.filter((u) => !removedSeatIds.includes(u.id)),
        ...removedSeatIds.map((id) => ({ id, isActive: false })),
      ]);
      setDraftNewSeats((prev) =>
        prev.filter((ns) => !removedSeatIds.includes(ns.id))
      );
    }
    setDraftLayouts((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? {
              ...r,
              rows: r.rows - 1,
              cells: r.cells.filter((c) => c.row < lastRow),
            }
          : r
      )
    );
  };

  const handleAddCol = (roomId: string) => {
    setDraftLayouts((prev) =>
      prev.map((r) =>
        r.id === roomId ? { ...r, cols: Math.min(30, r.cols + 1) } : r
      )
    );
  };

  const handleInsertCol = (roomId: string, atCol: number) => {
    const nextLayouts = draftLayouts.map((r) => {
      if (r.id !== roomId) return r;
      return {
        ...r,
        cols: Math.min(30, r.cols + 1),
        cells: r.cells.map((c) =>
          c.col >= atCol ? { ...c, col: c.col + 1 } : c
        ),
      };
    });
    setDraftLayouts(nextLayouts);
    syncAutoDerivedCodesForRooms(nextLayouts);
  };

  const handleRemoveCol = (roomId: string) => {
    const room = draftLayouts.find((r) => r.id === roomId);
    if (!room || room.cols <= 1) return;
    const lastCol = room.cols - 1;
    const cellsInCol = room.cells.filter((c) => c.col === lastCol);
    for (const c of cellsInCol) {
      if (c.seatId) {
        const seatObj = floorSeats.find((s) => s.id === c.seatId);
        if (
          seatObj &&
          (seatObj.status === "OCCUPIED" || seatObj.status === "EXPIRING")
        ) {
          showToast(
            "Cannot remove column containing an occupied seat.",
            "warning"
          );
          return;
        }
      }
    }
    const removedSeatIds = cellsInCol
      .map((c) => c.seatId)
      .filter((id): id is string => Boolean(id));
    if (removedSeatIds.length > 0) {
      setDraftSeatUpdates((prev) => [
        ...prev.filter((u) => !removedSeatIds.includes(u.id)),
        ...removedSeatIds.map((id) => ({ id, isActive: false })),
      ]);
      setDraftNewSeats((prev) =>
        prev.filter((ns) => !removedSeatIds.includes(ns.id))
      );
    }
    setDraftLayouts((prev) =>
      prev.map((r) =>
        r.id === roomId
          ? {
              ...r,
              cols: r.cols - 1,
              cells: r.cells.filter((c) => c.col < lastCol),
            }
          : r
      )
    );
  };

  const handleChangeRoomZone = (roomId: string, zone: SeatZone) => {
    const targetRoom = draftLayouts.find((r) => r.id === roomId);
    if (!targetRoom) return;

    const roomSeatIds = new Set(
      targetRoom.cells
        .map((c) => c.seatId)
        .filter((id): id is string => Boolean(id))
    );

    setDraftLayouts((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, zone } : r))
    );

    if (roomSeatIds.size > 0) {
      setDraftNewSeats((prev) =>
        prev.map((ns) => (roomSeatIds.has(ns.id) ? { ...ns, zone } : ns))
      );
      setDraftSeatUpdates((prev) => {
        const nextMap = new Map<string, SeatMetaUpdate>(
          prev.map((u) => [u.id, { ...u }])
        );
        roomSeatIds.forEach((seatId) => {
          if (draftNewSeats.some((ns) => ns.id === seatId)) return;
          const existing = nextMap.get(seatId) ?? { id: seatId };
          nextMap.set(seatId, { ...existing, zone });
        });
        return Array.from(nextMap.values());
      });
    }
  };

  const handleAddRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedZone = newZoneName.trim();
    if (!trimmedZone) {
      showToast("Please enter a Zone name.", "warning");
      return;
    }
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "ADD_ROOM",
          branchId: branchId || undefined,
          floor: selectedFloor,
          roomName: trimmedZone,
          zone: trimmedZone,
          rows: Math.max(2, Math.min(20, newZoneRows)),
          cols: Math.max(2, Math.min(24, newZoneCols)),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        success?: boolean;
        layout?: RoomLayout;
      };
      if (!res.ok || !data.success || !data.layout) {
        showToast(data.error || "Could not add zone.", "error");
        return;
      }
      const createdZone: RoomLayout = { ...data.layout, zone: trimmedZone };
      await onRefreshLayouts();
      setDraftLayouts((prev) => [...prev, createdZone]);
      setActiveRoomId(createdZone.id);
      setIsAddZoneOpen(false);
      setNewZoneName("");
      showToast(`Added "${createdZone.name}" to Floor ${selectedFloor}.`, "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "DELETE_ROOM",
          branchId: branchId || undefined,
          floor: selectedFloor,
          roomId,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not delete room.", "error");
        return;
      }
      await onRefreshLayouts();
      setDraftLayouts((prev) => {
        const next = prev.filter((r) => r.id !== roomId);
        setActiveRoomId(next[0]?.id ?? null);
        return next;
      });
      showToast("Room deleted.", "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleAddFloor = async () => {
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "ADD_FLOOR",
          branchId: branchId || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        success?: boolean;
        floor?: number;
        layout?: RoomLayout;
      };
      if (!res.ok || !data.success || !data.floor) {
        showToast(data.error || "Could not add floor.", "error");
        return;
      }
      await onRefreshLayouts();
      setSelectedFloor(data.floor);
      if (data.layout) {
        const nextFloorLayouts = [data.layout];
        initialDraftJsonRef.current = JSON.stringify(nextFloorLayouts);
        setDraftLayouts(nextFloorLayouts);
        setActiveRoomId(data.layout.id);
        setDraftNewSeats([]);
        setDraftSeatUpdates([]);
        setMoveSourceCell(null);
      }
      showToast(`Added Floor ${data.floor}.`, "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleDeleteFloor = async () => {
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "DELETE_FLOOR",
          branchId: branchId || undefined,
          floor: selectedFloor,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not delete floor.", "error");
        return;
      }
      const nextFloor = availableFloors.find((f) => f !== selectedFloor) ?? 1;
      await onRefreshLayouts();
      setConfirmDeleteFloorOpen(false);
      setSelectedFloor(nextFloor);
      setShowMobileInspector(false);
      setMoveSourceCell(null);
      showToast(`Deleted Floor ${selectedFloor}.`, "success");
      performClose();
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleSaveLayout = useCallback(
    async (options?: {
      stayInEditMode?: boolean;
      nextFloor?: number;
    }): Promise<boolean> => {
      if (draftLayouts.length === 0) return false;
      if (seatQuotaExceeded && maxSeats) {
        showToast(
          `${planName || "Your plan"} supports up to ${maxSeats} active seats (drafting ${projectedWorkspaceSeats}). Remove seats or upgrade before saving.`,
          "warning"
        );
        return false;
      }
      setIsSavingLayout(true);
      try {
        for (let i = 0; i < draftLayouts.length; i++) {
          const room = draftLayouts[i];
          const roomSeatIds = new Set(
            room.cells.filter((c) => c.seatId).map((c) => c.seatId!)
          );
          const roomNewSeats = draftNewSeats.filter(
            (ns) => ns.roomId === room.id || roomSeatIds.has(ns.id)
          );
          const res = await fetch("/api/seats/layout", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-tenant-id": tenantId,
              "x-user-role": currentRole,
            },
            body: JSON.stringify({
              action: "SAVE_LAYOUT",
              branchId: branchId || undefined,
              layout: room,
              seatUpdates: i === 0 ? draftSeatUpdates : [],
              newSeats: roomNewSeats,
            }),
          });
          const data = (await res.json()) as { error?: string; success?: boolean };
          if (!res.ok || !data.success) {
            showToast(data.error || `Failed to save ${room.name}.`, "error");
            return false;
          }
        }
        await onRefreshLayouts();
        if (options?.stayInEditMode) {
          loadDraftFloor(options.nextFloor ?? selectedFloor);
        } else {
          performClose();
        }
        showToast(`Floor ${selectedFloor} layout saved.`, "success");
        return true;
      } catch {
        showToast("Unable to save floor layout right now.", "error");
        return false;
      } finally {
        setIsSavingLayout(false);
      }
    },
    [
      draftLayouts,
      draftNewSeats,
      draftSeatUpdates,
      seatQuotaExceeded,
      maxSeats,
      planName,
      projectedWorkspaceSeats,
      tenantId,
      currentRole,
      branchId,
      onRefreshLayouts,
      loadDraftFloor,
      selectedFloor,
      performClose,
      showToast,
    ]
  );

  const handleQuickGenerate = async () => {
    const targetRoom =
      draftLayouts.find((r) => r.id === (genTargetRoomId || activeRoomId)) ||
      draftLayouts[0];
    if (!targetRoom) return;

    const existingSeatIds = new Set(
      targetRoom.cells
        .map((c) => c.seatId)
        .filter((id): id is string => Boolean(id))
    );
    const hasOccupied = floorSeats.some(
      (s) =>
        existingSeatIds.has(s.id) &&
        (s.status === "OCCUPIED" || s.status === "EXPIRING")
    );
    if (hasOccupied) {
      showToast(
        `Cannot regenerate "${targetRoom.name}" because it has occupied seats. Add a new Zone or clear vacant seats instead.`,
        "warning"
      );
      return;
    }

    const roomIndex = Math.max(
      1,
      draftLayouts.findIndex((r) => r.id === targetRoom.id) + 1
    );
    const targetZone: SeatZone = targetRoom.zone ?? genZone;
    const aisleCols = genAisleAfter
      .split(",")
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 1 && n < genCols);

    const floorPrefix = selectedFloor > 1 ? `F${selectedFloor}` : "";
    const roomPrefix = roomIndex > 1 ? `R${roomIndex}` : "";
    const combinedPrefix = `${floorPrefix}${roomPrefix}`;

    const generated = generateRoomLayoutByRange({
      tenantId,
      roomId: targetRoom.id,
      roomName: targetRoom.name,
      floor: selectedFloor,
      rowCount: genRows,
      seatsPerRow: genCols,
      aisleAfterCols: aisleCols,
      zone: targetZone,
      seatingType: genType,
      codePrefix: combinedPrefix ? `${combinedPrefix}-` : "",
    });

    const oldExistingIds = Array.from(existingSeatIds).filter(
      (id) => !draftNewSeats.some((ns) => ns.id === id)
    );
    setDraftSeatUpdates((prev) => [
      ...prev.filter((u) => !existingSeatIds.has(u.id)),
      ...oldExistingIds.map((id) => ({ id, isActive: false })),
    ]);

    const stamp = Date.now().toString(36);
    const uniqueSeats: Seat[] = generated.seats.map((s, idx) => ({
      ...s,
      id: `seat-${tenantId}-f${selectedFloor}-${stamp}-${idx}`,
      ...(branchId ? { branchId } : {}),
      roomId: targetRoom.id,
      zone: targetZone,
    }));
    const idMap = new Map(generated.seats.map((s, idx) => [s.id, uniqueSeats[idx].id]));
    const updatedLayout: RoomLayout = {
      ...generated.layout,
      id: targetRoom.id,
      name: targetRoom.name,
      zone: targetZone,
      cells: generated.layout.cells.map((c) =>
        c.seatId ? { ...c, seatId: idMap.get(c.seatId) ?? c.seatId } : c
      ),
    };

    setDraftNewSeats((prev) => [
      ...prev.filter((ns) => !existingSeatIds.has(ns.id)),
      ...uniqueSeats,
    ]);
    const nextLayouts = draftLayouts.map((r) =>
      r.id === targetRoom.id ? updatedLayout : r
    );
    setDraftLayouts(nextLayouts);
    syncAutoDerivedCodesForRooms(nextLayouts);
    setShowQuickGen(false);
    showToast(
      `Generated ${uniqueSeats.length} seats in ${targetRoom.name}. Click Save to persist.`,
      "success"
    );
  };

  if (actionsRef) {
    actionsRef.current = {
      cancel: handleCancelEdit,
      save: handleSaveLayout,
    };
  }

  useEffect(() => {
    onStateChange?.({
      isSaving: isSavingLayout,
      hasUnsavedChanges,
      selectedFloor,
      deskCount: floorSeats.length,
    });
  }, [
    onStateChange,
    isSavingLayout,
    hasUnsavedChanges,
    selectedFloor,
    floorSeats.length,
  ]);

  return (
    <div className="space-y-3.5" data-testid="seat-map-customizer">
      {seatQuotaExceeded && maxSeats && (
        <div
          role="alert"
          className="p-3 rounded-card bg-warn-bg border border-warn/30 text-caption flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-fg font-medium tabular-nums">
            {planName || "Your plan"} supports up to {maxSeats} active seats (drafting{" "}
            {projectedWorkspaceSeats}). Remove seats or upgrade before saving.
          </span>
          <Link
            href="/subscription"
            className="font-semibold text-accent hover:underline shrink-0"
          >
            Upgrade plan
          </Link>
        </div>
      )}

      {/* Unified Floor Switcher & Quick Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-line">
        <div className="w-full sm:w-auto sm:flex-1 flex items-center gap-1.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5 min-w-0">
          {availableFloors.map((floorNum) => (
            <Chip
              key={floorNum}
              interactive
              tone={selectedFloor === floorNum ? "selected" : "neutral"}
              ariaPressed={selectedFloor === floorNum}
              onClick={() => handleSwitchEditFloor(floorNum)}
            >
              Floor {floorNum}
            </Chip>
          ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isSavingLayout}
            onClick={() => void handleAddFloor()}
            className="!min-h-8 !px-2.5 !rounded-full whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-accent" />
            <span>Add Floor</span>
          </Button>
        </div>

        <div className="w-full sm:w-auto flex items-center justify-end gap-1.5 shrink-0">
          {availableFloors.length > 1 && (
            <Button
              type="button"
              variant="danger-outline"
              size="sm"
              disabled={isSavingLayout}
              onClick={() => setConfirmDeleteFloorOpen(true)}
              className="!min-h-8 !px-2.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete Floor {selectedFloor}</span>
              <span className="sm:hidden">Delete</span>
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowMobileInspector(true)}
            className="lg:hidden !min-h-8 !px-3 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
            <span>Rooms</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Main Canvas & Two-Row Toolbars */}
        <div className="lg:col-span-8 min-w-0 space-y-3">
          {(() => {
            const renderBrushButton = (tool: ToolOption) => {
              const Icon = tool.icon;
              const active = activeBrush === tool.id;
              const isPaletteDraggable =
                tool.id === "SEAT" || tool.id === "DOOR" || tool.id === "RECEPTION";
              return (
                <Button
                  key={tool.id}
                  type="button"
                  variant={active ? "primary" : "secondary"}
                  size="sm"
                  aria-pressed={active}
                  draggable={isPaletteDraggable}
                  onDragStart={(e) => {
                    if (!isPaletteDraggable) return;
                    const cellType = tool.id as LayoutCellType;
                    setDraggingPaletteType(cellType);
                    e.dataTransfer.setData("application/studyspace-palette", cellType);
                  }}
                  onDragEnd={() => setDraggingPaletteType(null)}
                  onClick={() => {
                    setActiveBrush((prev) => (prev === tool.id ? "INSPECT" : tool.id));
                    setMoveSourceCell(null);
                  }}
                  className={`!min-h-[34px] lg:!min-h-[32px] shrink-0 whitespace-nowrap !px-3 !py-1 !rounded-full !font-medium ${
                    isPaletteDraggable ? "active:cursor-grabbing" : ""
                  } ${
                    active
                      ? tool.id === "CLEAR"
                        ? "!bg-bad !text-on-accent !border-transparent"
                        : "!bg-chip-active !text-chip-active-fg !border-transparent"
                      : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tool.label}</span>
                </Button>
              );
            };

            return (
              <div className="space-y-1.5 text-caption">
                <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
                  {ACTION_TOOLS.map(renderBrushButton)}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
                  {PLACE_TOOLS.map(renderBrushButton)}
                  <Button
                    type="button"
                    variant={showQuickGen ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => {
                      if (!genTargetRoomId) {
                        setGenTargetRoomId(activeRoomId || draftLayouts[0]?.id || "");
                      }
                      setShowQuickGen((prev) => !prev);
                    }}
                    className={`!min-h-[34px] lg:!min-h-[32px] shrink-0 whitespace-nowrap !px-3 !py-1 !rounded-full !font-medium ${
                      showQuickGen
                        ? "!bg-accent !text-on-accent !border-accent"
                        : "!bg-sunken !text-fg !border-line hover:!bg-surface"
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Generate Grid</span>
                  </Button>
                </div>
              </div>
            );
          })()}

          {activeBrush === "MOVE" && moveSourceCell && (
            <div className="px-3 py-2 rounded-control bg-accent-soft border border-accent/30 flex items-center justify-between gap-2 text-caption">
              <span className="font-medium text-fg">
                Item selected — tap a destination slot or seat to move it.
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMoveSourceCell(null)}
                className="!min-h-7 !px-2 !text-accent shrink-0"
              >
                Cancel move
              </Button>
            </div>
          )}

          <SeatGrid
            floor={selectedFloor}
            seats={floorSeats}
            layouts={draftLayouts}
            statusFilter={statusFilter}
            roomFilter={roomFilter}
            typeFilter={typeFilter}
            zoneFilter={zoneFilter}
            selectedSeatId={selectedSeatId}
            onSelectSeat={(seat) => onSelectSeat?.(seat)}
            isEditing
            containedCanvas
            hideInlineRoomHeaderInputs
            moveSourceCell={moveSourceCell}
            onTapMoveCell={handleTapMoveCell}
            activeRoomId={activeRoomId || undefined}
            onSelectRoom={(id) => {
              setActiveRoomId(id);
              setMoveSourceCell(null);
            }}
            onRenameRoom={handleRenameRoom}
            onChangeRoomZone={handleChangeRoomZone}
            onDeleteRoom={(id) => void handleDeleteRoom(id)}
            onAddRow={handleAddRow}
            onRemoveRow={handleRemoveRow}
            onInsertRow={handleInsertRow}
            onAddCol={handleAddCol}
            onRemoveCol={handleRemoveCol}
            onInsertCol={handleInsertCol}
            activeBrush={activeBrush}
            draggingPaletteType={draggingPaletteType}
            onDropPaletteCell={handleDropPaletteCell}
            onMoveOrSwapCell={handleMoveOrSwapCell}
            onCellClickEdit={handleCellClickEdit}
            onEditSeatMeta={handleOpenEditSeatMeta}
            onQuickSetSeatType={handleQuickSetSeatType}
            onRotateDoorCell={handleRotateDoorCell}
            canvasClassName={
              embedded
                ? "min-h-[300px] lg:min-h-[380px] overflow-x-auto overflow-y-visible scroll-x touch-pan-x touch-pan-y"
                : undefined
            }
          />
        </div>

        {/* Desktop Synced Room & Floor Inspector Panel */}
        <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
          <div className="rounded-card border border-line bg-surface p-4 lg:max-h-[calc(100dvh-168px)] lg:overflow-y-auto">
            <SeatMapInspectorPanel
              floor={selectedFloor}
              draftLayouts={draftLayouts}
              activeRoom={
                draftLayouts.find((r) => r.id === activeRoomId) ||
                draftLayouts[0] ||
                null
              }
              floorSeats={floorSeats}
              activeBrush={activeBrush}
              moveSourceCell={moveSourceCell}
              isSavingLayout={isSavingLayout}
              onSelectRoom={(id) => {
                setActiveRoomId(id);
                setMoveSourceCell(null);
              }}
              onAddRoom={() => setIsAddZoneOpen(true)}
              onDeleteRoom={(id) => void handleDeleteRoom(id)}
              onRenameRoom={handleRenameRoom}
              onChangeRoomZone={handleChangeRoomZone}
              onAddRow={handleAddRow}
              onRemoveRow={handleRemoveRow}
              onAddCol={handleAddCol}
              onRemoveCol={handleRemoveCol}
              onOpenGenerateGrid={(roomId) => {
                setGenTargetRoomId(roomId);
                setShowQuickGen(true);
              }}
              onCancelMove={() => setMoveSourceCell(null)}
            />
          </div>
        </div>
      </div>

      {/* Mobile Room Settings Drawer */}
      <Drawer
        isOpen={showMobileInspector}
        onClose={() => setShowMobileInspector(false)}
        title={`Floor ${selectedFloor} Settings`}
        subtitle="Manage rooms, zones, grid size, and tools"
        mobileMode="sheet"
      >
        <SeatMapInspectorPanel
          floor={selectedFloor}
          draftLayouts={draftLayouts}
          activeRoom={
            draftLayouts.find((r) => r.id === activeRoomId) ||
            draftLayouts[0] ||
            null
          }
          floorSeats={floorSeats}
          activeBrush={activeBrush}
          moveSourceCell={moveSourceCell}
          isSavingLayout={isSavingLayout}
          onSelectRoom={(id) => {
            setActiveRoomId(id);
            setMoveSourceCell(null);
          }}
          onAddRoom={() => {
            setShowMobileInspector(false);
            setIsAddZoneOpen(true);
          }}
          onDeleteRoom={(id) => void handleDeleteRoom(id)}
          onRenameRoom={handleRenameRoom}
          onChangeRoomZone={handleChangeRoomZone}
          onAddRow={handleAddRow}
          onRemoveRow={handleRemoveRow}
          onAddCol={handleAddCol}
          onRemoveCol={handleRemoveCol}
          onOpenGenerateGrid={(roomId) => {
            setShowMobileInspector(false);
            setGenTargetRoomId(roomId);
            setShowQuickGen(true);
          }}
          onCancelMove={() => setMoveSourceCell(null)}
        />
      </Drawer>

      {/* Generate Grid Drawer */}
      <Drawer
        isOpen={showQuickGen}
        onClose={() => setShowQuickGen(false)}
        title={`Generate Seats — Floor ${selectedFloor}`}
        subtitle="Populate a row/column grid inside a Zone on the canvas. Seat codes auto-derive from row & column."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleQuickGenerate();
          }}
          className="space-y-4 text-secondary"
        >
          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Target Zone on Canvas
            </label>
            <SelectDropdown
              fullWidth
              value={genTargetRoomId || activeRoomId || draftLayouts[0]?.id || ""}
              onChange={(e) => setGenTargetRoomId(e.target.value)}
              aria-label="Target zone on canvas"
            >
              {draftLayouts.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </SelectDropdown>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="customizer-gen-rows" className="block font-semibold text-fg mb-1.5">
                Rows (A–Z)
              </label>
              <input
                id="customizer-gen-rows"
                type="number"
                inputMode="numeric"
                min={1}
                max={26}
                value={genRows}
                onChange={(e) => setGenRows(Number(e.target.value))}
                className={fieldControlClasses({
                  className: "min-h-11 lg:min-h-10 tabular-nums",
                })}
              />
            </div>
            <div>
              <label htmlFor="customizer-gen-cols" className="block font-semibold text-fg mb-1.5">
                Seats per Row
              </label>
              <input
                id="customizer-gen-cols"
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={genCols}
                onChange={(e) => setGenCols(Number(e.target.value))}
                className={fieldControlClasses({
                  className: "min-h-11 lg:min-h-10 tabular-nums",
                })}
              />
            </div>
          </div>

          <div>
            <label htmlFor="customizer-gen-aisle" className="block font-semibold text-fg mb-1.5">
              Aisle After Column(s)
            </label>
            <input
              id="customizer-gen-aisle"
              type="text"
              placeholder="e.g. 4 (or leave blank for no aisle)"
              value={genAisleAfter}
              onChange={(e) => setGenAisleAfter(e.target.value)}
              className={fieldControlClasses({
                className: "min-h-11 lg:min-h-10 tabular-nums",
              })}
            />
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Default Seat Type
            </label>
            <SelectDropdown
              fullWidth
              value={genType}
              onChange={(e) => setGenType(e.target.value as SeatingType)}
              aria-label="Generated seat type"
            >
              <option value="RESERVED">Reserved</option>
              <option value="ROTATIONAL">Rotational</option>
            </SelectDropdown>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowQuickGen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSavingLayout}>
              Generate into Canvas
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Create Custom Zone Drawer */}
      <Drawer
        isOpen={isAddZoneOpen}
        onClose={() => setIsAddZoneOpen(false)}
        title={`Create Zone — Floor ${selectedFloor}`}
        subtitle="Define a custom study zone on the floor canvas and add seats under it."
      >
        <form onSubmit={(e) => void handleAddRoom(e)} className="space-y-4 text-secondary">
          <div>
            <label htmlFor="customizer-zone-name" className="block font-semibold text-fg mb-1.5">
              Zone Name
            </label>
            <input
              id="customizer-zone-name"
              type="text"
              placeholder="e.g. Silent Wing, Window Pods, Cabin Area"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              className={fieldControlClasses({ className: "min-h-11 lg:min-h-10" })}
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="customizer-zone-rows" className="block font-semibold text-fg mb-1.5">
                Initial Rows
              </label>
              <input
                id="customizer-zone-rows"
                type="number"
                inputMode="numeric"
                min={2}
                max={20}
                value={newZoneRows}
                onChange={(e) => setNewZoneRows(Number(e.target.value))}
                className={fieldControlClasses({
                  className: "min-h-11 lg:min-h-10 tabular-nums",
                })}
              />
            </div>
            <div>
              <label htmlFor="customizer-zone-cols" className="block font-semibold text-fg mb-1.5">
                Initial Cols
              </label>
              <input
                id="customizer-zone-cols"
                type="number"
                inputMode="numeric"
                min={2}
                max={24}
                value={newZoneCols}
                onChange={(e) => setNewZoneCols(Number(e.target.value))}
                className={fieldControlClasses({
                  className: "min-h-11 lg:min-h-10 tabular-nums",
                })}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsAddZoneOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSavingLayout}>
              {isSavingLayout ? "Creating..." : "Create Zone"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Edit Seat Metadata Drawer */}
      <Drawer
        isOpen={Boolean(editingSeatMeta)}
        onClose={() => setEditingSeatMeta(null)}
        title={`Edit Seat ${editingSeatMeta?.seatCode ?? ""}`}
        subtitle="Seat code is auto-derived from row & column. Update seating type below."
      >
        <form onSubmit={handleApplySeatMeta} className="space-y-4 text-secondary">
          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Seat Code (Auto-derived)
            </label>
            <div className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line bg-sunken font-mono text-sm text-fg flex items-center justify-between">
              <span>{metaSeatCode}</span>
              <span className="text-overline font-sans text-fg-3">Row &amp; Column</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Zone (Inherited from Canvas Section)
            </label>
            <div className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line bg-sunken text-caption font-medium text-fg-2 flex items-center justify-between">
              <span>{formatZoneLabel(metaZone)}</span>
              <span className="text-overline text-fg-3">Edit on Zone header</span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">Seat Type</label>
            <SelectDropdown
              fullWidth
              value={metaType}
              onChange={(e) => setMetaType(e.target.value as SeatingType)}
              aria-label="Select seat type"
            >
              <option value="RESERVED">Reserved</option>
              <option value="ROTATIONAL">Rotational</option>
            </SelectDropdown>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!editingSeatMeta) return;
                const foundRoom = draftLayouts.find((r) =>
                  r.cells.some((c) => c.seatId === editingSeatMeta.id)
                );
                const foundCell = foundRoom?.cells.find(
                  (c) => c.seatId === editingSeatMeta.id
                );
                if (foundRoom && foundCell) {
                  setEditingSeatMeta(null);
                  setActiveBrush("MOVE");
                  setMoveSourceCell({
                    roomId: foundRoom.id,
                    row: foundCell.row,
                    col: foundCell.col,
                  });
                }
              }}
            >
              <Move className="w-3.5 h-3.5 text-accent" />
              <span>Move Seat</span>
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button type="button" variant="secondary" onClick={() => setEditingSeatMeta(null)}>
                Cancel
              </Button>
              <Button type="submit">Apply Changes</Button>
            </div>
          </div>
        </form>
      </Drawer>

      {/* Confirm Unsaved Floor Switch */}
      <Drawer
        isOpen={pendingFloorSwitch !== null}
        onClose={() => setPendingFloorSwitch(null)}
        title={`Save Floor ${selectedFloor} before switching?`}
        subtitle={`You have unsaved layout changes on Floor ${selectedFloor}.`}
        mobileMode="sheet"
        width="max-w-[440px]"
      >
        <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setPendingFloorSwitch(null)}
          >
            Stay on Floor {selectedFloor}
          </Button>
          <Button
            type="button"
            variant="danger-outline"
            onClick={() => {
              const target = pendingFloorSwitch;
              setPendingFloorSwitch(null);
              if (target !== null) {
                setSelectedFloor(target);
                loadDraftFloor(target);
              }
            }}
          >
            Discard &amp; Switch
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isSavingLayout}
            onClick={() => {
              const target = pendingFloorSwitch;
              if (target === null) return;
              void handleSaveLayout({
                stayInEditMode: true,
                nextFloor: target,
              }).then((ok) => {
                if (ok) {
                  setPendingFloorSwitch(null);
                  setSelectedFloor(target);
                }
              });
            }}
          >
            {isSavingLayout ? "Saving..." : `Save & Open Floor ${pendingFloorSwitch}`}
          </Button>
        </div>
      </Drawer>

      {/* Confirm Discard Changes on Cancel */}
      <Drawer
        isOpen={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="Discard layout changes?"
        subtitle={`Unsaved changes on Floor ${selectedFloor} will be lost.`}
        mobileMode="sheet"
        width="max-w-[420px]"
      >
        <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmDiscardOpen(false)}
          >
            Keep Editing
          </Button>
          <Button type="button" variant="danger" onClick={performClose}>
            Discard Changes
          </Button>
        </div>
      </Drawer>

      {/* Confirm Delete Floor */}
      <Drawer
        isOpen={confirmDeleteFloorOpen}
        onClose={() => setConfirmDeleteFloorOpen(false)}
        title={`Delete Floor ${selectedFloor}?`}
        subtitle="Only floors without occupied seats can be removed."
        mobileMode="sheet"
        width="max-w-[420px]"
      >
        <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmDeleteFloorOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={isSavingLayout}
            onClick={() => void handleDeleteFloor()}
          >
            {isSavingLayout ? "Deleting..." : `Delete Floor ${selectedFloor}`}
          </Button>
        </div>
      </Drawer>
    </div>
  );
}
