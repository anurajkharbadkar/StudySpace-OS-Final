"use client";

import React, { Suspense, useState, useEffect, useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  SlidersHorizontal,
  Check,
  X,
  Grid3X3,
  Search,
  Building2,
  Lock,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import type {
  RoomLayout,
  Seat,
  SeatZone,
  SeatingType,
} from "@/types";
import { SeatStatusFilterType } from "@/components/seats/SeatFilterBar";
import { SeatGrid, SeatMapSkeleton } from "@/components/seats/SeatGrid";
import type {
  SeatMapCustomizerActions,
  SeatMapCustomizerState,
} from "@/components/seats/SeatMapCustomizer";
import {
  getEffectiveMaxSeats,
  getSaasPlanByTier,
} from "@/lib/domain/subscription-plans";

const SeatMapBuilder = dynamic(
  () => import("@/components/seats/SeatMapBuilder").then((m) => m.SeatMapBuilder),
  { ssr: false }
);
const SeatMapCustomizer = dynamic(
  () => import("@/components/seats/SeatMapCustomizer").then((m) => m.SeatMapCustomizer),
  { ssr: false }
);
const SeatDetailModal = dynamic(
  () => import("@/components/seats/SeatDetailModal").then((m) => m.SeatDetailModal),
  { ssr: false }
);
const SeatReassignModal = dynamic(
  () => import("@/components/seats/SeatReassignModal").then((m) => m.SeatReassignModal),
  { ssr: false }
);
const SeatMaintenanceModal = dynamic(
  () =>
    import("@/components/seats/SeatMaintenanceModal").then(
      (m) => m.SeatMaintenanceModal
    ),
  { ssr: false }
);
const TransferSeatModal = dynamic(
  () =>
    import("@/components/students/StudentActionModals").then(
      (m) => m.TransferSeatModal
    ),
  { ssr: false }
);
import { Section } from "@/components/ui/Section";
import { SubpageHeader } from "@/components/ui/SubpageHeader";
import { Button, buttonClasses } from "@/components/ui/Button";
import { FilterChips } from "@/components/ui/FilterChips";
import { StickyScrollRail } from "@/components/ui/StickyScrollRail";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { Drawer } from "@/components/ui/Drawer";
import {
  deriveDefaultRoomLayoutFromSeats,
  formatZoneLabel,
} from "@/lib/domain/seat-layout";
import { findStudentsOnArchivedSeats } from "@/lib/domain/seat-occupancy";

type QuickChipId =
  | "ALL"
  | "RESERVED"
  | "ROTATIONAL"
  | "AVAILABLE"
  | "OCCUPIED"
  | "EXPIRING"
  | "MAINTENANCE";

interface SeatLayoutSnapshot {
  layouts: RoomLayout[];
  floors: number[];
  occupiedSeatCountsByRoom: Record<string, number>;
  occupiedSeatCodes: string[];
  lockersCount?: number;
  waitlistCount?: number;
}

const canUseSeatLayoutSessionCache =
  typeof window !== "undefined" &&
  process.env.NODE_ENV !== "test" &&
  !process.env.VITEST;

const seatLayoutSnapshotCache = new Map<string, SeatLayoutSnapshot>();

function SeatMapContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setupParam = searchParams.get("setup") === "1";
  const tabParam = searchParams.get("tab");
  const branchParam = searchParams.get("branchId");
  const statusParamRaw = (searchParams.get("status") || "").toUpperCase();
  const statusParam: SeatStatusFilterType | null =
    statusParamRaw === "ALL" ||
    statusParamRaw === "AVAILABLE" ||
    statusParamRaw === "OCCUPIED" ||
    statusParamRaw === "EXPIRING" ||
    statusParamRaw === "BLOCKED"
      ? (statusParamRaw as SeatStatusFilterType)
      : null;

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
    isHydrating,
    isAuthReady,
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

  const [statusFilter, setStatusFilter] = useState<SeatStatusFilterType>(
    statusParam ?? "ALL"
  );

  useEffect(() => {
    if (statusParam) {
      setStatusFilter(statusParam);
    }
  }, [statusParam]);
  const [roomFilter, setRoomFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | SeatingType>("ALL");
  const [zoneFilter, setZoneFilter] = useState<"ALL" | SeatZone>("ALL");

  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [isReassignOpen, setIsReassignOpen] = useState(false);
  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);
  const [archivedTransferStudentId, setArchivedTransferStudentId] = useState<string | null>(null);

  const [layouts, setLayouts] = useState<RoomLayout[]>([]);
  const [floors, setFloors] = useState<number[]>([1]);
  const [occupiedSeatCountsByRoom, setOccupiedSeatCountsByRoom] = useState<
    Record<string, number>
  >({});
  const [occupiedSeatCodes, setOccupiedSeatCodes] = useState<string[]>([]);
  const [lockersCount, setLockersCount] = useState<number | undefined>(undefined);
  const [waitlistCount, setWaitlistCount] = useState<number | undefined>(undefined);
  const [loadedLayoutKey, setLoadedLayoutKey] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  const currentLayoutKey = `${currentTenantId}:${currentRole}:${layoutFetchBranchId || "ALL"}`;
  const cachedSnapshot = canUseSeatLayoutSessionCache
    ? seatLayoutSnapshotCache.get(currentLayoutKey)
    : undefined;
  const isContextLoading = isHydrating === true || isAuthReady === false;
  const hasStateForCurrentKey = loadedLayoutKey === currentLayoutKey;
  const activeLayouts = hasStateForCurrentKey
    ? layouts
    : cachedSnapshot?.layouts ?? [];
  const activeFloors = hasStateForCurrentKey
    ? floors
    : cachedSnapshot?.floors ?? [1];
  const activeOccupiedSeatCountsByRoom = hasStateForCurrentKey
    ? occupiedSeatCountsByRoom
    : cachedSnapshot?.occupiedSeatCountsByRoom ?? {};
  const activeOccupiedSeatCodes = hasStateForCurrentKey
    ? occupiedSeatCodes
    : cachedSnapshot?.occupiedSeatCodes ?? [];
  const activeLockersCount = hasStateForCurrentKey
    ? lockersCount
    : cachedSnapshot?.lockersCount;
  const activeWaitlistCount = hasStateForCurrentKey
    ? waitlistCount
    : cachedSnapshot?.waitlistCount;
  const isLoadingMap = (!hasStateForCurrentKey || isContextLoading) && !cachedSnapshot;
  const customizerActionsRef = useRef<SeatMapCustomizerActions | null>(null);
  const [customizerState, setCustomizerState] = useState<SeatMapCustomizerState>({
    isSaving: false,
    hasUnsavedChanges: false,
    selectedFloor: 1,
    deskCount: 0,
  });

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

  const rawFloorSeats = branchFilteredSeats.filter(
    (s) => s.floor === selectedFloor && s.isActive !== false
  );
  const floorSeats = rawFloorSeats.map((s) =>
    getSeatForShift(s, selectedShiftId)
  );

  // Reset room filter when switching floors if room no longer exists on that floor
  const savedFloorLayouts = activeLayouts.filter((l) => l.floor === selectedFloor);
  const activeFloorLayouts: RoomLayout[] = isLoadingMap
    ? []
    : savedFloorLayouts.length > 0
    ? savedFloorLayouts
    : [
        deriveDefaultRoomLayoutFromSeats(
          rawFloorSeats,
          selectedFloor,
          currentTenantId
        ),
      ];

  const availableFloorZones = useMemo(
    () =>
      Array.from(
        new Set([
          ...floorSeats.map((s) => s.zone).filter(Boolean),
          ...activeFloorLayouts
            .map((l) => l.zone)
            .filter((z): z is string => Boolean(z)),
        ])
      ),
    [floorSeats, activeFloorLayouts]
  );

  useEffect(() => {
    if (isLoadingMap) return;
    if (
      roomFilter !== "ALL" &&
      !activeFloorLayouts.some((r) => r.id === roomFilter)
    ) {
      setRoomFilter("ALL");
    }
  }, [isLoadingMap, roomFilter, activeFloorLayouts]);

  useEffect(() => {
    if (isLoadingMap) return;
    if (zoneFilter !== "ALL" && !availableFloorZones.includes(zoneFilter)) {
      setZoneFilter("ALL");
    }
  }, [isLoadingMap, zoneFilter, availableFloorZones]);

  const seatRoomZoneById = useMemo(() => {
    const map = new Map<string, SeatZone>();
    for (const r of activeFloorLayouts) {
      if (!r.zone) continue;
      for (const c of r.cells) {
        if (c.cellType === "SEAT" && c.seatId) {
          map.set(c.seatId, r.zone);
        }
      }
    }
    return map;
  }, [activeFloorLayouts]);

  const matchesSeatStatus = (s: Seat, status: SeatStatusFilterType) => {
    if (status === "AVAILABLE") return s.status === "AVAILABLE";
    if (status === "OCCUPIED") return s.status === "OCCUPIED";
    if (status === "EXPIRING") return s.status === "EXPIRING";
    if (status === "MAINTENANCE") return s.status === "BLOCKED";
    return true;
  };

  const roomAndZoneSeats = useMemo(() => {
    const visibleRoomLayouts =
      !isEditing && roomFilter !== "ALL"
        ? activeFloorLayouts.filter((r) => r.id === roomFilter)
        : activeFloorLayouts;
    const roomSeatIds = new Set(
      visibleRoomLayouts.flatMap((r) =>
        r.cells.filter((c) => c.cellType === "SEAT" && c.seatId).map((c) => c.seatId!)
      )
    );
    return floorSeats.filter((s) => {
      if (roomFilter !== "ALL" && !roomSeatIds.has(s.id)) return false;
      if (zoneFilter !== "ALL") {
        const effectiveZone = s.zone ?? seatRoomZoneById.get(s.id);
        if (effectiveZone !== zoneFilter) return false;
      }
      return true;
    });
  }, [floorSeats, activeFloorLayouts, isEditing, roomFilter, zoneFilter, seatRoomZoneById]);

  const scopedCounts = useMemo(() => {
    const matching = roomAndZoneSeats.filter((s) => {
      if (!matchesSeatStatus(s, statusFilter)) return false;
      if (typeFilter !== "ALL" && s.type !== typeFilter) return false;
      return true;
    });
    return {
      total: matching.length,
      vacant: matching.filter((s) => s.status === "AVAILABLE").length,
    };
  }, [roomAndZoneSeats, statusFilter, typeFilter]);

  const counts = useMemo(() => {
    const seatsForTypeChips =
      statusFilter === "ALL"
        ? roomAndZoneSeats
        : roomAndZoneSeats.filter((s) => matchesSeatStatus(s, statusFilter));
    const seatsForStatusChips =
      typeFilter === "ALL"
        ? roomAndZoneSeats
        : roomAndZoneSeats.filter((s) => s.type === typeFilter);
    return {
      total: roomAndZoneSeats.length,
      dedicated: seatsForTypeChips.filter((s) => s.type === "RESERVED").length,
      flexible: seatsForTypeChips.filter((s) => s.type === "ROTATIONAL").length,
      available: seatsForStatusChips.filter((s) => s.status === "AVAILABLE").length,
      occupied: seatsForStatusChips.filter((s) => s.status === "OCCUPIED").length,
      expiring: seatsForStatusChips.filter((s) => s.status === "EXPIRING").length,
      blocked: seatsForStatusChips.filter((s) => s.status === "BLOCKED").length,
    };
  }, [roomAndZoneSeats, statusFilter, typeFilter]);

  const activeQuickChips: QuickChipId[] =
    typeFilter === "ALL" && statusFilter === "ALL"
      ? ["ALL"]
      : [
          ...(typeFilter !== "ALL" ? [typeFilter as QuickChipId] : []),
          ...(statusFilter !== "ALL" ? [statusFilter as QuickChipId] : []),
        ];

  const activeQuickChip: QuickChipId = activeQuickChips[0] ?? "ALL";

  const handleQuickChipChange = (chip: QuickChipId) => {
    if (chip === "ALL") {
      setTypeFilter("ALL");
      setStatusFilter("ALL");
      return;
    }
    if (chip === "RESERVED" || chip === "ROTATIONAL") {
      setTypeFilter((prev) => (prev === chip ? "ALL" : chip));
      return;
    }
    setStatusFilter((prev) => (prev === chip ? "ALL" : chip));
  };

  const inspectedRawSeat = inspectedSeatId
    ? branchFilteredSeats.find((s) => s.id === inspectedSeatId)
    : null;
  const inspectedSeat = inspectedRawSeat
    ? getSeatForShift(inspectedRawSeat, selectedShiftId)
    : null;

  const occupantStudent = inspectedSeat?.currentStudentId
    ? students.find((st) => st.id === inspectedSeat.currentStudentId)
    : undefined;

  const availableTargetSeats = branchFilteredSeats
    .filter((s) => s.isActive !== false)
    .map((s) => getSeatForShift(s, selectedShiftId))
    .filter((s) => s.status === "AVAILABLE");

  const loadLayouts = useCallback(async () => {
    const requestKey = `${currentTenantId}:${currentRole}:${layoutFetchBranchId || "ALL"}`;
    const prevCached = canUseSeatLayoutSessionCache
      ? seatLayoutSnapshotCache.get(requestKey)
      : undefined;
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
      let nextLayouts = prevCached?.layouts ?? [];
      let nextFloors = prevCached?.floors ?? [1];
      let nextOccupiedByRoom = prevCached?.occupiedSeatCountsByRoom ?? {};
      let nextOccupiedCodes = prevCached?.occupiedSeatCodes ?? [];
      let nextLockersCount = prevCached?.lockersCount;
      let nextWaitlistCount = prevCached?.waitlistCount;

      if (res.ok) {
        const data = (await res.json()) as {
          layouts?: RoomLayout[];
          floors?: number[];
          occupiedSeatCountsByRoom?: Record<string, number>;
          occupiedSeatCodes?: string[];
        };
        nextLayouts = data.layouts ?? [];
        nextOccupiedByRoom = data.occupiedSeatCountsByRoom ?? {};
        nextOccupiedCodes = data.occupiedSeatCodes ?? [];
        if (Array.isArray(data.floors) && data.floors.length > 0) {
          nextFloors = data.floors;
        }
        setLayouts(nextLayouts);
        setOccupiedSeatCountsByRoom(nextOccupiedByRoom);
        setOccupiedSeatCodes(nextOccupiedCodes);
        setFloors(nextFloors);
      }
      if (lRes && lRes.ok) {
        const lData = (await lRes.json()) as { lockers?: Array<unknown> };
        nextLockersCount = (lData.lockers ?? []).length;
        setLockersCount(nextLockersCount);
      }
      if (wRes && wRes.ok) {
        const wData = (await wRes.json()) as {
          waitlist?: Array<{ status?: string }>;
        };
        nextWaitlistCount = (wData.waitlist ?? []).filter(
          (w) => w.status === "WAITING"
        ).length;
        setWaitlistCount(nextWaitlistCount);
      }
      if (res.ok && canUseSeatLayoutSessionCache) {
        seatLayoutSnapshotCache.set(requestKey, {
          layouts: nextLayouts,
          floors: nextFloors,
          occupiedSeatCountsByRoom: nextOccupiedByRoom,
          occupiedSeatCodes: nextOccupiedCodes,
          lockersCount: nextLockersCount,
          waitlistCount: nextWaitlistCount,
        });
      }
    } catch {
      // Fallback to derived layout
    } finally {
      setLoadedLayoutKey(requestKey);
    }
  }, [currentTenantId, currentRole, layoutFetchBranchId, modules?.lockers, modules?.waitlist]);

  useEffect(() => {
    if (isAuthReady === false) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadLayouts();
    });
    return () => {
      active = false;
    };
  }, [isAuthReady, loadLayouts]);

  const availableFloors = Array.from(
    new Set([
      ...activeFloors,
      ...activeLayouts.map((l) => l.floor),
      ...branchFilteredSeats.filter((s) => s.isActive !== false).map((s) => s.floor),
    ])
  )
    .filter((f) => f >= 1)
    .sort((a, b) => a - b);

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

  const canEditMap =
    hasUserPermission("SEAT_LAYOUT_EDIT") ||
    hasUserPermission("SETTINGS_MODIFY");
  const canAllocateSeat = hasUserPermission("SEAT_ALLOCATE");
  const activeBranchSeatCount = branchFilteredSeats.filter(
    (s) => s.isActive !== false
  ).length;
  const archivedSeatAssignments = useMemo(
    () =>
      findStudentsOnArchivedSeats(
        students,
        seats,
        defaultBranchId,
        currentBranchId
      ),
    [students, seats, defaultBranchId, currentBranchId]
  );
  const archivedTransferStudent = archivedTransferStudentId
    ? archivedSeatAssignments.find((a) => a.student.id === archivedTransferStudentId)?.student ?? null
    : null;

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
          onBack={() => {
            if (activeBranchSeatCount === 0) {
              setIsEditing(false);
            } else {
              customizerActionsRef.current?.cancel();
            }
          }}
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
                  onClick={() => customizerActionsRef.current?.cancel()}
                >
                  <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Cancel</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  aria-label="Save Layout"
                  title="Save Layout"
                  disabled={customizerState.isSaving}
                  onClick={() => void customizerActionsRef.current?.save()}
                >
                  <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span>{customizerState.isSaving ? "Saving..." : "Save"}</span>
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
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <h1 className="font-display text-price sm:text-page-title font-bold tracking-tight text-ink truncate lg:shrink-0">
              Seat Map
            </h1>
            <div className="hidden lg:flex items-center gap-2">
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
                  <span>Lockers{activeLockersCount !== undefined ? ` (${activeLockersCount})` : ""}</span>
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
                  <span>Waitlist{activeWaitlistCount !== undefined ? ` (${activeWaitlistCount})` : ""}</span>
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
                onClick={() => setIsEditing(true)}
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
                <option value="RESERVED">Reserved</option>
                <option value="ROTATIONAL">Rotational</option>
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
                {availableFloorZones.map((z) => (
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
          activeValues={activeQuickChips}
          onChange={handleQuickChipChange}
          options={[
            { value: "ALL", label: "All", count: counts.total },
            { value: "RESERVED", label: "Reserved", count: counts.dedicated },
            { value: "ROTATIONAL", label: "Rotational", count: counts.flexible },
            { value: "AVAILABLE", label: "Vacant", count: counts.available },
            { value: "OCCUPIED", label: "Occupied", count: counts.occupied },
            { value: "EXPIRING", label: "Expiring", count: counts.expiring },
            { value: "MAINTENANCE", label: "Blocked", count: counts.blocked },
          ]}
        />
      </div>
      </StickyScrollRail>
      )}

      {/* Unified Customize Seat Map or Empty / View Mode */}
      {isLoadingMap ? (
        <div data-guide="seats-grid">
          <SeatMapSkeleton />
        </div>
      ) : isEditing && activeBranchSeatCount === 0 ? (
        <SeatMapBuilder
          embedded
          tenantId={currentTenantId}
          branchId={effectiveBranchId}
          branchName={activeBranchObj?.name || "Main Branch"}
          branches={branches.filter((b) => b.isActive !== false)}
          canSwitchBranch={currentRole === "OWNER" || currentRole === "LIBRARY_OWNER"}
          onSelectBranch={(nextId) => setCurrentBranchId(nextId)}
          existingLayouts={activeLayouts.filter(
            (l) => !effectiveBranchId || !l.branchId || l.branchId === effectiveBranchId
          )}
          existingSeats={branchFilteredSeats.filter((s) => s.isActive !== false)}
          occupiedSeatCountsByRoom={activeOccupiedSeatCountsByRoom}
          occupiedSeatCodes={activeOccupiedSeatCodes}
          maxSeats={
            tenantMeta?.subscriptionMaxSeats ??
            (tenantMeta?.subscriptionPlan
              ? getEffectiveMaxSeats(
                  tenantMeta.subscriptionPlan,
                  tenantMeta.subscriptionExtraSeats
                )
              : undefined)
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
        <SeatMapCustomizer
          tenantId={currentTenantId}
          branchId={effectiveBranchId}
          currentRole={currentRole}
          layouts={activeLayouts}
          seats={branchFilteredSeats}
          floors={activeFloors}
          selectedFloor={selectedFloor}
          onSelectedFloorChange={setSelectedFloor}
          mapSeatForDisplay={(seat) => getSeatForShift(seat, selectedShiftId)}
          statusFilter={statusFilter}
          roomFilter={roomFilter}
          typeFilter={typeFilter}
          zoneFilter={zoneFilter}
          selectedSeatId={inspectedSeatId || undefined}
          onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
          actionsRef={customizerActionsRef}
          onStateChange={setCustomizerState}
          onRefreshLayouts={async () => {
            await Promise.all([loadLayouts(), retryHydration()]);
          }}
          onClose={() => setIsEditing(false)}
          showToast={showToast}
        />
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
                onClick={() => setIsEditing(true)}
              >
                <Building2 className="w-4 h-4" />
                <span>Create Seat Map</span>
              </Button>
            </div>
          )}
        </Section>
      ) : (
      <div data-guide="seats-grid" className="space-y-3">
        {archivedSeatAssignments.length > 0 && (
          <div
            role="status"
            className="rounded-control bg-warn-bg border border-warn/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-caption"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-fg">
                  {archivedSeatAssignments.length}{" "}
                  {archivedSeatAssignments.length === 1
                    ? "active member is on an archived seat"
                    : "active members are on archived seats"}
                </p>
                <p className="text-fg-2 truncate">
                  {archivedSeatAssignments
                    .slice(0, 4)
                    .map((a) => `${a.student.fullName} (${a.archivedSeatCode})`)
                    .join(", ")}
                  {archivedSeatAssignments.length > 4
                    ? ` +${archivedSeatAssignments.length - 4} more`
                    : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {canAllocateSeat && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setArchivedTransferStudentId(archivedSeatAssignments[0].student.id)
                  }
                >
                  Reassign {archivedSeatAssignments[0].student.fullName.split(/\s+/)[0]}
                </Button>
              )}
              <Link
                href="/students?filter=needs_action"
                className={buttonClasses({ variant: "ghost", size: "sm" })}
              >
                Review students
              </Link>
            </div>
          </div>
        )}
        <SeatGrid
          floor={selectedFloor}
          seats={floorSeats}
          layouts={activeFloorLayouts}
          statusFilter={statusFilter}
          roomFilter={roomFilter}
          typeFilter={typeFilter}
          zoneFilter={zoneFilter}
          shifts={shiftsEnabled ? shifts : []}
          students={students}
          selectedSeatId={inspectedSeatId || undefined}
          onSelectSeat={(seat) => setInspectedSeatId(seat.id)}
          isEditing={false}
        />
        </div>
      )}

      {archivedTransferStudent && (
        <TransferSeatModal
          isOpen={Boolean(archivedTransferStudent)}
          onClose={() => setArchivedTransferStudentId(null)}
          student={archivedTransferStudent}
          students={students}
          seats={seats}
          onSubmit={async (newSeatId) => {
            const res = await reassignSeat(archivedTransferStudent.id, newSeatId, {
              reason: "Moved from archived floor seat to active seat map",
            });
            showToast(
              res.message || "Seat assigned.",
              res.success ? "success" : "error"
            );
            if (res.success) {
              setArchivedTransferStudentId(null);
            }
          }}
        />
      )}

      {/* Seat Details Drawer */}
      {inspectedSeat && !isEditing && (
        <SeatDetailModal
          isOpen={!!inspectedSeat}
          onClose={() => setInspectedSeatId(null)}
          seat={inspectedSeat}
          shift={currentShift}
          shifts={shiftsEnabled ? shifts : []}
          onSelectShift={shiftsEnabled ? (shiftId) => setSelectedShiftId(shiftId) : undefined}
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
          className={`fixed inset-x-0 lg:left-[72px] xl:left-[232px] lg:bottom-0 z-20 bg-surface border-t border-line px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3 ${
            isEditing
              ? "bottom-0 pb-[calc(0.625rem+env(safe-area-inset-bottom))]"
              : "bottom-[calc(59px+env(safe-area-inset-bottom))]"
          }`}
        >
          <div className="flex items-center gap-x-3.5 overflow-x-auto scroll-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden whitespace-nowrap text-caption text-fg-2 min-w-0 pr-5 [mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)] sm:pr-0 sm:[mask-image:none]">
            {isEditing ? (
              <>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm border border-line-strong bg-surface inline-block" />
                  Reserved
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="w-3.5 h-3.5 rounded-sm border border-dashed border-line-strong bg-surface inline-block" />
                  Rotational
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
                  Rotational
                </span>
                {shiftsEnabled && shifts.length > 1 && (
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <span className="relative w-3.5 h-3.5 rounded-seat-sm border-[1.5px] border-line-strong bg-line inline-block">
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-2 h-0.5 rounded-pill bg-accent" />
                    </span>
                    Shared shifts
                  </span>
                )}
              </>
            )}
          </div>

          <div className="shrink-0 tabular-nums text-caption font-semibold text-fg whitespace-nowrap pl-2 border-l border-line sm:border-l-0 sm:pl-0">
            {isEditing
              ? `${customizerState.deskCount} desks`
              : `${scopedCounts.vacant} / ${scopedCounts.total} Vacant`}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SeatMapPage() {
  return (
    <Suspense fallback={<SeatMapSkeleton />}>
      <SeatMapContent />
    </Suspense>
  );
}
