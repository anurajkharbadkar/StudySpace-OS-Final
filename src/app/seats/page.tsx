"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  SlidersHorizontal,
  Save,
  X,
  Move,
  Armchair,
  DoorOpen,
  Monitor,
  Columns3,
  Lock,
  Eraser,
  Wand2,
  Grid3X3,
  Plus,
  Trash2,
  CheckSquare,
  Layers,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import type {
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { SeatStatusFilterType } from "@/components/seats/SeatFilterBar";
import { SeatGrid, type SeatEditBrush } from "@/components/seats/SeatGrid";
import { SeatDetailModal } from "@/components/seats/SeatDetailModal";
import { SeatReassignModal } from "@/components/seats/SeatReassignModal";
import { SeatMaintenanceModal } from "@/components/seats/SeatMaintenanceModal";
import { LockersAndWaitlistPanel } from "@/components/seats/LockersAndWaitlistPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterChips } from "@/components/ui/FilterChips";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Drawer } from "@/components/ui/Drawer";
import {
  deriveDefaultRoomLayoutFromSeats,
  ZONE_LABELS,
} from "@/lib/domain/seat-layout";

type SeatMetaUpdate = {
  id: string;
  seatCode?: string;
  zone?: SeatZone;
  type?: SeatingType;
  isActive?: boolean;
};

type QuickChipId =
  | "ALL"
  | "DEDICATED"
  | "FLEXIBLE"
  | "AVAILABLE"
  | "OCCUPIED"
  | "EXPIRING"
  | "MAINTENANCE";

export default function SeatMapPage() {
  const {
    seats,
    shifts,
    students,
    selectedShiftId,
    setSelectedShiftId,
    selectedFloor,
    setSelectedFloor,
    toggleSeatMaintenance,
    reassignSeat,
    getSeatForShift,
    currentTenantId,
    currentRole,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();

  const [activeTab, setActiveTab] = useState<"map" | "lockers" | "waitlist">(
    "map"
  );
  const [statusFilter, setStatusFilter] = useState<SeatStatusFilterType>("ALL");
  const [roomFilter, setRoomFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | SeatingType>("ALL");
  const [zoneFilter, setZoneFilter] = useState<"ALL" | SeatZone>("ALL");

  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [isReassignOpen, setIsReassignOpen] = useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [floors, setFloors] = useState<number[]>([1]);
  const [isEditing, setIsEditing] = useState(false);
  const [draftLayouts, setDraftLayouts] = useState<RoomLayout[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [draftNewSeats, setDraftNewSeats] = useState<Seat[]>([]);
  const [draftSeatUpdates, setDraftSeatUpdates] = useState<SeatMetaUpdate[]>(
    []
  );
  const [activeBrush, setActiveBrush] = useState<SeatEditBrush>("MOVE");
  const [editingSeatMeta, setEditingSeatMeta] = useState<Seat | null>(null);
  const [metaSeatCode, setMetaSeatCode] = useState("");
  const [metaZone, setMetaZone] = useState<SeatZone>("AC_SILENT");
  const [metaType, setMetaType] = useState<SeatingType>("DEDICATED");

  const [showQuickGen, setShowQuickGen] = useState(false);
  const [genRows, setGenRows] = useState(5);
  const [genCols, setGenCols] = useState(8);
  const [genType, setGenType] = useState<SeatingType>("DEDICATED");
  const [genZone, setGenZone] = useState<SeatZone>("AC_SILENT");
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const currentShift =
    shifts.find((sh) => sh.id === selectedShiftId) || shifts[0];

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

  const rawFloorSeats = mergedSeats.filter(
    (s) => s.floor === selectedFloor && s.isActive !== false
  );
  const floorSeats = rawFloorSeats.map((s) =>
    getSeatForShift(s, selectedShiftId)
  );

  // Reset room filter when switching floors if room no longer exists on that floor
  const savedFloorLayouts = layouts.filter((l) => l.floor === selectedFloor);
  const activeFloorLayouts: RoomLayout[] =
    savedFloorLayouts.length > 0
      ? savedFloorLayouts
      : [
          deriveDefaultRoomLayoutFromSeats(
            rawFloorSeats,
            selectedFloor,
            currentTenantId
          ),
        ];

  useEffect(() => {
    if (
      roomFilter !== "ALL" &&
      !activeFloorLayouts.some((r) => r.id === roomFilter)
    ) {
      setRoomFilter("ALL");
    }
  }, [roomFilter, activeFloorLayouts]);

  const scopedCounts = useMemo(() => {
    const visibleRoomLayouts =
      !isEditing && roomFilter !== "ALL"
        ? activeFloorLayouts.filter((r) => r.id === roomFilter)
        : activeFloorLayouts;
    const roomSeatIds = new Set(
      visibleRoomLayouts.flatMap((r) =>
        r.cells.filter((c) => c.cellType === "SEAT" && c.seatId).map((c) => c.seatId!)
      )
    );
    const matching = floorSeats.filter((s) => {
      if (roomFilter !== "ALL" && !roomSeatIds.has(s.id)) return false;
      if (statusFilter === "AVAILABLE" && s.status !== "AVAILABLE") return false;
      if (statusFilter === "OCCUPIED" && s.status !== "OCCUPIED") return false;
      if (statusFilter === "EXPIRING" && s.status !== "EXPIRING") return false;
      if (statusFilter === "MAINTENANCE" && s.status !== "BLOCKED") return false;
      if (typeFilter !== "ALL" && s.type !== typeFilter) return false;
      if (zoneFilter !== "ALL" && s.zone !== zoneFilter) return false;
      return true;
    });
    return {
      total: matching.length,
      vacant: matching.filter((s) => s.status === "AVAILABLE").length,
    };
  }, [
    floorSeats,
    activeFloorLayouts,
    isEditing,
    roomFilter,
    statusFilter,
    typeFilter,
    zoneFilter,
  ]);

  const counts = useMemo(() => {
    return {
      total: floorSeats.length,
      dedicated: floorSeats.filter((s) => s.type === "DEDICATED").length,
      flexible: floorSeats.filter((s) => s.type === "FLEXIBLE").length,
      available: floorSeats.filter((s) => s.status === "AVAILABLE").length,
      occupied: floorSeats.filter((s) => s.status === "OCCUPIED").length,
      expiring: floorSeats.filter((s) => s.status === "EXPIRING").length,
      blocked: floorSeats.filter((s) => s.status === "BLOCKED").length,
    };
  }, [floorSeats]);

  const activeQuickChip: QuickChipId =
    typeFilter === "DEDICATED"
      ? "DEDICATED"
      : typeFilter === "FLEXIBLE"
      ? "FLEXIBLE"
      : statusFilter !== "ALL"
      ? statusFilter
      : "ALL";

  const handleQuickChipChange = (chip: QuickChipId) => {
    if (chip === "ALL") {
      setTypeFilter("ALL");
      setStatusFilter("ALL");
      return;
    }
    if (chip === "DEDICATED" || chip === "FLEXIBLE") {
      setTypeFilter(chip);
      setStatusFilter("ALL");
      return;
    }
    setTypeFilter("ALL");
    setStatusFilter(chip);
  };

  const inspectedRawSeat = inspectedSeatId
    ? mergedSeats.find((s) => s.id === inspectedSeatId)
    : null;
  const inspectedSeat = inspectedRawSeat
    ? getSeatForShift(inspectedRawSeat, selectedShiftId)
    : null;

  const occupantStudent = inspectedSeat?.currentStudentId
    ? students.find((st) => st.id === inspectedSeat.currentStudentId)
    : undefined;

  const availableTargetSeats = mergedSeats
    .filter((s) => s.isActive !== false)
    .map((s) => getSeatForShift(s, selectedShiftId))
    .filter((s) => s.status === "AVAILABLE");

  const loadLayouts = useCallback(async () => {
    try {
      const res = await fetch("/api/seats/layout", {
        headers: { "x-tenant-id": currentTenantId, "x-user-role": currentRole },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          layouts?: RoomLayout[];
          floors?: number[];
        };
        setLayouts(data.layouts ?? []);
        if (Array.isArray(data.floors) && data.floors.length > 0) {
          setFloors(data.floors);
        }
      }
    } catch {
      // Fallback to derived layout
    }
  }, [currentTenantId, currentRole]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadLayouts();
    });
    return () => {
      active = false;
    };
  }, [loadLayouts]);

  const availableFloors = Array.from(
    new Set([
      ...floors,
      ...layouts.map((l) => l.floor),
      ...seats.filter((s) => s.isActive !== false).map((s) => s.floor),
    ])
  )
    .filter((f) => f >= 1)
    .sort((a, b) => a - b);

  const handleStartEdit = () => {
    const cloned = JSON.parse(
      JSON.stringify(activeFloorLayouts)
    ) as RoomLayout[];
    setDraftLayouts(cloned);
    setActiveRoomId(cloned[0]?.id ?? null);
    setDraftNewSeats([]);
    setDraftSeatUpdates([]);
    setActiveBrush("MOVE");
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setDraftLayouts([]);
    setActiveRoomId(null);
    setDraftNewSeats([]);
    setDraftSeatUpdates([]);
    setShowQuickGen(false);
    setEditingSeatMeta(null);
  };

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
    const trimmedCode = metaSeatCode.trim().toUpperCase();
    if (!trimmedCode) {
      showToast("Seat code cannot be empty.", "warning");
      return;
    }

    const isNewDraftSeat = draftNewSeats.some(
      (s) => s.id === editingSeatMeta.id
    );
    if (isNewDraftSeat) {
      setDraftNewSeats((prev) =>
        prev.map((s) =>
          s.id === editingSeatMeta.id
            ? { ...s, seatCode: trimmedCode, zone: metaZone, type: metaType }
            : s
        )
      );
    } else {
      setDraftSeatUpdates((prev) => {
        const existing = prev.find((u) => u.id === editingSeatMeta.id);
        const next: SeatMetaUpdate = {
          ...(existing ?? { id: editingSeatMeta.id }),
          seatCode: trimmedCode,
          zone: metaZone,
          type: metaType,
        };
        return [...prev.filter((u) => u.id !== editingSeatMeta.id), next];
      });
    }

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

    setDraftLayouts((prev) =>
      prev.map((room) => {
        if (room.id !== roomId) return room;
        const nextCells = room.cells.map((c) => ({ ...c }));
        const fromIdx = nextCells.findIndex(
          (c) => c.row === fromRow && c.col === fromCol
        );
        if (fromIdx === -1) return room;

        const toIdx = nextCells.findIndex(
          (c) => c.row === toRow && c.col === toCol
        );

        if (toIdx >= 0) {
          const temp = { ...nextCells[toIdx] };
          nextCells[toIdx] = {
            ...nextCells[fromIdx],
            row: toRow,
            col: toCol,
          };
          nextCells[fromIdx] = {
            ...temp,
            row: fromRow,
            col: fromCol,
          };
        } else {
          nextCells[fromIdx] = {
            ...nextCells[fromIdx],
            row: toRow,
            col: toCol,
          };
        }

        return {
          ...room,
          rows: Math.max(room.rows, toRow + 1),
          cols: Math.max(room.cols, toCol + 1),
          cells: nextCells,
        };
      })
    );
  };

  const handleCellClickEdit = (row: number, col: number, roomId: string) => {
    if (
      activeBrush === "MOVE" ||
      activeBrush === "SET_DEDICATED" ||
      activeBrush === "SET_FLEXIBLE"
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
      }
      setDraftLayouts((prev) =>
        prev.map((r) =>
          r.id === roomId
            ? {
                ...r,
                cells: r.cells.filter((c) => !(c.row === row && c.col === col)),
              }
            : r
        )
      );
      return;
    }

    if (activeBrush === "SEAT") {
      if (existing?.cellType === "SEAT") return;
      const rowChar = String.fromCharCode(65 + (row % 26));
      const roomIndex = Math.max(
        1,
        draftLayouts.findIndex((r) => r.id === roomId) + 1
      );
      const prefix =
        roomIndex > 1
          ? `R${roomIndex}-`
          : selectedFloor > 1
          ? `F${selectedFloor}-`
          : "";
      const seatCode = `${prefix}${rowChar}${String(col + 1).padStart(2, "0")}`;
      const newSeat: Seat = {
        id: `seat-${currentTenantId}-f${selectedFloor}-${Date.now()}-${row}-${col}`,
        tenantId: currentTenantId,
        roomId: targetRoom.id,
        seatCode,
        floor: selectedFloor,
        zone: genZone,
        rowIndex: row,
        colIndex: col,
        rowLabel: rowChar,
        isActive: true,
        type: genType,
        status: "AVAILABLE",
      };
      setDraftNewSeats((prev) => [...prev, newSeat]);
      setDraftLayouts((prev) =>
        prev.map((r) =>
          r.id === roomId
            ? {
                ...r,
                rows: Math.max(r.rows, row + 1),
                cols: Math.max(r.cols, col + 1),
                cells: [
                  ...r.cells.filter((c) => !(c.row === row && c.col === col)),
                  { row, col, cellType: "SEAT", seatId: newSeat.id },
                ],
              }
            : r
        )
      );
      return;
    }

    const landmarkLabels: Record<string, string> = {
      DOOR: "Door",
      RECEPTION: "Desk",
      PILLAR: "Pillar",
      LOCKER_BANK: "Lockers",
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

  const handleAddRoom = async () => {
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "ADD_ROOM",
          floor: selectedFloor,
          roomName: `Room ${activeFloorLayouts.length + 1}`,
          rows: 4,
          cols: 6,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        success?: boolean;
        layout?: RoomLayout;
      };
      if (!res.ok || !data.success || !data.layout) {
        showToast(data.error || "Could not add room.", "error");
        return;
      }
      await loadLayouts();
      setDraftLayouts((prev) => [...prev, data.layout!]);
      setActiveRoomId(data.layout.id);
      showToast(
        `Added ${data.layout.name} to Floor ${selectedFloor}.`,
        "success"
      );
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
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "DELETE_ROOM",
          floor: selectedFloor,
          roomId,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not delete room.", "error");
        return;
      }
      await loadLayouts();
      await retryHydration();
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
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "ADD_FLOOR",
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
      await loadLayouts();
      setSelectedFloor(data.floor);
      if (data.layout) {
        setDraftLayouts([data.layout]);
        setActiveRoomId(data.layout.id);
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
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "DELETE_FLOOR",
          floor: selectedFloor,
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not delete floor.", "error");
        return;
      }
      const nextFloor =
        availableFloors.find((f) => f !== selectedFloor) ?? 1;
      await loadLayouts();
      await retryHydration();
      setSelectedFloor(nextFloor);
      setIsEditing(false);
      setDraftLayouts([]);
      showToast(`Deleted Floor ${selectedFloor}.`, "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleSaveLayout = async () => {
    if (draftLayouts.length === 0) return;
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
            "x-tenant-id": currentTenantId,
            "x-user-role": currentRole,
          },
          body: JSON.stringify({
            action: "SAVE_LAYOUT",
            layout: room,
            seatUpdates: i === 0 ? draftSeatUpdates : [],
            newSeats: roomNewSeats,
          }),
        });
        const data = (await res.json()) as { error?: string; success?: boolean };
        if (!res.ok || !data.success) {
          showToast(data.error || `Failed to save ${room.name}.`, "error");
          return;
        }
      }
      await loadLayouts();
      await retryHydration();
      setIsEditing(false);
      setDraftLayouts([]);
      setActiveRoomId(null);
      setDraftNewSeats([]);
      setDraftSeatUpdates([]);
      setEditingSeatMeta(null);
      showToast(`Floor ${selectedFloor} layout saved.`, "success");
    } catch {
      showToast("Unable to save floor layout right now.", "error");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleQuickGenerate = async () => {
    const targetRoom =
      draftLayouts.find((r) => r.id === activeRoomId) || draftLayouts[0];
    setIsSavingLayout(true);
    try {
      const res = await fetch("/api/seats/layout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "GENERATE_RANGE",
          floor: selectedFloor,
          roomId: targetRoom?.id,
          roomName: targetRoom?.name,
          rowCount: genRows,
          seatsPerRow: genCols,
          seatingType: genType,
          zone: genZone,
          aisleAfterCols: [Math.floor(genCols / 2)],
          codePrefix:
            draftLayouts.length > 1 && targetRoom
              ? `R${draftLayouts.findIndex((r) => r.id === targetRoom.id) + 1}-`
              : selectedFloor > 1
              ? `F${selectedFloor}-`
              : "",
        }),
      });
      const data = (await res.json()) as { error?: string; success?: boolean };
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not generate seats.", "error");
        return;
      }
      await loadLayouts();
      await retryHydration();
      setShowQuickGen(false);
      setIsEditing(false);
      setDraftLayouts([]);
      showToast(`Generated seats on Floor ${selectedFloor}.`, "success");
    } finally {
      setIsSavingLayout(false);
    }
  };

  const handleConfirmReassign = (studentId: string, newSeatId: string) => {
    const res = reassignSeat(studentId, newSeatId);
    void Promise.resolve(res).then((finalRes) => {
      if (finalRes.success) {
        showToast(finalRes.message, "success");
        setIsReassignOpen(false);
        setInspectedSeatId(newSeatId);
      } else {
        showToast(finalRes.message || "Could not reassign seat.", "error");
      }
    });
    return res;
  };

  const handleToggleMaintenance = (seatId: string, reason?: string) => {
    const res = toggleSeatMaintenance(seatId, reason);
    void Promise.resolve(res).then((finalRes) => {
      if (finalRes.success) {
        showToast(finalRes.message, "success");
        setIsMaintenanceOpen(false);
      } else {
        showToast(finalRes.message || "Could not update seat status.", "error");
      }
    });
  };

  const editTools: Array<{
    id: SeatEditBrush;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "MOVE", label: "Move / Edit", icon: Move },
    { id: "SET_DEDICATED", label: "Set DEDICATED", icon: CheckSquare },
    { id: "SET_FLEXIBLE", label: "Set FLEXIBLE", icon: Layers },
    { id: "SEAT", label: "+ Seat", icon: Armchair },
    { id: "DOOR", label: "Door", icon: DoorOpen },
    { id: "RECEPTION", label: "Desk", icon: Monitor },
    { id: "PILLAR", label: "Pillar", icon: Columns3 },
    { id: "LOCKER_BANK", label: "Lockers", icon: Lock },
    { id: "CLEAR", label: "Clear", icon: Eraser },
  ];

  return (
    <div
      className={
        activeTab === "map" && !isEditing
          ? "space-y-2.5 -mb-24 lg:-mb-8"
          : "space-y-4 pb-16 lg:pb-14"
      }
    >
      {/* Unified Module Header */}
      <PageHeader
        title="Seat Matrix"
        icon={Grid3X3}
        actions={
          <>
            {!isEditing && (
              <SegmentedControl
                ariaLabel="Select seat matrix section"
                value={activeTab}
                onChange={(t) => setActiveTab(t)}
                options={[
                  { value: "map", label: "Floor Map" },
                  { value: "lockers", label: "Lockers" },
                  { value: "waitlist", label: "Waitlist" },
                ]}
              />
            )}

            {activeTab === "map" &&
              !isEditing &&
              (hasUserPermission("SEAT_LAYOUT_EDIT") ||
                hasUserPermission("SETTINGS_MODIFY")) && (
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[#0D2137] dark:text-slate-100 text-xs font-semibold cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#00A896]" />
                  <span>Customize</span>
                </button>
              )}
          </>
        }
      />

      {/* Two-Tier Filter Bar (Bar 1: Horizontal Scrollable Dropdowns | Bar 2: Quick Selector Chips) */}
      <div className="space-y-2">
        {/* Bar 1: Floor | Shift, Status, Room, Type, Zone */}
        <div className="flex items-center gap-2 overflow-x-auto scroll-x pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <SelectDropdown
            variant="compact"
            value={String(selectedFloor)}
            disabled={isEditing}
            onChange={(e) => setSelectedFloor(Number(e.target.value))}
            aria-label="Select floor"
            containerClassName="shrink-0"
          >
            {availableFloors.map((f) => (
              <option key={f} value={f}>
                Floor {f}
              </option>
            ))}
          </SelectDropdown>

          <span
            aria-hidden="true"
            className="w-px h-6 bg-[#CBD5E1] dark:bg-slate-700 shrink-0 mx-0.5"
          />

          <SelectDropdown
            variant="compact"
            value={selectedShiftId}
            onChange={(e) => setSelectedShiftId(e.target.value)}
            aria-label="Select shift"
            containerClassName="shrink-0"
          >
            {shifts.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name} ({sh.startTime} – {sh.endTime})
              </option>
            ))}
          </SelectDropdown>

          {activeTab === "map" && !isEditing && (
            <>
              <SelectDropdown
                variant="compact"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as SeatStatusFilterType)
                }
                aria-label="Filter by status"
                containerClassName="shrink-0"
              >
                <option value="ALL">All Statuses</option>
                <option value="AVAILABLE">Vacant</option>
                <option value="OCCUPIED">Occupied</option>
                <option value="EXPIRING">Expiring</option>
                <option value="MAINTENANCE">Blocked</option>
              </SelectDropdown>

              <SelectDropdown
                variant="compact"
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                aria-label="Filter by room"
                containerClassName="shrink-0"
              >
                <option value="ALL">All Rooms</option>
                {activeFloorLayouts.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </SelectDropdown>

              <SelectDropdown
                variant="compact"
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as "ALL" | SeatingType)
                }
                aria-label="Filter by seat type"
                containerClassName="shrink-0"
              >
                <option value="ALL">All Types</option>
                <option value="DEDICATED">DEDICATED</option>
                <option value="FLEXIBLE">FLEXIBLE</option>
              </SelectDropdown>

              <SelectDropdown
                variant="compact"
                value={zoneFilter}
                onChange={(e) =>
                  setZoneFilter(e.target.value as "ALL" | SeatZone)
                }
                aria-label="Filter by zone"
                containerClassName="shrink-0"
              >
                <option value="ALL">All Zones</option>
                {(Object.keys(ZONE_LABELS) as SeatZone[]).map((z) => (
                  <option key={z} value={z}>
                    {ZONE_LABELS[z]}
                  </option>
                ))}
              </SelectDropdown>
            </>
          )}
        </div>

        {/* Bar 2: Quick Selectors */}
        {activeTab === "map" && !isEditing && (
          <FilterChips
            ariaLabel="Quick seat selectors"
            value={activeQuickChip}
            onChange={handleQuickChipChange}
            options={[
              { value: "ALL", label: "All", count: counts.total },
              { value: "DEDICATED", label: "DEDICATED", count: counts.dedicated },
              { value: "FLEXIBLE", label: "FLEXIBLE", count: counts.flexible },
              { value: "AVAILABLE", label: "Vacant", count: counts.available },
              { value: "OCCUPIED", label: "Occupied", count: counts.occupied },
              { value: "EXPIRING", label: "Expiring", count: counts.expiring },
              { value: "MAINTENANCE", label: "Blocked", count: counts.blocked },
            ]}
          />
        )}
      </div>

      {/* Floor Layout Studio Toolbar (Customize Mode Only) */}
      {isEditing && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#00A896]/50 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={() => void handleAddRoom()}
                className="min-h-[38px] px-3 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F8FAFC] text-[#0D2137] dark:text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Add Room</span>
              </button>
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={() => void handleAddFloor()}
                className="min-h-[38px] px-3 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F8FAFC] text-[#0D2137] dark:text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Add Floor</span>
              </button>
              {availableFloors.length > 1 && (
                <button
                  type="button"
                  disabled={isSavingLayout}
                  onClick={() => void handleDeleteFloor()}
                  className="min-h-[38px] px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Floor {selectedFloor}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="min-h-[38px] inline-flex items-center gap-1 px-3 rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={() => void handleSaveLayout()}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingLayout ? "Saving..." : "Save Layout"}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scroll-x">
            {editTools.map((tool) => {
              const Icon = tool.icon;
              const active = activeBrush === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveBrush(tool.id)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 rounded-xl border font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[#00A896] text-white border-[#00A896]"
                      : "bg-[#F8FAFC] dark:bg-slate-800 text-[#0D2137] dark:text-slate-200 border-[#E2E8F0] dark:border-slate-700 hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tool.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowQuickGen((prev) => !prev)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 rounded-xl border font-semibold cursor-pointer transition-colors ${
                showQuickGen
                  ? "bg-teal-50 text-[#008F80] border-[#00A896]"
                  : "bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-200 border-[#E2E8F0] dark:border-slate-700 hover:bg-[#F8FAFC]"
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 text-[#00A896] shrink-0" />
              <span>Generate Range</span>
            </button>
          </div>
        </div>
      )}

      {/* Quick Generate Range Bar (includes Seat Type & Zone provision) */}
      {isEditing && showQuickGen && (
        <div className="bg-[#F8FAFC] dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-3.5 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-[#0D2137] dark:text-slate-200">
            Generate Floor {selectedFloor}:
          </span>
          <label className="flex items-center gap-1.5">
            <span>Rows</span>
            <input
              type="number"
              min={1}
              max={26}
              value={genRows}
              onChange={(e) => setGenRows(Number(e.target.value))}
              className="w-16 min-h-[38px] px-2 py-1 rounded-lg border border-[#CBD5E1] bg-white font-mono tabular-nums"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Cols</span>
            <input
              type="number"
              min={1}
              max={30}
              value={genCols}
              onChange={(e) => setGenCols(Number(e.target.value))}
              className="w-16 min-h-[38px] px-2 py-1 rounded-lg border border-[#CBD5E1] bg-white font-mono tabular-nums"
            />
          </label>
          <SelectDropdown
            variant="compact"
            value={genType}
            onChange={(e) => setGenType(e.target.value as SeatingType)}
            aria-label="Generated seat type"
          >
            <option value="DEDICATED">DEDICATED</option>
            <option value="FLEXIBLE">FLEXIBLE</option>
          </SelectDropdown>
          <SelectDropdown
            variant="compact"
            value={genZone}
            onChange={(e) => setGenZone(e.target.value as SeatZone)}
            aria-label="Generated seat zone"
          >
            {(Object.keys(ZONE_LABELS) as SeatZone[]).map((z) => (
              <option key={z} value={z}>
                {ZONE_LABELS[z]}
              </option>
            ))}
          </SelectDropdown>
          <button
            type="button"
            disabled={isSavingLayout}
            onClick={() => void handleQuickGenerate()}
            className="min-h-[38px] px-4 rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
          >
            Generate
          </button>
        </div>
      )}

      {/* Main Zoomable Heatmap View */}
      {activeTab === "map" ? (
        <SeatGrid
          floor={selectedFloor}
          seats={floorSeats}
          layouts={isEditing ? draftLayouts : activeFloorLayouts}
          statusFilter={statusFilter}
          roomFilter={roomFilter}
          typeFilter={typeFilter}
          zoneFilter={zoneFilter}
          selectedSeatId={inspectedSeatId || undefined}
          onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
          isEditing={isEditing}
          activeRoomId={activeRoomId || undefined}
          onSelectRoom={(id) => setActiveRoomId(id)}
          onRenameRoom={handleRenameRoom}
          onDeleteRoom={(id) => void handleDeleteRoom(id)}
          onAddRow={handleAddRow}
          onRemoveRow={handleRemoveRow}
          onAddCol={handleAddCol}
          onRemoveCol={handleRemoveCol}
          activeBrush={activeBrush}
          onMoveOrSwapCell={handleMoveOrSwapCell}
          onCellClickEdit={handleCellClickEdit}
          onEditSeatMeta={handleOpenEditSeatMeta}
          onQuickSetSeatType={handleQuickSetSeatType}
        />
      ) : (
        <LockersAndWaitlistPanel
          tenantId={currentTenantId}
          userRole={currentRole}
          floor={selectedFloor}
          shift={currentShift}
          seats={seats}
          students={students}
          onNotify={showToast}
        />
      )}

      {/* Seat Details Drawer */}
      {inspectedSeat && !isEditing && (
        <SeatDetailModal
          isOpen={!!inspectedSeat}
          onClose={() => setInspectedSeatId(null)}
          seat={inspectedSeat}
          shift={currentShift}
          occupantStudent={occupantStudent}
          onOpenReassign={() => setIsReassignOpen(true)}
          onOpenMaintenance={() => setIsMaintenanceOpen(true)}
        />
      )}

      {/* Reassign Seat Modal */}
      {inspectedSeat && (
        <SeatReassignModal
          isOpen={isReassignOpen}
          onClose={() => setIsReassignOpen(false)}
          currentSeat={inspectedSeat}
          student={occupantStudent}
          availableSeats={availableTargetSeats.filter(
            (s) => s.id !== inspectedSeat.id
          )}
          onConfirmReassign={handleConfirmReassign}
        />
      )}

      {/* Maintenance Toggle Modal */}
      {inspectedSeat && (
        <SeatMaintenanceModal
          isOpen={isMaintenanceOpen}
          onClose={() => setIsMaintenanceOpen(false)}
          seat={inspectedSeat}
          onToggleMaintenance={handleToggleMaintenance}
        />
      )}

      {/* Edit Seat Properties Drawer (Customize Mode) */}
      <Drawer
        isOpen={Boolean(editingSeatMeta)}
        onClose={() => setEditingSeatMeta(null)}
        title={`Edit Seat ${editingSeatMeta?.seatCode ?? ""}`}
        subtitle="Update desk code, zone, or seating type before saving layout."
      >
        <form onSubmit={handleApplySeatMeta} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Seat Code
            </label>
            <input
              type="text"
              value={metaSeatCode}
              onChange={(e) => setMetaSeatCode(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm text-[#0D2137] dark:text-slate-100"
              required
            />
          </div>

          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Study Zone
            </label>
            <SelectDropdown
              value={metaZone}
              onChange={(e) => setMetaZone(e.target.value as SeatZone)}
              aria-label="Select study zone"
            >
              {(Object.keys(ZONE_LABELS) as SeatZone[]).map((z) => (
                <option key={z} value={z}>
                  {ZONE_LABELS[z]}
                </option>
              ))}
            </SelectDropdown>
          </div>

          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Seat Type
            </label>
            <SelectDropdown
              value={metaType}
              onChange={(e) => setMetaType(e.target.value as SeatingType)}
              aria-label="Select seat type"
            >
              <option value="DEDICATED">DEDICATED</option>
              <option value="FLEXIBLE">FLEXIBLE</option>
            </SelectDropdown>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingSeatMeta(null)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] text-[#475569] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
            >
              Apply Changes
            </button>
          </div>
        </form>
      </Drawer>

      {/* Fixed Bottom Legend Bar (Outside Map Component: Bottom on Desktop, Above BottomNav on Mobile) */}
      {activeTab === "map" && (
        <div
          data-testid="seat-legend-bar"
          className="fixed inset-x-0 lg:left-64 bottom-[calc(59px+env(safe-area-inset-bottom))] lg:bottom-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-[#E2E8F0] dark:border-slate-800 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-x-3.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden whitespace-nowrap text-xs text-[#475569] dark:text-slate-300 min-w-0">
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-[#22C55E] bg-white inline-block" />
              Vacant
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-[#16A34A] bg-[#16A34A] inline-block" />
              Selected
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-[#E2E8F0] bg-[#E2E8F0] inline-block" />
              Occupied
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-[#F59E0B] bg-[#FEF3C7] inline-block" />
              Expiring
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-[#CBD5E1] bg-[#F1F5F9] inline-block" />
              Blocked
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-3.5 rounded-[3px] border border-dashed border-[#22C55E] bg-white inline-block" />
              FLEXIBLE
            </span>
          </div>

          <div className="shrink-0 font-mono tabular-nums text-xs font-semibold text-[#0D2137] dark:text-slate-100 whitespace-nowrap pl-2 border-l border-[#E2E8F0] sm:border-l-0 sm:pl-0">
            {isEditing
              ? `${floorSeats.length} desks`
              : `${scopedCounts.vacant} / ${scopedCounts.total} Vacant`}
          </div>
        </div>
      )}
    </div>
  );
}
