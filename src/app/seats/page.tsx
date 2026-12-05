"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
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
  Calendar,
  Plus,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import type {
  LayoutCellType,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { SeatStatusFilterType } from "@/components/seats/SeatFilterBar";
import { SeatGrid } from "@/components/seats/SeatGrid";
import { SeatDetailModal } from "@/components/seats/SeatDetailModal";
import { SeatReassignModal } from "@/components/seats/SeatReassignModal";
import { SeatMaintenanceModal } from "@/components/seats/SeatMaintenanceModal";
import { LockersAndWaitlistPanel } from "@/components/seats/LockersAndWaitlistPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { SummaryBar, SummaryBarItem } from "@/components/ui/SummaryBar";
import { FilterChips } from "@/components/ui/FilterChips";
import { SearchInput } from "@/components/ui/SearchInput";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Drawer } from "@/components/ui/Drawer";
import { useSheetDragToDismiss } from "@/components/ui/useSheetDragToDismiss";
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

export default function SeatMapPage() {
  const {
    seats,
    shifts,
    students,
    activeSessions,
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

  const [activeTab, setActiveTab] = useState<"map" | "lockers" | "waitlist">("map");
  const [statusFilter, setStatusFilter] = useState<SeatStatusFilterType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [isReassignOpen, setIsReassignOpen] = useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [floors, setFloors] = useState<number[]>([1]);
  const [isEditing, setIsEditing] = useState(false);
  const [draftLayouts, setDraftLayouts] = useState<RoomLayout[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [draftNewSeats, setDraftNewSeats] = useState<Seat[]>([]);
  const [draftSeatUpdates, setDraftSeatUpdates] = useState<SeatMetaUpdate[]>([]);
  const [activeBrush, setActiveBrush] = useState<"MOVE" | LayoutCellType | "CLEAR">(
    "MOVE"
  );
  const [editingSeatMeta, setEditingSeatMeta] = useState<Seat | null>(null);
  const [metaSeatCode, setMetaSeatCode] = useState("");
  const [metaZone, setMetaZone] = useState<SeatZone>("AC_SILENT");
  const [metaType, setMetaType] = useState<SeatingType>("DEDICATED");

  const [showQuickGen, setShowQuickGen] = useState(false);
  const [genRows, setGenRows] = useState(5);
  const [genCols, setGenCols] = useState(8);
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const [vacantStartDate, setVacantStartDate] = useState<string>("2026-12-06");
  const [vacantEndDate, setVacantEndDate] = useState<string>("2026-12-06");
  const [vacantZoneFilter, setVacantZoneFilter] = useState<string>("ALL");
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setVacantStartDate(today);
    setVacantEndDate(today);
  }, []);
  const [showVacantFinder, setShowVacantFinder] = useState(false);
  const vacantSheetDrag = useSheetDragToDismiss(showVacantFinder, () =>
    setShowVacantFinder(false)
  );
  const [vacantResult, setVacantResult] = useState<{
    vacantCount: number;
    seats: Array<{ id: string; seatCode: string; floor: number; zone?: SeatZone }>;
  } | null>(null);
  const [isCheckingVacant, setIsCheckingVacant] = useState(false);

  const handleFindVacant = useCallback(async () => {
    setIsCheckingVacant(true);
    try {
      const effectiveEnd =
        vacantEndDate >= vacantStartDate ? vacantEndDate : vacantStartDate;
      const params = new URLSearchParams({
        shiftId: selectedShiftId,
        startDate: vacantStartDate,
        endDate: effectiveEnd,
        floor: String(selectedFloor),
      });
      if (vacantZoneFilter !== "ALL") {
        params.set("zone", vacantZoneFilter);
      }
      const res = await fetch(`/api/seats/vacant?${params.toString()}`, {
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          vacantCount: number;
          vacantSeats: Array<{
            id: string;
            seatCode: string;
            floor: number;
            zone?: SeatZone;
          }>;
        };
        setVacantResult({
          vacantCount: data.vacantCount,
          seats: data.vacantSeats,
        });
      } else {
        showToast("Could not check vacant seats.", "error");
      }
    } finally {
      setIsCheckingVacant(false);
    }
  }, [
    selectedShiftId,
    vacantStartDate,
    vacantEndDate,
    selectedFloor,
    vacantZoneFilter,
    currentTenantId,
    currentRole,
    showToast,
  ]);

  useEffect(() => {
    if (!showVacantFinder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowVacantFinder(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showVacantFinder]);

  const currentShift = shifts.find((sh) => sh.id === selectedShiftId) || shifts[0];

  // Apply draft seat property updates locally while editing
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

  const liveCheckedInStudentIds = useMemo(
    () => new Set(activeSessions.map((sess) => sess.studentId)),
    [activeSessions]
  );

  // Operational metrics for SummaryBar & FilterChips
  const metrics = useMemo(() => {
    const total = floorSeats.length;
    const available = floorSeats.filter((s) => s.status === "AVAILABLE").length;
    const occupied = floorSeats.filter((s) => s.status === "OCCUPIED").length;
    const expiring = floorSeats.filter((s) => s.status === "EXPIRING").length;
    const blocked = floorSeats.filter((s) => s.status === "BLOCKED").length;
    const filled = occupied + expiring;
    const occupancyPct = total > 0 ? Math.round((filled / total) * 100) : 0;
    const inHallNow = floorSeats.filter(
      (s) => s.currentStudentId && liveCheckedInStudentIds.has(s.currentStudentId)
    ).length;

    return {
      total,
      available,
      occupied,
      expiring,
      blocked,
      filled,
      occupancyPct,
      inHallNow,
    };
  }, [floorSeats, liveCheckedInStudentIds]);

  const summaryItems: SummaryBarItem[] = [
    {
      label: `Floor ${selectedFloor} Occupancy`,
      value: `${metrics.occupancyPct}%`,
      subLabel: `${metrics.filled} of ${metrics.total} desks assigned`,
    },
    {
      label: "Vacant Desks",
      value: metrics.available,
      subLabel: currentShift ? currentShift.name : "Ready to admit",
      tone: metrics.available > 0 ? "ok" : "warn",
    },
    {
      label: "Expiring / Dues",
      value: metrics.expiring,
      subLabel: metrics.expiring > 0 ? "Needs follow-up" : "All clear",
      tone: metrics.expiring > 0 ? "warn" : "default",
    },
    {
      label: "In Hall Now",
      value: metrics.inHallNow,
      subLabel:
        metrics.blocked > 0
          ? `${metrics.blocked} under maintenance`
          : "Live check-ins",
    },
  ];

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

  const handleStartEdit = () => {
    const cloned = JSON.parse(JSON.stringify(activeFloorLayouts)) as RoomLayout[];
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

    const isNewDraftSeat = draftNewSeats.some((s) => s.id === editingSeatMeta.id);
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
    if (activeBrush === "MOVE") return;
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
        zone: "AC_SILENT",
        rowIndex: row,
        colIndex: col,
        rowLabel: rowChar,
        isActive: true,
        type: "DEDICATED",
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
    id: "MOVE" | LayoutCellType | "CLEAR";
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "MOVE", label: "Move / Edit", icon: Move },
    { id: "SEAT", label: "+ Seat", icon: Armchair },
    { id: "DOOR", label: "Door", icon: DoorOpen },
    { id: "RECEPTION", label: "Desk", icon: Monitor },
    { id: "PILLAR", label: "Pillar", icon: Columns3 },
    { id: "LOCKER_BANK", label: "Lockers", icon: Lock },
    { id: "CLEAR", label: "Clear", icon: Eraser },
  ];

  return (
    <div className="space-y-5">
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

      {/* Calm Operational Summary Bar */}
      {activeTab === "map" && !isEditing && <SummaryBar items={summaryItems} />}

      {/* Context Controls + Search + Status FilterChips */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Select floor"
            value={selectedFloor}
            disabled={isEditing}
            onChange={(f) => setSelectedFloor(f)}
            options={availableFloors.map((f) => ({
              value: f,
              label: `Floor ${f}`,
            }))}
          />

          <SelectDropdown
            variant="compact"
            value={selectedShiftId}
            onChange={(e) => setSelectedShiftId(e.target.value)}
            aria-label="Select shift"
            containerClassName="w-full sm:w-auto sm:min-w-[230px]"
          >
            {shifts.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name} ({sh.startTime} – {sh.endTime})
              </option>
            ))}
          </SelectDropdown>

          {activeTab === "map" && !isEditing && (
            <>
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search seat code or student..."
                className="flex-1 min-w-[200px]"
                endAdornment={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-xs font-semibold text-[#64748B] hover:text-[#0D2137] px-2 py-1 cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : undefined
                }
              />

              <button
                type="button"
                onClick={() => setShowVacantFinder(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#00A896] hover:text-[#008F80] text-[#0D2137] dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Calendar className="w-4 h-4 text-[#00A896]" />
                <span>Find Vacant</span>
              </button>
            </>
          )}
        </div>

        {activeTab === "map" && !isEditing && (
          <FilterChips
            ariaLabel="Filter seats by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: "All Desks", count: metrics.total },
              {
                value: "AVAILABLE",
                label: "Available",
                count: metrics.available,
              },
              { value: "OCCUPIED", label: "Occupied", count: metrics.occupied },
              { value: "EXPIRING", label: "Expiring", count: metrics.expiring },
              {
                value: "MAINTENANCE",
                label: "Blocked",
                count: metrics.blocked,
              },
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

      {/* Quick Generate Range Bar */}
      {isEditing && showQuickGen && (
        <div className="bg-[#F8FAFC] dark:bg-slate-900 rounded-xl border border-[#E2E8F0] dark:border-slate-800 p-3.5 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-[#0D2137] dark:text-slate-200">
            Quick Generate Active Room (Floor {selectedFloor}):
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

      {/* Main View */}
      {activeTab === "map" ? (
        <SeatGrid
          floor={selectedFloor}
          seats={floorSeats}
          layouts={isEditing ? draftLayouts : activeFloorLayouts}
          statusFilter={statusFilter}
          searchQuery={searchQuery}
          liveCheckedInStudentIds={liveCheckedInStudentIds}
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
              Allocation Type
            </label>
            <SelectDropdown
              value={metaType}
              onChange={(e) => setMetaType(e.target.value as SeatingType)}
              aria-label="Select allocation type"
            >
              <option value="DEDICATED">Dedicated (Reserved Desk)</option>
              <option value="FLEXIBLE">Flexible (Floating Desk)</option>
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

      {/* Vacant-Slot Finder Sheet/Modal (SEAT-10) */}
      {showVacantFinder && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D2137]/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowVacantFinder(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Find Vacant Seats"
            onClick={(e) => e.stopPropagation()}
            style={vacantSheetDrag.sheetStyle}
            className="w-full sm:max-w-lg bg-white dark:bg-slate-900 text-[#0D2137] dark:text-slate-100 rounded-t-3xl sm:rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-2xl max-h-[88dvh] overflow-y-auto px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 animate-in slide-in-from-bottom-4 duration-200"
          >
            <div
              aria-hidden="true"
              {...vacantSheetDrag.handleProps}
              className="py-2 -mx-2 flex justify-center touch-none select-none cursor-grab active:cursor-grabbing sm:hidden"
            >
              <span className="w-10 h-1 rounded-full bg-[#CBD5E1] dark:bg-slate-700" />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0D2137] dark:text-slate-100">
                  Vacant Slot Finder
                </h3>
                <p className="text-xs text-[#5E7279] dark:text-slate-400 mt-0.5">
                  Check conflict-free desk availability for any date range, shift, and zone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVacantFinder(false)}
                aria-label="Close"
                className="hidden sm:flex min-w-[44px] min-h-[44px] -mt-1 -mr-2 items-center justify-center rounded-xl text-[#64748B] hover:text-[#0D2137] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  aria-label="Vacant slot start date"
                  value={vacantStartDate}
                  onChange={(e) => setVacantStartDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-slate-100 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  aria-label="Vacant slot end date"
                  value={vacantEndDate}
                  min={vacantStartDate}
                  onChange={(e) => setVacantEndDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-[#0D2137] dark:text-slate-100 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1">
                  Zone Filter
                </label>
                <SelectDropdown
                  value={vacantZoneFilter}
                  onChange={(e) => setVacantZoneFilter(e.target.value)}
                  aria-label="Filter vacant seats by zone"
                  containerClassName="w-full"
                >
                  <option value="ALL">All Zones on Floor {selectedFloor}</option>
                  {(Object.keys(ZONE_LABELS) as SeatZone[]).map((z) => (
                    <option key={z} value={z}>
                      {ZONE_LABELS[z]}
                    </option>
                  ))}
                </SelectDropdown>
              </div>
            </div>

            {vacantResult && (
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-800/70 border border-[#E2E8F0] dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0D2137] dark:text-slate-100">
                    {vacantResult.vacantCount} vacant desk
                    {vacantResult.vacantCount === 1 ? "" : "s"} available
                  </span>
                  <span className="font-mono text-[#64748B] tabular-nums">
                    {currentShift?.name}
                  </span>
                </div>

                {vacantResult.seats.length > 0 ? (
                  <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto pt-1">
                    {vacantResult.seats.map((vs) => (
                      <Link
                        key={vs.id}
                        href={`/admissions/new?preselectSeat=${encodeURIComponent(
                          vs.id
                        )}&preselectShift=${encodeURIComponent(selectedShiftId)}`}
                        onClick={() => setShowVacantFinder(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#99E2D8] bg-[#E6F7F5] hover:bg-[#CCFBF1] text-[#006B60] font-mono text-xs font-bold transition-colors"
                      >
                        <span>{vs.seatCode}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    No desks are open for that shift and date range. Try another shift or join the waitlist.
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={isCheckingVacant}
              onClick={() => void handleFindVacant()}
              className="w-full min-h-[44px] rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold cursor-pointer"
            >
              {isCheckingVacant ? "Checking Availability..." : "Check Availability"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
