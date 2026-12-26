"use client";

import React, { Suspense, useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  SlidersHorizontal,
  Save,
  Check,
  X,
  Move,
  Armchair,
  DoorOpen,
  Monitor,
  Eraser,
  Wand2,
  Grid3X3,
  Plus,
  Trash2,
  CheckSquare,
  Layers,
  Search,
  Building2,
  Lock,
  Clock,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import type {
  LayoutCellType,
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { SeatStatusFilterType } from "@/components/seats/SeatFilterBar";
import { SeatGrid, type SeatEditBrush } from "@/components/seats/SeatGrid";
import { SeatMapBuilder } from "@/components/seats/SeatMapBuilder";
import { getSaasPlanByTier } from "@/lib/domain/subscription-plans";
import { SeatDetailModal } from "@/components/seats/SeatDetailModal";
import { SeatReassignModal } from "@/components/seats/SeatReassignModal";
import { SeatMaintenanceModal } from "@/components/seats/SeatMaintenanceModal";
import { Section } from "@/components/ui/Section";
import { PageHeader } from "@/components/ui/PageHeader";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FilterChips } from "@/components/ui/FilterChips";
import { StickyScrollRail } from "@/components/ui/StickyScrollRail";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Drawer } from "@/components/ui/Drawer";
import {
  deriveDefaultRoomLayoutFromSeats,
  deriveRoomSeatAssignments,
  deriveSeatCodeFromRowCol,
  formatZoneLabel,
  generateRoomLayoutByRange,
} from "@/lib/domain/seat-layout";

type SeatMetaUpdate = {
  id: string;
  seatCode?: string;
  rowLabel?: string;
  rowIndex?: number;
  colIndex?: number;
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

function SeatMapContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setupParam = searchParams.get("setup") === "1";
  const tabParam = searchParams.get("tab");
  const branchParam = searchParams.get("branchId");

  const {
    seats,
    shifts,
    shiftsEnabled,
    modules,
    students,
    branches,
    currentBranchId,
    setCurrentBranchId,
    selectedShiftId,
    setSelectedShiftId,
    selectedFloor,
    setSelectedFloor,
    toggleSeatMaintenance,
    reassignSeat,
    getSeatForShift,
    currentTenantId,
    tenantMeta,
    currentRole,
    hasUserPermission,
    retryHydration,
    showToast,
  } = useStudySpace();

  const defaultBranchId =
    branches.find((b) => b.isDefault)?.id || branches[0]?.id || "";
  const effectiveBranchId =
    currentBranchId && currentBranchId !== "ALL"
      ? currentBranchId
      : defaultBranchId;
  const activeBranchObj =
    branches.find((b) => b.id === effectiveBranchId) || branches[0] || null;
  const layoutFetchBranchId =
    currentBranchId === "ALL" ? "ALL" : effectiveBranchId;

  const [statusFilter, setStatusFilter] = useState<SeatStatusFilterType>("ALL");
  const [roomFilter, setRoomFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | SeatingType>("ALL");
  const [zoneFilter, setZoneFilter] = useState<"ALL" | SeatZone>("ALL");

  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [isReassignOpen, setIsReassignOpen] = useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [floors, setFloors] = useState<number[]>([1]);
  const [occupiedSeatCountsByRoom, setOccupiedSeatCountsByRoom] = useState<
    Record<string, number>
  >({});
  const [occupiedSeatCodes, setOccupiedSeatCodes] = useState<string[]>([]);
  const [lockersCount, setLockersCount] = useState<number | undefined>(undefined);
  const [waitlistCount, setWaitlistCount] = useState<number | undefined>(undefined);
  const [isEditing, setIsEditing] = useState(false);
  const [showMobileBuilder, setShowMobileBuilder] = useState(false);
  const [draftLayouts, setDraftLayouts] = useState<RoomLayout[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [draftNewSeats, setDraftNewSeats] = useState<Seat[]>([]);
  const [draftSeatUpdates, setDraftSeatUpdates] = useState<SeatMetaUpdate[]>(
    []
  );
  const [activeBrush, setActiveBrush] = useState<SeatEditBrush>("MOVE");
  const [draggingPaletteType, setDraggingPaletteType] =
    useState<LayoutCellType | null>(null);
  const [editingSeatMeta, setEditingSeatMeta] = useState<Seat | null>(null);
  const [metaSeatCode, setMetaSeatCode] = useState("");
  const [metaZone, setMetaZone] = useState<SeatZone>("AC_SILENT");
  const [metaType, setMetaType] = useState<SeatingType>("DEDICATED");

  const [showQuickGen, setShowQuickGen] = useState(false);
  const [genRows, setGenRows] = useState(5);
  const [genCols, setGenCols] = useState(8);

  // Vacant-Slot Finder Drawer (SEAT-10)
  const [showVacantFinder, setShowVacantFinder] = useState(false);
  const [vacantShiftId, setVacantShiftId] = useState<string>("");
  const [vacantStartDate, setVacantStartDate] = useState<string>(() =>
    new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)
  );
  const [vacantEndDate, setVacantEndDate] = useState<string>(() => {
    const d = new Date(Date.now() + 330 * 60_000 + 30 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [vacantFloor, setVacantFloor] = useState<string>("ALL");
  const [vacantLoading, setVacantLoading] = useState(false);
  const [vacantResults, setVacantResults] = useState<Seat[] | null>(null);
  const [vacantError, setVacantError] = useState<string | null>(null);
  const [genAisleAfter, setGenAisleAfter] = useState("4");
  const [genType, setGenType] = useState<SeatingType>("DEDICATED");
  const [genZone, setGenZone] = useState<SeatZone>("General");
  const [genTargetRoomId, setGenTargetRoomId] = useState<string>("");
  const [isAddZoneOpen, setIsAddZoneOpen] = useState(false);
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneRows, setNewZoneRows] = useState(4);
  const [newZoneCols, setNewZoneCols] = useState(6);
  const [isSavingLayout, setIsSavingLayout] = useState(false);

  const currentShift =
    shifts.find((sh) => sh.id === selectedShiftId) || shifts[0];

  useEffect(() => {
    if (
      branchParam &&
      branches.some((b) => b.id === branchParam) &&
      currentBranchId !== branchParam
    ) {
      setCurrentBranchId(branchParam);
    }
  }, [branchParam, branches, currentBranchId, setCurrentBranchId]);

  useEffect(() => {
    if (setupParam) {
      setIsEditing(true);
      setShowMobileBuilder(true);
      return;
    }
    if (tabParam === "lockers") {
      router.replace("/lockers");
      return;
    }
    if (tabParam === "waitlist") {
      router.replace("/waitlist");
    }
  }, [setupParam, tabParam, router]);

  const branchFilteredSeats = useMemo(() => {
    if (currentBranchId === "ALL" || branches.length === 0) return seats;
    return seats.filter((s) => (s.branchId || defaultBranchId) === currentBranchId);
  }, [seats, currentBranchId, branches.length, defaultBranchId]);

  const mergedSeats = useMemo(() => {
    const updateMap = new Map(draftSeatUpdates.map((u) => [u.id, u]));
    return [
      ...branchFilteredSeats.map((s) => {
        const u = updateMap.get(s.id);
        return u ? { ...s, ...u } : s;
      }),
      ...draftNewSeats.map((s) => {
        const u = updateMap.get(s.id);
        return u ? { ...s, ...u } : s;
      }),
    ];
  }, [branchFilteredSeats, draftNewSeats, draftSeatUpdates]);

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
      const headers = {
        "x-tenant-id": currentTenantId,
        "x-user-role": currentRole,
      };
      const layoutQuery = layoutFetchBranchId
        ? `?branchId=${encodeURIComponent(layoutFetchBranchId)}`
        : "";
      const [res, lRes, wRes] = await Promise.all([
        fetch(`/api/seats/layout${layoutQuery}`, { headers }),
        modules?.lockers !== false ? fetch("/api/lockers", { headers }) : Promise.resolve(null),
        modules?.waitlist !== false ? fetch("/api/waitlist", { headers }) : Promise.resolve(null),
      ]);
      if (res.ok) {
        const data = (await res.json()) as {
          layouts?: RoomLayout[];
          floors?: number[];
          occupiedSeatCountsByRoom?: Record<string, number>;
          occupiedSeatCodes?: string[];
        };
        setLayouts(data.layouts ?? []);
        setOccupiedSeatCountsByRoom(data.occupiedSeatCountsByRoom ?? {});
        setOccupiedSeatCodes(data.occupiedSeatCodes ?? []);
        if (Array.isArray(data.floors) && data.floors.length > 0) {
          setFloors(data.floors);
        }
      }
      if (lRes && lRes.ok) {
        const lData = (await lRes.json()) as { lockers?: Array<unknown> };
        setLockersCount((lData.lockers ?? []).length);
      }
      if (wRes && wRes.ok) {
        const wData = (await wRes.json()) as {
          waitlist?: Array<{ status?: string }>;
        };
        setWaitlistCount(
          (wData.waitlist ?? []).filter((w) => w.status === "WAITING").length
        );
      }
    } catch {
      // Fallback to derived layout
    }
  }, [currentTenantId, currentRole, layoutFetchBranchId, modules?.lockers, modules?.waitlist]);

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
      ...branchFilteredSeats.filter((s) => s.isActive !== false).map((s) => s.floor),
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

  const syncAutoDerivedCodesForRooms = useCallback(
    (layouts: RoomLayout[]) => {
      const derivedBySeatId = new Map<
        string,
        { seatCode: string; rowLabel: string; rowIndex: number; colIndex: number }
      >();
      layouts.forEach((room, roomIdx) => {
        const roomMap = deriveRoomSeatAssignments(
          room,
          selectedFloor,
          roomIdx + 1
        );
        roomMap.forEach((val, seatId) => derivedBySeatId.set(seatId, val));
      });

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
          const isNew = draftNewSeats.some((ns) => ns.id === seatId);
          if (isNew) return;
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

  const handleApplySeatMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeatMeta) return;

    const isNewDraftSeat = draftNewSeats.some(
      (s) => s.id === editingSeatMeta.id
    );
    if (isNewDraftSeat) {
      setDraftNewSeats((prev) =>
        prev.map((s) =>
          s.id === editingSeatMeta.id ? { ...s, type: metaType } : s
        )
      );
    } else {
      setDraftSeatUpdates((prev) => {
        const existing = prev.find((u) => u.id === editingSeatMeta.id);
        const next: SeatMetaUpdate = {
          ...(existing ?? { id: editingSeatMeta.id }),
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

    // Any dragged component (SEAT, DOOR, RECEPTION) replaces target cell component in-place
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
          cells: [
            ...filtered,
            { ...sourceCell, row: adjToRow, col: adjToCol },
          ],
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
      const { seatCode, rowLabel } = deriveSeatCodeFromRowCol({
        row,
        seatOrderInRow: col + 1,
        floor: selectedFloor,
        roomIndexOnFloor: roomIndex,
      });
      const targetZone: SeatZone =
        targetRoom.zone ??
        (() => {
          const firstCell = targetRoom.cells.find(
            (c) => c.cellType === "SEAT" && c.seatId
          );
          return (
            (firstCell?.seatId
              ? floorSeats.find((s) => s.id === firstCell.seatId)?.zone
              : undefined) ?? "AC_SILENT"
          );
        })();
      const newSeat: Seat = {
        id: `seat-${currentTenantId}-f${selectedFloor}-${Date.now()}-${row}-${col}`,
        tenantId: currentTenantId,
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
      targetRoom.cells.map((c) => c.seatId).filter((id): id is string => Boolean(id))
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
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          action: "ADD_ROOM",
          branchId: effectiveBranchId || undefined,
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
      await loadLayouts();
      setDraftLayouts((prev) => [...prev, createdZone]);
      setActiveRoomId(createdZone.id);
      setIsAddZoneOpen(false);
      setNewZoneName("");
      showToast(
        `Added "${createdZone.name}" to Floor ${selectedFloor}.`,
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
          branchId: effectiveBranchId || undefined,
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
          branchId: effectiveBranchId || undefined,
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
          branchId: effectiveBranchId || undefined,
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
            branchId: effectiveBranchId || undefined,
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
      tenantId: currentTenantId,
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

    // Deactivate old unoccupied seats in this zone and replace with generated draft seats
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
      id: `seat-${currentTenantId}-f${selectedFloor}-${stamp}-${idx}`,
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

  const handleConfirmReassign = (
    studentId: string,
    newSeatId: string,
    options?: { effectiveDate?: string; zonePriceDeltaPaise?: number; reason?: string }
  ) => {
    const res = reassignSeat(studentId, newSeatId, options);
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

  const handleConfirmAssignExisting = async (
    studentId: string,
    targetSeatId: string,
    options?: { reason?: string }
  ) => {
    const res = await Promise.resolve(
      reassignSeat(studentId, targetSeatId, options)
    );
    if (res.success) {
      showToast(res.message, "success");
      setInspectedSeatId(targetSeatId);
    } else {
      showToast(res.message || "Could not assign seat to student.", "error");
    }
    return res;
  };

  const handleFindVacantSlots = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setVacantLoading(true);
    setVacantError(null);
    try {
      const targetShift = shiftsEnabled
        ? vacantShiftId || selectedShiftId || shifts[0]?.id || ""
        : "ALL";
      const params = new URLSearchParams({
        shiftId: targetShift,
        startDate: vacantStartDate,
        endDate: vacantEndDate,
      });
      if (vacantFloor !== "ALL") params.set("floor", vacantFloor);
      const res = await fetch(`/api/seats/vacant?${params.toString()}`, {
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
      });
      const data = (await res.json()) as {
        success?: boolean;
        vacantSeats?: Seat[];
        error?: string;
      };
      if (!res.ok || !data.success) {
        setVacantError(data.error || "Could not query vacant slots.");
        return;
      }
      setVacantResults(data.vacantSeats ?? []);
    } catch {
      setVacantError("Network error while checking vacant slots.");
    } finally {
      setVacantLoading(false);
    }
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

      const newSeat: Seat = {
        id: `seat-${currentTenantId}-f${selectedFloor}-${Date.now()}-${row}-${col}`,
        tenantId: currentTenantId,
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

  const editTools: Array<{
    id: SeatEditBrush;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "MOVE", label: "Move / Edit", icon: Move },
    { id: "SET_DEDICATED", label: "Set Dedicated", icon: CheckSquare },
    { id: "SET_FLEXIBLE", label: "Set Floating", icon: Layers },
    { id: "SEAT", label: "+ Seat", icon: Armchair },
    { id: "DOOR", label: "Door", icon: DoorOpen },
    { id: "RECEPTION", label: "Desk", icon: Monitor },
    { id: "CLEAR", label: "Clear", icon: Eraser },
  ];

  const canEditMap =
    hasUserPermission("SEAT_LAYOUT_EDIT") ||
    hasUserPermission("SETTINGS_MODIFY");
  const activeBranchSeatCount = branchFilteredSeats.filter(
    (s) => s.isActive !== false
  ).length;

  useRegisterMobileActions(
    {
      chromeMode: isEditing ? "focused-mobile" : "default",
    },
    [isEditing]
  );

  return (
    <div
      className={
        isEditing
          ? "space-y-4 pb-14"
          : "space-y-2.5 -mb-24 lg:-mb-8"
      }
    >
      {isEditing ? (
        <SubpageHeader
          bleed="default"
          onBack={handleCancelEdit}
          backAriaLabel="Cancel layout editing"
          title="Customize Map"
          subtitle={
            activeBranchSeatCount === 0
              ? activeBranchObj?.name || "Main Branch"
              : `Floor ${selectedFloor}`
          }
          rightActions={
            activeBranchSeatCount > 0 ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Cancel"
                  title="Cancel"
                  onClick={handleCancelEdit}
                >
                  <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Cancel</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  aria-label="Save Layout"
                  title="Save Layout"
                  disabled={isSavingLayout}
                  onClick={() => void handleSaveLayout()}
                >
                  <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span>{isSavingLayout ? "Saving..." : "Save"}</span>
                </Button>
              </>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsEditing(false)}
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span>Close</span>
              </Button>
            )
          }
        />
      ) : (
        /* Unified Seat Map Header */
        <div className="space-y-2.5 lg:space-y-0">
          <h1 className="lg:hidden font-display text-price font-bold tracking-tight text-ink truncate">
            Seat Map
          </h1>
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <h1 className="hidden lg:block text-xl leading-7 font-semibold tracking-tight text-fg shrink-0">
                Seat Map
              </h1>
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pr-4 [mask-image:linear-gradient(to_right,black_calc(100%-16px),transparent)] lg:pr-0 lg:[mask-image:none]">
              {modules?.lockers !== false && (
                <Link
                  href="/lockers"
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                    className: "!min-h-10 lg:!min-h-9 !px-3 whitespace-nowrap shrink-0",
                  })}
                >
                  <Lock className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>Lockers{lockersCount !== undefined ? ` (${lockersCount})` : ""}</span>
                </Link>
              )}
              {modules?.waitlist !== false && (
                <Link
                  href="/waitlist"
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                    className: "!min-h-10 lg:!min-h-9 !px-3 whitespace-nowrap shrink-0",
                  })}
                >
                  <Clock className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span>Waitlist{waitlistCount !== undefined ? ` (${waitlistCount})` : ""}</span>
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!vacantShiftId) setVacantShiftId(selectedShiftId || shifts[0]?.id || "");
                setShowVacantFinder(true);
              }}
              aria-label="Find vacant slots"
              title="Find vacant slots"
              className="!w-11 !h-11 lg:!w-auto lg:!h-auto lg:!min-h-9 !px-0 lg:!px-3"
            >
              <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-accent" />
              <span className="hidden lg:inline">Vacant Slots</span>
            </Button>

            {canEditMap && (
              <Button
                variant="secondary"
                size="sm"
                data-guide="seats-builder-link"
                onClick={() => {
                  if (activeBranchSeatCount === 0) {
                    setShowMobileBuilder(true);
                    setIsEditing(true);
                  } else {
                    setShowMobileBuilder(false);
                    handleStartEdit();
                  }
                }}
                aria-label="Customize layout"
                title="Customize layout"
                className="!w-11 !h-11 lg:!w-auto lg:!h-auto lg:!min-h-9 !px-0 lg:!px-3"
              >
                <SlidersHorizontal className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-accent" />
                <span className="hidden lg:inline">Customize</span>
              </Button>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Two-Tier Filter Bar (Hidden while customizing; stays pinned below TopNavbar) */}
      {!isEditing && (
      <StickyScrollRail>
      <div data-guide="seats-controls" className="space-y-2">
        {/* Bar 1: Floor | Shift, Status, Room, Type, Zone */}
        <div className="flex items-center gap-2 overflow-x-auto scroll-x py-0.5 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] lg:pr-0 lg:[mask-image:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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

          {shiftsEnabled && shifts.length > 0 && (
            <>
              <span
                aria-hidden="true"
                className="w-px h-6 bg-line-strong shrink-0 mx-0.5"
              />

              <SelectDropdown
                variant="compact"
                value={selectedShiftId}
                onChange={(e) => setSelectedShiftId(e.target.value)}
                aria-label="Select shift"
                containerClassName="shrink-0 max-w-[180px] sm:max-w-none"
                className="w-full sm:w-auto"
              >
                {shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.startTime} – {sh.endTime})
                  </option>
                ))}
              </SelectDropdown>
            </>
          )}

          {!isEditing && (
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
                <option value="DEDICATED">Dedicated</option>
                <option value="FLEXIBLE">Floating</option>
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
                {Array.from(
                  new Set([
                    ...floorSeats.map((s) => s.zone).filter(Boolean),
                    ...activeFloorLayouts
                      .map((l) => l.zone)
                      .filter((z): z is string => Boolean(z)),
                  ])
                ).map((z) => (
                  <option key={z} value={z}>
                    {formatZoneLabel(z)}
                  </option>
                ))}
              </SelectDropdown>
            </>
          )}
        </div>

        {/* Bar 2: Quick Selectors */}
        <FilterChips
          ariaLabel="Quick seat selectors"
          value={activeQuickChip}
          onChange={handleQuickChipChange}
          options={[
            { value: "ALL", label: "All", count: counts.total },
            { value: "DEDICATED", label: "Dedicated", count: counts.dedicated },
            { value: "FLEXIBLE", label: "Floating", count: counts.flexible },
            { value: "AVAILABLE", label: "Vacant", count: counts.available },
            { value: "OCCUPIED", label: "Occupied", count: counts.occupied },
            { value: "EXPIRING", label: "Expiring", count: counts.expiring },
            { value: "MAINTENANCE", label: "Blocked", count: counts.blocked },
          ]}
        />
      </div>
      </StickyScrollRail>
      )}

      {/* Redefined Generate Range Drawer (Populates seats into target Zone on draft canvas) */}
      <Drawer
        isOpen={isEditing && showQuickGen}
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
              <label className="block font-semibold text-fg mb-1.5">
                Rows (A–Z)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={26}
                value={genRows}
                onChange={(e) => setGenRows(Number(e.target.value))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-semibold text-fg mb-1.5">
                Seats per Row
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={genCols}
                onChange={(e) => setGenCols(Number(e.target.value))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Aisle After Column(s)
            </label>
            <input
              type="text"
              placeholder="e.g. 4 (or leave blank for no aisle)"
              value={genAisleAfter}
              onChange={(e) => setGenAisleAfter(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Default Seat Type
            </label>
            <SelectDropdown
              value={genType}
              onChange={(e) => setGenType(e.target.value as SeatingType)}
              aria-label="Generated seat type"
            >
              <option value="DEDICATED">DEDICATED</option>
              <option value="FLEXIBLE">FLEXIBLE</option>
            </SelectDropdown>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowQuickGen(false)}>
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
        isOpen={isEditing && isAddZoneOpen}
        onClose={() => setIsAddZoneOpen(false)}
        title={`Create Zone — Floor ${selectedFloor}`}
        subtitle="Define a custom study zone on the floor canvas and add seats under it."
      >
        <form onSubmit={(e) => void handleAddRoom(e)} className="space-y-4 text-secondary">
          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Zone Name
            </label>
            <input
              type="text"
              placeholder="e.g. Silent Wing, Window Pods, Cabin Area"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg mb-1.5">
                Initial Rows
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={20}
                value={newZoneRows}
                onChange={(e) => setNewZoneRows(Number(e.target.value))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-semibold text-fg mb-1.5">
                Initial Cols
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={24}
                value={newZoneCols}
                onChange={(e) => setNewZoneCols(Number(e.target.value))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setIsAddZoneOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSavingLayout}>
              {isSavingLayout ? "Creating..." : "Create Zone"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Unified Customize Seat Map (Left 3-Tab Builder Sidebar + Right Live Canvas) or Empty / View Mode */}
      {isEditing && activeBranchSeatCount === 0 ? (
        <SeatMapBuilder
          embedded
          tenantId={currentTenantId}
          branchId={effectiveBranchId}
          branchName={activeBranchObj?.name || "Main Branch"}
          branches={branches.filter((b) => b.isActive !== false)}
          canSwitchBranch={currentRole === "OWNER" || currentRole === "LIBRARY_OWNER"}
          onSelectBranch={(nextId) => setCurrentBranchId(nextId)}
          existingLayouts={layouts.filter(
            (l) => !effectiveBranchId || !l.branchId || l.branchId === effectiveBranchId
          )}
          existingSeats={branchFilteredSeats.filter((s) => s.isActive !== false)}
          occupiedSeatCountsByRoom={occupiedSeatCountsByRoom}
          occupiedSeatCodes={occupiedSeatCodes}
          maxSeats={
            tenantMeta?.subscriptionPlan
              ? getSaasPlanByTier(tenantMeta.subscriptionPlan).maxSeats
              : undefined
          }
          planName={
            tenantMeta?.subscriptionPlan
              ? getSaasPlanByTier(tenantMeta.subscriptionPlan).name
              : undefined
          }
          otherBranchesSeatCount={
            seats.filter(
              (s) =>
                s.isActive !== false &&
                effectiveBranchId &&
                s.branchId &&
                s.branchId !== effectiveBranchId
            ).length
          }
          onCancel={() => setIsEditing(false)}
          onSuccess={async (res) => {
            if (res.floors.length > 0) {
              setSelectedFloor(res.floors[0]);
            }
            await Promise.all([loadLayouts(), retryHydration()]);
            setIsEditing(false);
            showToast(
              `Seat map ready (${res.seatsCount} seats across ${res.floors.length} floor${
                res.floors.length === 1 ? "" : "s"
              }).`,
              "success"
            );
          }}
        />
      ) : isEditing ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Mobile Collapsible Builder Trigger */}
          <div className="order-1 lg:hidden flex items-center justify-between gap-2 p-3 rounded-card border border-line bg-surface">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">
                Floors, Sizing &amp; Review
              </p>
              <p className="text-caption text-fg-3 truncate">
                Reconfigure floors, room sizing, or numbering
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowMobileBuilder((v) => !v)}
              className="shrink-0"
            >
              {showMobileBuilder ? "Hide Builder" : "Open Builder"}
            </Button>
          </div>

          {/* Right Inspector Panel on Desktop / Expandable on Mobile */}
          <div
            className={`order-2 lg:order-2 ${
              showMobileBuilder ? "block" : "hidden"
            } lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20`}
          >
            <SeatMapBuilder
              embedded
              hidePreview
              tenantId={currentTenantId}
              branchId={effectiveBranchId}
              branchName={activeBranchObj?.name || "Main Branch"}
              branches={branches.filter((b) => b.isActive !== false)}
              canSwitchBranch={currentRole === "OWNER" || currentRole === "LIBRARY_OWNER"}
              onSelectBranch={(nextId) => setCurrentBranchId(nextId)}
              existingLayouts={layouts.filter(
                (l) => !effectiveBranchId || !l.branchId || l.branchId === effectiveBranchId
              )}
              existingSeats={branchFilteredSeats.filter((s) => s.isActive !== false)}
              occupiedSeatCountsByRoom={occupiedSeatCountsByRoom}
              occupiedSeatCodes={occupiedSeatCodes}
              maxSeats={
                tenantMeta?.subscriptionPlan
                  ? getSaasPlanByTier(tenantMeta.subscriptionPlan).maxSeats
                  : undefined
              }
              planName={
                tenantMeta?.subscriptionPlan
                  ? getSaasPlanByTier(tenantMeta.subscriptionPlan).name
                  : undefined
              }
              otherBranchesSeatCount={
                seats.filter(
                  (s) =>
                    s.isActive !== false &&
                    effectiveBranchId &&
                    s.branchId &&
                    s.branchId !== effectiveBranchId
                ).length
              }
              onCancel={handleCancelEdit}
              onSuccess={async (res) => {
                if (res.floors.length > 0) {
                  setSelectedFloor(res.floors[0]);
                }
                await Promise.all([loadLayouts(), retryHydration()]);
                setShowMobileBuilder(false);
                setIsEditing(false);
                showToast(
                  `Seat map updated (${res.seatsCount} seats across ${res.floors.length} floor${
                    res.floors.length === 1 ? "" : "s"
                  }).`,
                  "success"
                );
              }}
            />
          </div>

          {/* Left Main Interactive Canvas on Desktop (Brush Toolbar + SeatGrid) */}
          <div className="order-3 lg:order-1 lg:col-span-7 xl:col-span-8 min-w-0 space-y-3">
            <div className="space-y-2 text-caption">
              <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isSavingLayout}
                  onClick={() => setIsAddZoneOpen(true)}
                  className="shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Add Room</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isSavingLayout}
                  onClick={() => void handleAddFloor()}
                  className="shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-accent" />
                  <span>Add Floor</span>
                </Button>
                {availableFloors.length > 1 && (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={isSavingLayout}
                    onClick={() => void handleDeleteFloor()}
                    className="shrink-0 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Floor {selectedFloor}</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
                {editTools.map((tool) => {
                  const Icon = tool.icon;
                  const active = activeBrush === tool.id;
                  const isPaletteDraggable =
                    tool.id === "SEAT" ||
                    tool.id === "DOOR" ||
                    tool.id === "RECEPTION";
                  return (
                    <Button
                      key={tool.id}
                      type="button"
                      variant={active ? "primary" : "secondary"}
                      size="sm"
                      draggable={isPaletteDraggable}
                      onDragStart={(e) => {
                        if (!isPaletteDraggable) return;
                        const cellType = tool.id as LayoutCellType;
                        setDraggingPaletteType(cellType);
                        e.dataTransfer.setData(
                          "application/studyspace-palette",
                          cellType
                        );
                      }}
                      onDragEnd={() => setDraggingPaletteType(null)}
                      onClick={() => setActiveBrush(tool.id)}
                      className={`!min-h-[36px] lg:!min-h-[32px] shrink-0 whitespace-nowrap !px-3 !py-1 !rounded-full !font-medium ${
                        isPaletteDraggable ? "active:cursor-grabbing" : ""
                      } ${
                        active
                          ? "!bg-chip-active !text-chip-active-fg !border-transparent"
                          : "!bg-sunken !text-fg-2 !border-line hover:!text-fg"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{tool.label}</span>
                    </Button>
                  );
                })}

                <Button
                  type="button"
                  variant={showQuickGen ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setShowQuickGen((prev) => !prev)}
                  className={`!min-h-[36px] lg:!min-h-[32px] shrink-0 whitespace-nowrap !px-3 !py-1 !rounded-full !font-medium ${
                    showQuickGen
                      ? "!bg-accent !text-on-accent !border-accent"
                      : "!bg-sunken !text-fg !border-line hover:!bg-surface"
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Generate Range</span>
                </Button>
              </div>
            </div>

            <SeatGrid
              floor={selectedFloor}
              seats={floorSeats}
              layouts={draftLayouts}
              statusFilter={statusFilter}
              roomFilter={roomFilter}
              typeFilter={typeFilter}
              zoneFilter={zoneFilter}
              selectedSeatId={inspectedSeatId || undefined}
              onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
              isEditing
              activeRoomId={activeRoomId || undefined}
              onSelectRoom={(id) => setActiveRoomId(id)}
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
            />
          </div>
        </div>
      ) : activeBranchSeatCount === 0 ? (
        <Section variant="card" className="p-8 text-center space-y-4 max-w-lg mx-auto my-6">
          <Grid3X3 className="w-10 h-10 text-accent mx-auto" />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-fg">
              No seat map set up for {activeBranchObj?.name || "this branch"}
            </h2>
            <p className="text-caption text-fg-3">
              Enter your floors, rooms, and seat counts or room dimensions to create your library layout in a few steps.
            </p>
          </div>
          {canEditMap && (
            <div className="pt-1 flex justify-center">
              <Button
                size="lg"
                onClick={() => {
                  setShowMobileBuilder(true);
                  setIsEditing(true);
                }}
              >
                <Building2 className="w-4 h-4" />
                <span>Create Seat Map</span>
              </Button>
            </div>
          )}
        </Section>
      ) : (
      <div data-guide="seats-grid">
        <SeatGrid
          floor={selectedFloor}
          seats={floorSeats}
          layouts={activeFloorLayouts}
          statusFilter={statusFilter}
          roomFilter={roomFilter}
          typeFilter={typeFilter}
          zoneFilter={zoneFilter}
          selectedSeatId={inspectedSeatId || undefined}
          onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
          isEditing={false}
          activeRoomId={activeRoomId || undefined}
          onSelectRoom={(id) => setActiveRoomId(id)}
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
        />
        </div>
      )}

      {/* Seat Details Drawer */}
      {inspectedSeat && !isEditing && (
        <SeatDetailModal
          isOpen={!!inspectedSeat}
          onClose={() => setInspectedSeatId(null)}
          seat={inspectedSeat}
          shift={currentShift}
          occupantStudent={occupantStudent}
          students={students}
          onOpenReassign={() => setIsReassignOpen(true)}
          onAssignExisting={handleConfirmAssignExisting}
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
        subtitle="Seat code is auto-derived from row & column. Update zone or seating type below."
      >
        <form onSubmit={handleApplySeatMeta} className="space-y-4 text-secondary">
          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Seat Code (Auto-derived)
            </label>
            <div className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line bg-sunken font-mono text-sm text-fg flex items-center justify-between">
              <span>{metaSeatCode}</span>
              <span className="text-overline font-sans text-fg-3">
                Row &amp; Column
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Zone (Inherited from Canvas Section)
            </label>
            <div className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line bg-sunken text-caption font-medium text-fg-2 flex items-center justify-between">
              <span>{formatZoneLabel(metaZone)}</span>
              <span className="text-overline text-fg-3">
                Edit on Zone header
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-fg mb-1.5">
              Seat Type
            </label>
            <SelectDropdown
              value={metaType}
              onChange={(e) => setMetaType(e.target.value as SeatingType)}
              aria-label="Select seat type"
            >
              <option value="DEDICATED">Dedicated</option>
              <option value="FLEXIBLE">Floating</option>
            </SelectDropdown>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditingSeatMeta(null)}>
              Cancel
            </Button>
            <Button type="submit">Apply Changes</Button>
          </div>
        </form>
      </Drawer>

      {/* Vacant-Slot Finder Drawer (SEAT-10) */}
      <Drawer
        isOpen={showVacantFinder}
        onClose={() => setShowVacantFinder(false)}
        title="Vacant-Slot Finder"
        subtitle={
          shiftsEnabled
            ? "Check free seats across any date range & shift"
            : "Check free seats across any date range"
        }
      >
        <form onSubmit={(e) => void handleFindVacantSlots(e)} className="space-y-3 text-secondary">
          <div className={`grid grid-cols-1 ${shiftsEnabled && shifts.length > 0 ? "sm:grid-cols-2" : ""} gap-3`}>
            {shiftsEnabled && shifts.length > 0 && (
              <div>
                <label className="block font-semibold text-fg mb-1">Shift</label>
                <SelectDropdown
                  fullWidth
                  value={vacantShiftId || selectedShiftId}
                  onChange={(e) => setVacantShiftId(e.target.value)}
                >
                  {shifts.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.name} ({sh.startTime})
                    </option>
                  ))}
                </SelectDropdown>
              </div>
            )}
            <div>
              <label className="block font-semibold text-fg mb-1">Floor</label>
              <SelectDropdown
                fullWidth
                value={vacantFloor}
                onChange={(e) => setVacantFloor(e.target.value)}
              >
                <option value="ALL">All Floors</option>
                {availableFloors.map((f) => (
                  <option key={f} value={String(f)}>
                    Floor {f}
                  </option>
                ))}
              </SelectDropdown>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-fg mb-1">From Date</label>
              <input
                type="date"
                value={vacantStartDate}
                onChange={(e) => setVacantStartDate(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block font-semibold text-fg mb-1">To Date</label>
              <input
                type="date"
                value={vacantEndDate}
                onChange={(e) => setVacantEndDate(e.target.value)}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <Button type="submit" disabled={vacantLoading} size="lg" className="w-full">
            {vacantLoading ? "Checking availability..." : "Search Vacant Desks"}
          </Button>

          {vacantError && (
            <p className="text-bad font-semibold">{vacantError}</p>
          )}

          {vacantResults && (
            <div className="pt-2 space-y-2 border-t border-line">
              <p className="font-semibold text-fg">
                {vacantResults.length} free {vacantResults.length === 1 ? "seat" : "seats"} available
              </p>
              <div className="max-h-60 overflow-y-auto divide-y divide-line border border-line rounded-control">
                {vacantResults.slice(0, 40).map((s) => (
                  <div key={s.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-surface">
                    <div>
                      <span className="font-mono font-semibold text-fg">{s.seatCode}</span>
                      <span className="ml-2 text-fg-3">
                        Floor {s.floor}, {formatZoneLabel(s.zone)}
                      </span>
                    </div>
                    <a
                      href={`/admissions/new?mode=quick&preselectSeat=${encodeURIComponent(s.id)}&preselectShift=${encodeURIComponent(vacantShiftId || selectedShiftId)}`}
                      className={buttonClasses({ variant: "link", size: "sm", className: "shrink-0" })}
                    >
                      Admit
                    </a>
                  </div>
                ))}
                {vacantResults.length === 0 && (
                  <p className="p-4 text-center text-fg-3">
                    No free seats match that date range and shift.
                  </p>
                )}
              </div>
            </div>
          )}
        </form>
      </Drawer>

      {/* Fixed Bottom Legend Bar (Hidden only when configuring initial 0-seat blueprint) */}
      {!(isEditing && activeBranchSeatCount === 0) && (
        <div
          data-testid="seat-legend-bar"
          className="fixed inset-x-0 lg:left-[72px] xl:left-64 bottom-[calc(59px+env(safe-area-inset-bottom))] lg:bottom-0 z-20 bg-surface border-t border-line px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-x-3.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden whitespace-nowrap text-caption text-fg-2 min-w-0 pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] sm:pr-0 sm:[mask-image:none]">
            {isEditing ? (
              <>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm border border-line-strong bg-surface inline-block" />
                  Dedicated
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-line-strong bg-surface inline-block" />
                  Floating
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-line bg-sunken inline-block" />
                  Empty / Aisle
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-ok/70 bg-surface inline-block" />
                  Vacant
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-accent bg-accent inline-block" />
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-line-strong bg-line inline-block" />
                  Occupied
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="relative w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-warn/70 bg-warn-bg inline-block">
                    <span className="absolute top-0.5 right-0.5 w-1 h-1 rounded-full bg-warn" />
                  </span>
                  Expiring
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-line-strong bg-surface seat-blocked-pattern inline-block" />
                  Blocked
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-dashed border-line-strong bg-surface inline-block" />
                  Floating
                </span>
              </>
            )}
          </div>

          <div className="shrink-0 tabular-nums text-caption font-semibold text-fg whitespace-nowrap pl-2 border-l border-line sm:border-l-0 sm:pl-0">
            {isEditing
              ? `${floorSeats.length} desks`
              : `${scopedCounts.vacant} / ${scopedCounts.total} Vacant`}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SeatMapPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[320px] flex items-center justify-center text-caption text-fg-3">
          Loading seat map...
        </div>
      }
    >
      <SeatMapContent />
    </Suspense>
  );
}
