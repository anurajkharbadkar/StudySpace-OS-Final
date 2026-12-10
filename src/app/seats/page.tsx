"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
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
  const [lockersCount, setLockersCount] = useState<number | undefined>(undefined);
  const [waitlistCount, setWaitlistCount] = useState<number | undefined>(undefined);
  const [isEditing, setIsEditing] = useState(false);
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
      const headers = {
        "x-tenant-id": currentTenantId,
        "x-user-role": currentRole,
      };
      const [res, lRes, wRes] = await Promise.all([
        fetch("/api/seats/layout", { headers }),
        fetch("/api/lockers", { headers }),
        fetch("/api/waitlist", { headers }),
      ]);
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
      if (lRes.ok) {
        const lData = (await lRes.json()) as { lockers?: Array<unknown> };
        setLockersCount((lData.lockers ?? []).length);
      }
      if (wRes.ok) {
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
          floor: selectedFloor,
          roomName: trimmedZone,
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

  const handleFindVacantSlots = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setVacantLoading(true);
    setVacantError(null);
    try {
      const targetShift = vacantShiftId || selectedShiftId || shifts[0]?.id || "";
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
    { id: "SET_DEDICATED", label: "Set DEDICATED", icon: CheckSquare },
    { id: "SET_FLEXIBLE", label: "Set FLEXIBLE", icon: Layers },
    { id: "SEAT", label: "+ Seat", icon: Armchair },
    { id: "DOOR", label: "Door", icon: DoorOpen },
    { id: "RECEPTION", label: "Desk", icon: Monitor },
    { id: "CLEAR", label: "Clear", icon: Eraser },
  ];

  return (
    <div
      className={
        activeTab === "map"
          ? "space-y-2.5 -mb-24 lg:-mb-8"
          : "space-y-4 pb-16 lg:pb-14"
      }
    >
      {/* Unified Seat Matrix Header: Desktop (Title + Underline Tabs + Customize) | Mobile (TopNavbar has Title; Underline Tabs + Icon Customize here) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-5 min-w-0 flex-1">
          <h1 className="hidden lg:block text-xl font-bold tracking-tight text-[#0D2137] dark:text-slate-100 shrink-0">
            {isEditing ? "Editing Layout" : "Seat Matrix"}
          </h1>

          {!isEditing && (
            <SegmentedControl
              variant="underline"
              ariaLabel="Select seat matrix section"
              value={activeTab}
              onChange={(t) => setActiveTab(t)}
              options={[
                { value: "map", label: "Floor Map" },
                { value: "lockers", label: "Lockers", count: lockersCount },
                { value: "waitlist", label: "Waitlist", count: waitlistCount },
              ]}
            />
          )}
        </div>

        {activeTab === "map" && !isEditing && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (!vacantShiftId) setVacantShiftId(selectedShiftId || shifts[0]?.id || "");
                setShowVacantFinder(true);
              }}
              aria-label="Find vacant slots"
              title="Find vacant slots"
              className="min-h-[34px] min-w-[34px] lg:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[#0D2137] dark:text-slate-100 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#00A896]" />
              <span className="hidden lg:inline">Vacant Slots</span>
            </button>

            {(hasUserPermission("SEAT_LAYOUT_EDIT") ||
              hasUserPermission("SETTINGS_MODIFY")) && (
              <button
                type="button"
                onClick={handleStartEdit}
                aria-label="Customize layout"
                title="Customize layout"
                className="min-h-[34px] min-w-[34px] lg:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 text-[#0D2137] dark:text-slate-100 text-xs font-semibold cursor-pointer shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#00A896]" />
                <span className="hidden lg:inline">Customize</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Two-Tier Filter Bar (Hidden while customizing) */}
      {!isEditing && (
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
        {activeTab === "map" && (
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
      )}

      {/* Floor Layout Studio Toolbar (Customize Mode Only — matches 2-bar design consistency) */}
      {isEditing && (
        <div className="space-y-2 text-xs">
          {/* Bar 1: Zone/Floor Actions (scrollable left) + Pinned Cancel/Save (no scroll, icon-only on mobile) */}
          <div className="flex items-center justify-between gap-2 pb-0.5">
            <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={() => setIsAddZoneOpen(true)}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F8FAFC] text-[#0D2137] dark:text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Add Zone</span>
              </button>
              <button
                type="button"
                disabled={isSavingLayout}
                onClick={() => void handleAddFloor()}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F8FAFC] text-[#0D2137] dark:text-slate-100 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Add Floor</span>
              </button>
              {availableFloors.length > 1 && (
                <button
                  type="button"
                  disabled={isSavingLayout}
                  onClick={() => void handleDeleteFloor()}
                  className="min-h-[34px] px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Floor {selectedFloor}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="Cancel"
                title="Cancel"
                onClick={handleCancelEdit}
                className="min-h-[34px] min-w-[34px] sm:min-w-0 inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC] font-semibold cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Cancel</span>
              </button>
              <button
                type="button"
                aria-label="Save Layout"
                title="Save Layout"
                disabled={isSavingLayout}
                onClick={() => void handleSaveLayout()}
                className="min-h-[34px] min-w-[34px] sm:min-w-0 inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 rounded-lg bg-[#00A896] hover:bg-[#008f80] disabled:opacity-60 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">
                  {isSavingLayout ? "Saving..." : "Save Layout"}
                </span>
              </button>
            </div>
          </div>

          {/* Bar 2: Pill Tool Selectors (matches FilterChips rhythm) */}
          <div className="flex items-center gap-1.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
            {editTools.map((tool) => {
              const Icon = tool.icon;
              const active = activeBrush === tool.id;
              const isPaletteDraggable =
                tool.id === "SEAT" ||
                tool.id === "DOOR" ||
                tool.id === "RECEPTION";
              return (
                <button
                  key={tool.id}
                  type="button"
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
                  className={`min-h-[32px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                    isPaletteDraggable ? "active:cursor-grabbing" : ""
                  } ${
                    active
                      ? "bg-[#0D2137] text-white dark:bg-slate-100 dark:text-slate-900"
                      : "bg-[#F1F5F9] dark:bg-slate-800 text-[#475569] dark:text-slate-300 hover:bg-[#E2E8F0]"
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
              className={`min-h-[32px] shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-medium cursor-pointer transition-colors ${
                showQuickGen
                  ? "bg-[#00A896] text-white"
                  : "bg-[#F1F5F9] dark:bg-slate-800 text-[#0D2137] dark:text-slate-200 hover:bg-[#E2E8F0]"
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Generate Range</span>
            </button>
          </div>
        </div>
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
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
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
              <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
                Rows (A–Z)
              </label>
              <input
                type="number"
                min={1}
                max={26}
                value={genRows}
                onChange={(e) => setGenRows(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
                Seats per Row
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={genCols}
                onChange={(e) => setGenCols(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Aisle After Column(s)
            </label>
            <input
              type="text"
              placeholder="e.g. 4 (or leave blank for no aisle)"
              value={genAisleAfter}
              onChange={(e) => setGenAisleAfter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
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
            <button
              type="button"
              onClick={() => setShowQuickGen(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] text-[#475569] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingLayout}
              className="min-h-[44px] px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
            >
              Generate into Canvas
            </button>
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
        <form onSubmit={(e) => void handleAddRoom(e)} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Zone Name
            </label>
            <input
              type="text"
              placeholder="e.g. Silent Wing, Window Pods, Cabin Area"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0D2137] focus:outline-hidden focus:border-[#00A896]"
              required
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
                Initial Rows
              </label>
              <input
                type="number"
                min={2}
                max={20}
                value={newZoneRows}
                onChange={(e) => setNewZoneRows(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
                Initial Cols
              </label>
              <input
                type="number"
                min={2}
                max={24}
                value={newZoneCols}
                onChange={(e) => setNewZoneCols(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddZoneOpen(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] text-[#475569] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingLayout}
              className="min-h-[44px] px-5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
            >
              {isSavingLayout ? "Creating..." : "Create Zone"}
            </button>
          </div>
        </form>
      </Drawer>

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
      ) : (
        <LockersAndWaitlistPanel
          tenantId={currentTenantId}
          userRole={currentRole}
          floor={selectedFloor}
          shift={currentShift}
          seats={seats}
          students={students}
          onNotify={showToast}
          initialTab={activeTab === "waitlist" ? "waitlist" : "lockers"}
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
        subtitle="Seat code is auto-derived from row & column. Update zone or seating type below."
      >
        <form onSubmit={handleApplySeatMeta} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Seat Code (Auto-derived)
            </label>
            <div className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/60 font-mono text-sm text-[#475569] dark:text-slate-300 flex items-center justify-between">
              <span>{metaSeatCode}</span>
              <span className="text-[11px] font-sans text-[#64748B]">
                Row &amp; Column
              </span>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#0D2137] dark:text-slate-200 mb-1.5">
              Zone (Inherited from Canvas Section)
            </label>
            <div className="w-full min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/60 text-xs font-medium text-[#475569] dark:text-slate-300 flex items-center justify-between">
              <span>{formatZoneLabel(metaZone)}</span>
              <span className="text-[11px] text-[#64748B]">
                Edit on Zone header
              </span>
            </div>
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

      {/* Vacant-Slot Finder Drawer (SEAT-10) */}
      <Drawer
        isOpen={showVacantFinder}
        onClose={() => setShowVacantFinder(false)}
        title="Vacant-Slot Finder"
        subtitle="Check free seats across any date range & shift"
      >
        <form onSubmit={(e) => void handleFindVacantSlots(e)} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Shift</label>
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
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Floor</label>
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
              <label className="block font-semibold text-slate-700 mb-1">From Date</label>
              <input
                type="date"
                value={vacantStartDate}
                onChange={(e) => setVacantStartDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">To Date</label>
              <input
                type="date"
                value={vacantEndDate}
                onChange={(e) => setVacantEndDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono text-base sm:text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={vacantLoading}
            className="w-full min-h-[44px] rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
          >
            {vacantLoading ? "Checking availability..." : "Search Vacant Desks"}
          </button>

          {vacantError && (
            <p className="text-red-600 font-semibold">{vacantError}</p>
          )}

          {vacantResults && (
            <div className="pt-2 space-y-2 border-t border-slate-200">
              <p className="font-semibold text-slate-700">
                {vacantResults.length} free {vacantResults.length === 1 ? "seat" : "seats"} available
              </p>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {vacantResults.slice(0, 40).map((s) => (
                  <div key={s.id} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                    <div>
                      <span className="font-mono font-bold text-[#0D2137]">{s.seatCode}</span>
                      <span className="ml-2 text-slate-500">
                        Floor {s.floor} · {formatZoneLabel(s.zone)}
                      </span>
                    </div>
                    <a
                      href={`/admissions/new?mode=quick&preselectSeat=${encodeURIComponent(s.id)}&preselectShift=${encodeURIComponent(vacantShiftId || selectedShiftId)}`}
                      className="text-[#00877A] font-semibold hover:underline shrink-0"
                    >
                      Admit
                    </a>
                  </div>
                ))}
                {vacantResults.length === 0 && (
                  <p className="p-4 text-center text-slate-500">
                    No free seats match that date range and shift.
                  </p>
                )}
              </div>
            </div>
          )}
        </form>
      </Drawer>

      {/* Fixed Bottom Legend Bar (Outside Map Component: Bottom on Desktop, Above BottomNav on Mobile) */}
      {activeTab === "map" && (
        <div
          data-testid="seat-legend-bar"
          className="fixed inset-x-0 lg:left-64 bottom-[calc(59px+env(safe-area-inset-bottom))] lg:bottom-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-[#E2E8F0] dark:border-slate-800 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-x-3.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden whitespace-nowrap text-xs text-[#475569] dark:text-slate-300 min-w-0">
            {isEditing ? (
              <>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-[3px] border border-[#22C55E] bg-white inline-block" />
                  DEDICATED
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-[3px] border border-dashed border-[#22C55E] bg-white inline-block" />
                  FLEXIBLE
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-[3px] border border-dashed border-slate-300 bg-white inline-block" />
                  Empty / Aisle
                </span>
              </>
            ) : (
              <>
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
              </>
            )}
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
