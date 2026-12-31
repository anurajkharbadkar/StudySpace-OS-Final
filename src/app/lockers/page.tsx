"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Grid3X3,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  Wrench,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { SearchBar } from "@/components/ui/SearchBar";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import {
  compareCodes,
  compareNames,
  getStudentUrgencyTier,
  type LockerSortKey,
} from "@/lib/domain/sorting";
import { formatPaise, formatWholeRupees, paiseToRupees } from "@/lib/money";
import type { Locker, Student } from "@/types";

type LockerFilterChip = "ALL" | "AVAILABLE" | "ASSIGNED" | "MAINTENANCE" | "LOST_KEY";

const KEY_STATUS_LABELS: Record<Locker["keyStatus"], string> = {
  AT_DESK: "Key at desk",
  WITH_STUDENT: "Key with member",
  LOST: "Key lost",
};

const LOCKER_STATUS_LABELS: Record<Locker["status"], string> = {
  AVAILABLE: "Available",
  ASSIGNED: "Assigned",
  MAINTENANCE: "Maintenance",
};

export default function LockersPage() {
  const router = useRouter();
  const {
    seats,
    students,
    branches,
    currentBranchId,
    currentTenantId,
    currentRole,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canManageLockers = hasUserPermission("LOCKER_MANAGE");
  const canConfigureLockers = hasUserPermission("SETTINGS_MODIFY");

  const defaultBranchId =
    branches.find((b) => b.isDefault)?.id || branches[0]?.id || "";
  const effectiveBranchId =
    currentBranchId && currentBranchId !== "ALL"
      ? currentBranchId
      : defaultBranchId;

  const [lockers, setLockers] = useState<Locker[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<LockerFilterChip>("ALL");
  const [floorFilter, setFloorFilter] = useState<string>("ALL");

  // Create Batch Drawer state
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [createFloor, setCreateFloor] = useState(1);
  const [createPrefix, setCreatePrefix] = useState("L-");
  const [createStartNum, setCreateStartNum] = useState(1);
  const [createCount, setCreateCount] = useState(10);
  const [createRentRupees, setCreateRentRupees] = useState(150);
  const [createDepositRupees, setCreateDepositRupees] = useState(200);
  const [isCreating, setIsCreating] = useState(false);

  // Inspect / Manage Locker Drawer state
  const [selectedLocker, setSelectedLocker] = useState<Locker | null>(null);
  const [assignStudentId, setAssignStudentId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [editRentRupees, setEditRentRupees] = useState("");
  const [editDepositRupees, setEditDepositRupees] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
  } = useModuleSort<LockerSortKey>({
    moduleKey: "lockers",
    userId: sessionUser?.id || currentTenantId,
  });

  const loadLockers = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        currentBranchId && currentBranchId !== "ALL"
          ? `?branchId=${encodeURIComponent(currentBranchId)}`
          : "";
      const res = await fetch(`/api/lockers${qs}`, {
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { lockers?: Locker[] };
        const rows = data.lockers ?? [];
        setLockers(rows);
        setSelectedLocker((prev) =>
          prev ? rows.find((l) => l.id === prev.id) ?? null : null
        );
      }
    } finally {
      setLoading(false);
    }
  }, [currentBranchId, currentRole, currentTenantId]);

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    void loadLockers();
  }, [authReady, isPlatformAdmin, loadLockers]);

  useEffect(() => {
    if (showCreateDrawer) {
      setCreateStartNum(lockers.length + 1);
    }
  }, [showCreateDrawer, lockers.length]);

  useEffect(() => {
    if (selectedLocker) {
      setEditRentRupees(String(paiseToRupees(selectedLocker.rentPaise)));
      setEditDepositRupees(String(paiseToRupees(selectedLocker.depositPaise)));
      setStudentSearch("");
    }
  }, [selectedLocker]);

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "seat-map",
          label: "Seat Map",
          icon: Grid3X3,
          onClick: () => router.push("/seats"),
        },
        {
          id: "waitlist",
          label: "Seat Waitlist",
          icon: Clock,
          onClick: () => router.push("/waitlist"),
        },
        {
          id: "refresh-lockers",
          label: "Refresh",
          icon: RefreshCw,
          onClick: () => void loadLockers(),
        },
      ],
      fab: canConfigureLockers
        ? {
            label: "Create Lockers",
            onClick: () => setShowCreateDrawer(true),
            hidden: showCreateDrawer || Boolean(selectedLocker),
          }
        : null,
    },
    [canConfigureLockers, showCreateDrawer, selectedLocker, loadLockers]
  );

  const studentById = useMemo(
    () => new Map<string, Student>(students.map((s) => [s.id, s])),
    [students]
  );
  const holderIds = useMemo(
    () =>
      new Set(
        lockers
          .filter((l) => l.status === "ASSIGNED" && l.assignedStudentId)
          .map((l) => l.assignedStudentId!)
      ),
    [lockers]
  );

  const eligibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (s.status === "EXITED" || s.status === "INACTIVE" || s.status === "BLOCKED") {
        return false;
      }
      if (holderIds.has(s.id)) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.phone.includes(q)
      );
    });
  }, [students, holderIds, studentSearch]);

  useEffect(() => {
    if (
      eligibleStudents.length > 0 &&
      !eligibleStudents.some((s) => s.id === assignStudentId)
    ) {
      setAssignStudentId(eligibleStudents[0].id);
    }
  }, [eligibleStudents, assignStudentId]);

  const availableFloors = useMemo(() => {
    const set = new Set<number>([1]);
    for (const s of seats) set.add(s.floor || 1);
    for (const l of lockers) set.add(l.floor || 1);
    return Array.from(set).sort((a, b) => a - b);
  }, [seats, lockers]);

  const todayIso = getTodayIstDateString();

  const sortedAndFiltered = useMemo(() => {
    const filtered = lockers.filter((lk) => {
      if (floorFilter !== "ALL" && lk.floor !== Number(floorFilter)) return false;
      if (statusFilter === "AVAILABLE" && lk.status !== "AVAILABLE") return false;
      if (statusFilter === "ASSIGNED" && lk.status !== "ASSIGNED") return false;
      if (statusFilter === "MAINTENANCE" && lk.status !== "MAINTENANCE") return false;
      if (statusFilter === "LOST_KEY" && lk.keyStatus !== "LOST") return false;
      const assignedStu = lk.assignedStudentId
        ? studentById.get(lk.assignedStudentId)
        : undefined;
      return matchesSearchQuery(
        searchQuery,
        [lk.lockerCode, lk.assignedStudentName, assignedStu?.studentCode],
        [assignedStu?.phone]
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "default") {
        const aStu = a.assignedStudentId ? studentById.get(a.assignedStudentId) : undefined;
        const bStu = b.assignedStudentId ? studentById.get(b.assignedStudentId) : undefined;
        const aUrg = a.keyStatus === "LOST" ? 0 : aStu && getStudentUrgencyTier(aStu, todayIso) <= 2 ? 1 : 2;
        const bUrg = b.keyStatus === "LOST" ? 0 : bStu && getStudentUrgencyTier(bStu, todayIso) <= 2 ? 1 : 2;
        cmp = aUrg - bUrg;
      } else if (sortKey === "status") {
        cmp = compareNames(a.status, b.status);
      } else if (sortKey === "student") {
        cmp = compareNames(a.assignedStudentName, b.assignedStudentName);
      }
      if (cmp !== 0) return cmp;
      return compareCodes(a.lockerCode, b.lockerCode) || a.id.localeCompare(b.id);
    });
  }, [lockers, floorFilter, statusFilter, searchQuery, sortKey, studentById, todayIso]);

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Lockers and storage keys belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  const availableCount = lockers.filter((l) => l.status === "AVAILABLE").length;
  const assignedCount = lockers.filter((l) => l.status === "ASSIGNED").length;
  const lostKeyCount = lockers.filter((l) => l.keyStatus === "LOST").length;
  const maintenanceCount = lockers.filter((l) => l.status === "MAINTENANCE").length;
  const attentionCount = maintenanceCount + lostKeyCount;
  const monthlyRentPaise = lockers
    .filter((l) => l.status === "ASSIGNED")
    .reduce((sum, l) => sum + (l.rentPaise || 0), 0);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const res = await fetch("/api/lockers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          branchId: effectiveBranchId || undefined,
          floor: createFloor,
          prefix: createPrefix,
          startNumber: createStartNum,
          count: createCount,
          rentRupees: createRentRupees,
          depositRupees: createDepositRupees,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        createdCount?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        showToast(json?.error || "Failed to create lockers.", "error");
        return;
      }
      setShowCreateDrawer(false);
      await loadLockers();
      showToast(`Created ${json?.createdCount ?? createCount} lockers.`, "success");
    } finally {
      setIsCreating(false);
    }
  };

  const runLockerAction = async (payload: {
    lockerId: string;
    action: "ASSIGN" | "RELEASE" | "MAINTENANCE" | "REPLACE_KEY" | "UPDATE_PRICING";
    studentId?: string;
    keyStatus?: Locker["keyStatus"];
    rentRupees?: number;
    depositRupees?: number;
  }, okMessage: string) => {
    setBusyAction(true);
    try {
      const res = await fetch("/api/lockers", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not update locker.", "error");
        return;
      }
      await loadLockers();
      showToast(okMessage, "success");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteLocker = async (locker: Locker) => {
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/lockers?lockerId=${encodeURIComponent(locker.id)}`,
        {
          method: "DELETE",
          headers: {
            "x-tenant-id": currentTenantId,
            "x-user-role": currentRole,
          },
        }
      );
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        showToast(json?.error || "Could not delete locker.", "error");
        return;
      }
      setSelectedLocker(null);
      await loadLockers();
      showToast(`Deleted locker ${locker.lockerCode}.`, "info");
    } finally {
      setBusyAction(false);
    }
  };

  const previewEndNum = Math.max(createStartNum, createStartNum + createCount - 1);
  const previewStartCode = `${createPrefix.trim().toUpperCase() || "L-"}${String(
    createStartNum
  ).padStart(2, "0")}`;
  const previewEndCode = `${createPrefix.trim().toUpperCase() || "L-"}${String(
    previewEndNum
  ).padStart(2, "0")}`;

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "seat-map",
      label: "Seat Map",
      icon: Grid3X3,
      onClick: () => router.push("/seats"),
    },
    {
      id: "waitlist",
      label: "Seat Waitlist",
      icon: Clock,
      onClick: () => router.push("/waitlist"),
    },
    {
      id: "refresh-lockers",
      label: "Refresh",
      icon: RefreshCw,
      onClick: () => void loadLockers(),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="lockers-header">
        <PageHeader
          title="Lockers"
          subtitle="Manage floor-wise storage lockers, rentals, key status, and maintenance."
          hideOnMobile
          overflowItems={desktopOverflowItems}
          actions={
            canConfigureLockers ? (
              <Button onClick={() => setShowCreateDrawer(true)}>
                <Plus className="w-4 h-4" />
                <span>Create Lockers</span>
              </Button>
            ) : undefined
          }
        />
      </div>

      <SummaryStrip
        mainLabel="Available lockers"
        mainValue={availableCount}
        secondary={[
          { label: "assigned", value: assignedCount },
          {
            label: "attention",
            value: attentionCount,
            tone: attentionCount > 0 ? "warn" : "default",
          },
        ]}
        desktopItems={[
          { label: "Available", value: `${availableCount} / ${lockers.length}`, tone: availableCount > 0 ? "ok" : "default" },
          { label: "Assigned", value: assignedCount },
          { label: "Monthly Rent", value: formatWholeRupees(monthlyRentPaise) },
          {
            label: "Attention",
            value: attentionCount,
            tone: attentionCount > 0 ? "warn" : "default",
          },
        ]}
      />

      <ControlsRow
        dataGuide="lockers-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search locker code or member..."
        searchVariant="minimal"
        filterAriaLabel="Filter lockers"
        filterValue={statusFilter}
        onFilterChange={(next) =>
          setStatusFilter((prev) =>
            next === "ALL" ? "ALL" : prev === next ? "ALL" : (next as LockerFilterChip)
          )
        }
        chips={[
          { value: "ALL", label: "All", count: lockers.length },
          { value: "AVAILABLE", label: "Available", count: availableCount, dotTone: "teal" },
          { value: "ASSIGNED", label: "Assigned", count: assignedCount },
          {
            value: "MAINTENANCE",
            label: "Maintenance",
            count: maintenanceCount,
            dotTone: maintenanceCount > 0 ? "amber" : undefined,
          },
          ...(lostKeyCount > 0
            ? [
                {
                  value: "LOST_KEY",
                  label: "Lost Key",
                  count: lostKeyCount,
                  dotTone: "red" as const,
                },
              ]
            : []),
        ]}
        extraControl={
          <SelectDropdown
            variant="compact"
            aria-label="Filter by floor"
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
          >
            <option value="ALL">All Floors</option>
            {availableFloors.map((f) => (
              <option key={f} value={String(f)}>
                Floor {f}
              </option>
            ))}
          </SelectDropdown>
        }
        resultCount={sortedAndFiltered.length}
        resultNoun={sortedAndFiltered.length === 1 ? "locker" : "lockers"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
          { key: "default", label: "Locker #", description: "Lost keys and ending members first" },
          { key: "status", label: "Status" },
          { key: "student", label: "Member name" },
        ]}
      />

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 animate-pulse" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 bg-sunken rounded-control" />
          ))}
        </div>
      ) : sortedAndFiltered.length === 0 ? (
        <Section variant="card" className="text-center py-10 space-y-3">
          <Lock className="w-7 h-7 text-fg-3 mx-auto" />
          {searchQuery || statusFilter !== "ALL" || floorFilter !== "ALL" ? (
            <>
              <p className="text-sm font-medium text-fg">
                No lockers match your current filters.
              </p>
              <Button
                variant="link"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setFloorFilter("ALL");
                }}
              >
                Clear filters
              </Button>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-fg">No lockers configured yet</p>
                <p className="text-caption text-fg-3">
                  Create numbered lockers by floor with monthly rent and refundable key deposit.
                </p>
              </div>
              {canConfigureLockers && (
                <Button onClick={() => setShowCreateDrawer(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Create Lockers</span>
                </Button>
              )}
            </>
          )}
        </Section>
      ) : (
        <Section variant="card" className="p-2.5 sm:p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-2.5">
            {sortedAndFiltered.map((lk) => {
              const isLost = lk.keyStatus === "LOST";
              const statusToneClass = isLost
                ? "text-bad"
                : lk.status === "AVAILABLE"
                ? "text-ok"
                : lk.status === "ASSIGNED"
                ? "text-info"
                : "text-warn";
              const statusText = isLost
                ? "Key lost"
                : lk.status === "AVAILABLE"
                ? "Free"
                : lk.status === "ASSIGNED"
                ? "Assigned"
                : "Maint.";
              const LockerIcon = isLost
                ? KeyRound
                : lk.status === "AVAILABLE"
                ? LockOpen
                : lk.status === "ASSIGNED"
                ? Lock
                : Wrench;
              const subLine =
                lk.status === "ASSIGNED" && lk.assignedStudentName
                  ? lk.assignedStudentName
                  : isLost
                  ? "Key lost"
                  : lk.status === "MAINTENANCE"
                  ? "Maintenance"
                  : `${formatWholeRupees(lk.rentPaise)}/mo`;

              return (
                <Button
                  key={lk.id}
                  type="button"
                  variant="ghost"
                  aria-label={`Locker ${lk.lockerCode}: ${
                    lk.assignedStudentName || LOCKER_STATUS_LABELS[lk.status]
                  }`}
                  onClick={() => setSelectedLocker(lk)}
                  className="!min-h-[76px] !h-auto !p-3 !rounded-control !border !border-line !bg-surface hover:!bg-sunken hover:!border-line-strong !text-left !flex !flex-col !items-stretch !justify-between !gap-1.5 !font-normal"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <LockerIcon
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 shrink-0 ${statusToneClass}`}
                        strokeWidth={1.75}
                      />
                      <span className="font-mono text-sm font-semibold text-fg">
                        {lk.lockerCode}
                      </span>
                    </span>
                    <span className={`text-caption font-medium shrink-0 ${statusToneClass}`}>
                      {statusText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 w-full">
                    <span className="text-caption text-fg-2 truncate font-medium">
                      {subLine}
                    </span>
                    <span className="text-overline text-fg-3 tabular-nums shrink-0">
                      F{lk.floor}
                    </span>
                  </div>
                </Button>
              );
            })}
          </div>
        </Section>
      )}

      {/* Batch Create Lockers Drawer */}
      <Drawer
        isOpen={showCreateDrawer}
        onClose={() => setShowCreateDrawer(false)}
        title="Create Lockers"
        subtitle="Add numbered lockers with rental and key deposit defaults."
      >
        <form onSubmit={handleCreateBatch} className="space-y-4 text-secondary">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Floor
              </label>
              <SelectDropdown
                aria-label="Locker floor"
                fullWidth
                value={String(createFloor)}
                onChange={(e) => setCreateFloor(Number(e.target.value))}
              >
                {availableFloors.map((f) => (
                  <option key={f} value={String(f)}>
                    Floor {f}
                  </option>
                ))}
              </SelectDropdown>
            </div>
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Code Prefix
              </label>
              <input
                type="text"
                maxLength={10}
                value={createPrefix}
                onChange={(e) => setCreatePrefix(e.target.value.toUpperCase())}
                placeholder="L-"
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Start Number
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                required
                value={createStartNum}
                onChange={(e) => setCreateStartNum(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Quantity
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                required
                value={createCount}
                onChange={(e) =>
                  setCreateCount(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Monthly Rent (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                required
                value={createRentRupees}
                onChange={(e) => setCreateRentRupees(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Key Deposit (₹)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                required
                value={createDepositRupees}
                onChange={(e) => setCreateDepositRupees(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
              />
            </div>
          </div>

          <p className="text-caption text-fg-2 bg-sunken border border-line rounded-control px-3 py-2 tabular-nums">
            Will create <strong className="font-mono text-fg">{previewStartCode}</strong> to{" "}
            <strong className="font-mono text-fg">{previewEndCode}</strong> on Floor {createFloor}.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowCreateDrawer(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isCreating}>
              {isCreating ? "Creating..." : `Create ${createCount} Lockers`}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Locker Inspect & Actions Drawer */}
      <Drawer
        isOpen={Boolean(selectedLocker)}
        onClose={() => setSelectedLocker(null)}
        title={selectedLocker ? `Locker ${selectedLocker.lockerCode}` : "Locker"}
        subtitle={
          selectedLocker
            ? `Floor ${selectedLocker.floor} | ${KEY_STATUS_LABELS[selectedLocker.keyStatus]}`
            : undefined
        }
      >
        {selectedLocker && (
          <div className="space-y-5 text-secondary">
            <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-fg-3">Status</span>
                <Badge
                  variant={
                    selectedLocker.keyStatus === "LOST"
                      ? "overdue"
                      : selectedLocker.status === "AVAILABLE"
                      ? "active"
                      : selectedLocker.status === "ASSIGNED"
                      ? "expiring"
                      : "neutral"
                  }
                  dot
                >
                  {selectedLocker.keyStatus === "LOST"
                    ? "Key lost"
                    : LOCKER_STATUS_LABELS[selectedLocker.status]}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-3">Monthly Rent</span>
                <span className="font-semibold text-fg tabular-nums">
                  {formatPaise(selectedLocker.rentPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-3">Key Deposit</span>
                <span className="font-semibold text-fg tabular-nums">
                  {formatPaise(selectedLocker.depositPaise)}
                </span>
              </div>
              {selectedLocker.assignedStudentId && selectedLocker.assignedStudentName && (
                <div className="flex items-center justify-between pt-1 border-t border-line">
                  <span className="text-fg-3">Assigned To</span>
                  <Link
                    href={`/students/${encodeURIComponent(selectedLocker.assignedStudentId)}`}
                    className="font-semibold text-accent hover:underline"
                  >
                    {selectedLocker.assignedStudentName}
                  </Link>
                </div>
              )}
            </div>

            {canManageLockers && selectedLocker.status === "AVAILABLE" && (
              <div className="space-y-2.5">
                <p className="text-overline uppercase font-semibold text-fg-3">
                  Assign to Member
                </p>
                <SearchBar
                  variant="default"
                  size="sm"
                  surface="outline"
                  value={studentSearch}
                  onChange={setStudentSearch}
                  placeholder="Filter active members..."
                />
                <SelectDropdown
                  fullWidth
                  aria-label="Select member"
                  value={assignStudentId}
                  onChange={(e) => setAssignStudentId(e.target.value)}
                >
                  {eligibleStudents.length === 0 ? (
                    <option value="">No eligible members without a locker</option>
                  ) : (
                    eligibleStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.studentCode})
                      </option>
                    ))
                  )}
                </SelectDropdown>
                <Button
                  size="lg"
                  disabled={busyAction || !assignStudentId}
                  onClick={() =>
                    void runLockerAction(
                      {
                        lockerId: selectedLocker.id,
                        action: "ASSIGN",
                        studentId: assignStudentId,
                      },
                      `Assigned locker ${selectedLocker.lockerCode}.`
                    )
                  }
                  className="w-full"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Assign Locker &amp; Issue Key</span>
                </Button>
              </div>
            )}

            {canManageLockers && selectedLocker.status === "ASSIGNED" && (
              <div className="space-y-2">
                <p className="text-overline uppercase font-semibold text-fg-3">
                  Key Handover
                </p>
                <Button
                  size="lg"
                  disabled={busyAction}
                  onClick={() =>
                    void runLockerAction(
                      {
                        lockerId: selectedLocker.id,
                        action: "RELEASE",
                        keyStatus: "AT_DESK",
                      },
                      `Released locker ${selectedLocker.lockerCode}. Key returned to desk.`
                    )
                  }
                  className="w-full"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Return Key &amp; Release Locker</span>
                </Button>
                <Button
                  variant="danger-outline"
                  size="lg"
                  disabled={busyAction}
                  onClick={() =>
                    void runLockerAction(
                      {
                        lockerId: selectedLocker.id,
                        action: "RELEASE",
                        keyStatus: "LOST",
                      },
                      `Released ${selectedLocker.lockerCode} with lost key flagged for maintenance.`
                    )
                  }
                  className="w-full"
                >
                  <span>Mark Key Lost &amp; Hold Locker</span>
                </Button>
              </div>
            )}

            {canManageLockers && selectedLocker.keyStatus === "LOST" && (
              <Button
                size="lg"
                disabled={busyAction}
                onClick={() =>
                  void runLockerAction(
                    {
                      lockerId: selectedLocker.id,
                      action: "REPLACE_KEY",
                    },
                    `Replaced lock for ${selectedLocker.lockerCode}. Now available.`
                  )
                }
                className="w-full"
              >
                <KeyRound className="w-4 h-4" />
                <span>Lock Replaced — Mark Available</span>
              </Button>
            )}

            {canManageLockers &&
              selectedLocker.status !== "ASSIGNED" &&
              selectedLocker.keyStatus !== "LOST" && (
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={busyAction}
                  onClick={() =>
                    void runLockerAction(
                      {
                        lockerId: selectedLocker.id,
                        action: "MAINTENANCE",
                      },
                      selectedLocker.status === "MAINTENANCE"
                        ? `Returned ${selectedLocker.lockerCode} to available.`
                        : `Marked ${selectedLocker.lockerCode} under maintenance.`
                    )
                  }
                  className="w-full"
                >
                  <Wrench className="w-4 h-4" />
                  <span>
                    {selectedLocker.status === "MAINTENANCE"
                      ? "End Maintenance"
                      : "Mark Maintenance"}
                  </span>
                </Button>
              )}

            {canConfigureLockers && (
              <div className="pt-3 border-t border-line space-y-3">
                <p className="text-overline uppercase font-semibold text-fg-3">
                  Pricing &amp; Inventory
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-caption text-fg-2 mb-1">
                      Rent (₹/mo)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={editRentRupees}
                      onChange={(e) => setEditRentRupees(e.target.value)}
                      className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-caption text-fg-2 mb-1">
                      Deposit (₹)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={editDepositRupees}
                      onChange={(e) => setEditDepositRupees(e.target.value)}
                      className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyAction}
                    onClick={() =>
                      void runLockerAction(
                        {
                          lockerId: selectedLocker.id,
                          action: "UPDATE_PRICING",
                          rentRupees: Math.max(0, Number(editRentRupees) || 0),
                          depositRupees: Math.max(0, Number(editDepositRupees) || 0),
                        },
                        `Updated pricing for ${selectedLocker.lockerCode}.`
                      )
                    }
                  >
                    Save Pricing
                  </Button>
                  {selectedLocker.status !== "ASSIGNED" && (
                    <Button
                      variant="danger-outline"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleDeleteLocker(selectedLocker)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Locker</span>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
