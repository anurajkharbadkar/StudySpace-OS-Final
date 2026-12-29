"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Grid3X3,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { EntityCell, TableActionPill, TableRowMoreButton } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { RecordRow } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  diffCalendarDays,
  extractIsoDatePart,
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
import { formatZoneLabel } from "@/lib/domain/seat-layout";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import {
  compareDates,
  compareNames,
  type WaitlistSortKey,
} from "@/lib/domain/sorting";
import type { SeatZone, WaitlistEntry, WaitlistStatus } from "@/types";

type WaitlistChip = "ALL" | WaitlistStatus;

const ZONE_OPTIONS: Array<{ value: "" | SeatZone; label: string }> = [
  { value: "", label: "Any Zone" },
  { value: "AC_SILENT", label: "AC Silent Zone" },
  { value: "NON_AC", label: "Non-AC General" },
  { value: "PREMIUM_CUBICLE", label: "Premium Cubicles" },
  { value: "DISCUSSION", label: "Discussion Zone" },
  { value: "WOMEN_ONLY", label: "Women-Only Zone" },
];

function formatWaitDuration(createdAt: string, todayIso: string): string {
  const createdDay = extractIsoDatePart(createdAt) || createdAt.slice(0, 10);
  const diffDays = Math.max(0, diffCalendarDays(todayIso, createdDay));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "1d";
  return `${diffDays}d`;
}

function statusBadgeVariant(status: WaitlistStatus) {
  if (status === "CONVERTED") return "active" as const;
  if (status === "OFFERED") return "expiring" as const;
  if (status === "CANCELLED") return "neutral" as const;
  return "overdue" as const;
}

function statusLabel(status: WaitlistStatus): string {
  if (status === "CONVERTED") return "Converted";
  if (status === "OFFERED") return "Offered";
  if (status === "CANCELLED") return "Cancelled";
  return "Waiting";
}

export default function WaitlistPage() {
  const router = useRouter();
  const {
    seats,
    shifts,
    shiftsEnabled,
    students,
    branches,
    currentBranchId,
    selectedShiftId,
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
  const canManageWaitlist =
    hasUserPermission("LOCKER_MANAGE") ||
    hasUserPermission("ADMISSION_CREATE");
  const canAdmit = hasUserPermission("ADMISSION_CREATE");

  const defaultBranchId =
    branches.find((b) => b.isDefault)?.id || branches[0]?.id || "";
  const effectiveBranchId =
    currentBranchId && currentBranchId !== "ALL"
      ? currentBranchId
      : defaultBranchId;

  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<WaitlistChip>("ALL");
  const [shiftFilter, setShiftFilter] = useState<string>("ALL");

  // Add Drawer state
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [wlName, setWlName] = useState("");
  const [wlPhone, setWlPhone] = useState("");
  const [wlShiftId, setWlShiftId] = useState("");
  const [wlFloor, setWlFloor] = useState<string>("");
  const [wlZone, setWlZone] = useState<"" | SeatZone>("");
  const [wlNotes, setWlNotes] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  // Inspect / Edit Drawer / Sheet state
  const [selectedEntry, setSelectedEntry] = useState<WaitlistEntry | null>(null);
  const [editShiftId, setEditShiftId] = useState("");
  const [editFloor, setEditFloor] = useState<string>("");
  const [editZone, setEditZone] = useState<"" | SeatZone>("");
  const [editNotes, setEditNotes] = useState("");
  const [busyAction, setBusyAction] = useState(false);

  const [todayIso, setTodayIso] = useState("2026-12-02");
  useEffect(() => {
    setTodayIso(getTodayIstDateString());
    if (typeof window !== "undefined") {
      const f = (new URLSearchParams(window.location.search).get("filter") || "").toUpperCase();
      if (f === "WAITING" || f === "OFFERED" || f === "CONVERTED" || f === "CANCELLED") {
        setStatusFilter(f as WaitlistChip);
      }
    }
  }, []);

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
  } = useModuleSort<WaitlistSortKey>({
    moduleKey: "waitlist",
    userId: sessionUser?.id || currentTenantId,
  });

  const loadWaitlist = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        currentBranchId && currentBranchId !== "ALL"
          ? `?branchId=${encodeURIComponent(currentBranchId)}`
          : "";
      const res = await fetch(`/api/waitlist${qs}`, {
        headers: {
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { waitlist?: WaitlistEntry[] };
        const rows = data.waitlist ?? [];
        setEntries(rows);
        setSelectedEntry((prev) =>
          prev ? rows.find((w) => w.id === prev.id) ?? null : null
        );
      }
    } finally {
      setLoading(false);
    }
  }, [currentBranchId, currentRole, currentTenantId]);

  useEffect(() => {
    if (!authReady || isPlatformAdmin) return;
    void loadWaitlist();
  }, [authReady, isPlatformAdmin, loadWaitlist]);

  const activeShifts = useMemo(
    () =>
      shifts.filter(
        (s) =>
          s.isActive !== false &&
          (!currentBranchId ||
            currentBranchId === "ALL" ||
            !s.branchId ||
            s.branchId === currentBranchId)
      ),
    [shifts, currentBranchId]
  );

  useEffect(() => {
    if (showAddDrawer && !wlShiftId) {
      setWlShiftId(selectedShiftId || activeShifts[0]?.id || shifts[0]?.id || "");
    }
  }, [showAddDrawer, wlShiftId, selectedShiftId, activeShifts, shifts]);

  useEffect(() => {
    if (selectedEntry) {
      setEditShiftId(selectedEntry.preferredShiftId);
      setEditFloor(
        selectedEntry.preferredFloor ? String(selectedEntry.preferredFloor) : ""
      );
      setEditZone(selectedEntry.preferredZone || "");
      setEditNotes(selectedEntry.notes || "");
    }
  }, [selectedEntry]);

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
          id: "lockers",
          label: "Lockers",
          icon: Lock,
          onClick: () => router.push("/lockers"),
        },
        {
          id: "refresh-waitlist",
          label: "Refresh",
          icon: RefreshCw,
          onClick: () => void loadWaitlist(),
        },
      ],
      fab: canManageWaitlist
        ? {
            label: "Add to Waitlist",
            onClick: () => setShowAddDrawer(true),
            hidden: showAddDrawer || Boolean(selectedEntry),
          }
        : null,
    },
    [canManageWaitlist, showAddDrawer, selectedEntry, loadWaitlist]
  );

  // Live free dedicated seats per shift (respecting branch scope)
  const branchSeats = useMemo(
    () =>
      seats.filter(
        (s) =>
          s.isActive !== false &&
          (!currentBranchId ||
            currentBranchId === "ALL" ||
            !s.branchId ||
            s.branchId === currentBranchId)
      ),
    [seats, currentBranchId]
  );

  const countMatchingFreeSeats = useCallback(
    (entry: WaitlistEntry): number => {
      return branchSeats.filter((seat) => {
        if (entry.preferredFloor && seat.floor !== entry.preferredFloor) return false;
        if (entry.preferredZone && seat.zone && seat.zone !== entry.preferredZone) {
          return false;
        }
        const derived = deriveSeatStatusForShift(
          seat,
          students,
          entry.preferredShiftId
        );
        return derived.status === "AVAILABLE";
      }).length;
    },
    [branchSeats, students]
  );

  const shiftNameById = useMemo(
    () => new Map(shifts.map((s) => [s.id, s.name])),
    [shifts]
  );

  const availableFloors = useMemo(
    () =>
      Array.from(new Set([1, ...branchSeats.map((s) => s.floor || 1)])).sort(
        (a, b) => a - b
      ),
    [branchSeats]
  );

  const sortedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = entries.filter((w) => {
      if (statusFilter !== "ALL" && w.status !== statusFilter) return false;
      if (shiftFilter !== "ALL" && w.preferredShiftId !== shiftFilter) return false;
      if (!q) return true;
      return matchesSearchQuery(
        searchQuery,
        [w.studentName, w.notes],
        [w.phone]
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "shift") {
        cmp = compareNames(
          shiftNameById.get(a.preferredShiftId) || a.preferredShiftId,
          shiftNameById.get(b.preferredShiftId) || b.preferredShiftId
        );
      }
      if (cmp === 0) {
        cmp = compareDates(a.createdAt, b.createdAt, "asc");
      }
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
  }, [entries, statusFilter, shiftFilter, searchQuery, sortKey, shiftNameById]);

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Platform Admin Console Scope"
        description="Seat waitlists belong to individual library tenants."
        backHref="/admin"
        backLabel="Open Platform Console"
      />
    );
  }

  const waitingCount = entries.filter((w) => w.status === "WAITING").length;
  const offeredCount = entries.filter((w) => w.status === "OFFERED").length;
  const convertedCount = entries.filter((w) => w.status === "CONVERTED").length;
  const cancelledCount = entries.filter((w) => w.status === "CANCELLED").length;
  const openMatchesCount = entries.filter(
    (w) =>
      (w.status === "WAITING" || w.status === "OFFERED") &&
      countMatchingFreeSeats(w) > 0
  ).length;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAdding(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          branchId: effectiveBranchId || undefined,
          studentName: wlName,
          phone: wlPhone,
          preferredShiftId: wlShiftId,
          preferredFloor: wlFloor ? Number(wlFloor) : undefined,
          preferredZone: wlZone || undefined,
          notes: wlNotes,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Failed to add to waitlist.", "error");
        return;
      }
      showToast(`Added ${wlName} to waitlist.`, "success");
      setWlName("");
      setWlPhone("");
      setWlFloor("");
      setWlZone("");
      setWlNotes("");
      setShowAddDrawer(false);
      await loadWaitlist();
    } finally {
      setIsAdding(false);
    }
  };

  const handlePatchEntry = async (
    entry: WaitlistEntry,
    payload: {
      status?: WaitlistStatus;
      preferredShiftId?: string;
      preferredFloor?: number | null;
      preferredZone?: SeatZone | null;
      notes?: string;
    },
    options?: { openWhatsApp?: boolean; successMsg?: string }
  ) => {
    setBusyAction(true);
    try {
      const res = await fetch("/api/waitlist", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({ id: entry.id, ...payload }),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        showToast(json?.error || "Could not update waitlist entry.", "error");
        return;
      }
      if (options?.openWhatsApp) {
        const digits = entry.phone.replace(/\D/g, "").slice(-10);
        const shiftLabel = shiftNameById.get(entry.preferredShiftId) || "your preferred shift";
        const floorText = entry.preferredFloor ? ` (Floor ${entry.preferredFloor})` : "";
        const msg = encodeURIComponent(
          `Hello ${entry.studentName}, a seat for ${shiftLabel}${floorText} is now available. Please reply or visit the desk to confirm.`
        );
        window.open(`https://wa.me/91${digits}?text=${msg}`, "_blank", "noopener,noreferrer");
      }
      await loadWaitlist();
      showToast(options?.successMsg || "Waitlist updated.", "success");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteEntry = async (entry: WaitlistEntry) => {
    setBusyAction(true);
    try {
      const res = await fetch(
        `/api/waitlist?id=${encodeURIComponent(entry.id)}`,
        {
          method: "DELETE",
          headers: {
            "x-tenant-id": currentTenantId,
            "x-user-role": currentRole,
          },
        }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(json?.error || "Failed to delete waitlist entry.", "error");
        return;
      }
      setSelectedEntry(null);
      await loadWaitlist();
      showToast(`Removed ${entry.studentName} from waitlist.`, "info");
    } finally {
      setBusyAction(false);
    }
  };

  const openAdmissionFromWaitlist = (entry: WaitlistEntry) => {
    router.push(
      `/admissions/new?waitlistId=${encodeURIComponent(entry.id)}&preselectShift=${encodeURIComponent(
        entry.preferredShiftId
      )}`
    );
  };

  const desktopOverflowItems: PageHeaderOverflowItem[] = [
    {
      id: "seat-map",
      label: "Seat Map",
      icon: Grid3X3,
      onClick: () => router.push("/seats"),
    },
    {
      id: "lockers",
      label: "Lockers",
      icon: Lock,
      onClick: () => router.push("/lockers"),
    },
    {
      id: "refresh-waitlist",
      label: "Refresh",
      icon: RefreshCw,
      onClick: () => void loadWaitlist(),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="waitlist-header">
      <PageHeader
        title="Waitlist"
        subtitle="Track students waiting for a seat and assign free spots quickly."
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          canManageWaitlist ? (
            <Button onClick={() => setShowAddDrawer(true)}>
              <Plus className="w-4 h-4" />
              <span>Add to Waitlist</span>
            </Button>
          ) : undefined
        }
      />
      </div>

      <SummaryStrip
        mainLabel="Waiting in queue"
        mainValue={waitingCount}
        secondary={[
          { label: "offered", value: offeredCount },
          {
            label: "seat matches",
            value: openMatchesCount,
            tone: openMatchesCount > 0 ? "ok" : "default",
          },
        ]}
        desktopItems={[
          { label: "Waiting", value: waitingCount },
          { label: "Offered", value: offeredCount },
          {
            label: "Matches Open Seats",
            value: openMatchesCount,
            tone: openMatchesCount > 0 ? "ok" : "default",
          },
          { label: "Converted", value: convertedCount },
        ]}
      />

      <ControlsRow
        dataGuide="waitlist-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, phone, notes..."
        searchVariant="minimal"
        filterAriaLabel="Filter waitlist status"
        filterValue={statusFilter}
        onFilterChange={(next) =>
          setStatusFilter((prev) =>
            next === "ALL" ? "ALL" : prev === next ? "ALL" : (next as WaitlistChip)
          )
        }
        chips={[
          { value: "ALL", label: "All", count: entries.length },
          {
            value: "WAITING",
            label: "Waiting",
            count: waitingCount,
            dotTone: waitingCount > 0 ? "red" : undefined,
          },
          {
            value: "OFFERED",
            label: "Offered",
            count: offeredCount,
            dotTone: offeredCount > 0 ? "amber" : undefined,
          },
          { value: "CONVERTED", label: "Converted", count: convertedCount },
          ...(cancelledCount > 0
            ? [{ value: "CANCELLED", label: "Cancelled", count: cancelledCount }]
            : []),
        ]}
        extraControl={
          shifts.length > 0 ? (
            <SelectDropdown
              variant="compact"
              aria-label="Filter by shift"
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
            >
              <option value="ALL">All Shifts</option>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name} ({sh.startTime})
                </option>
              ))}
            </SelectDropdown>
          ) : undefined
        }
        resultCount={sortedAndFiltered.length}
        resultNoun={sortedAndFiltered.length === 1 ? "entry" : "entries"}
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
          { key: "default", label: "Oldest first (FIFO)", description: "First come, first served" },
          { key: "shift", label: "Shift preference" },
        ]}
      />

      {loading ? (
        <div className="space-y-2 animate-pulse" aria-busy="true">
          <div className="h-16 bg-sunken rounded-control" />
          <div className="h-16 bg-sunken rounded-control" />
        </div>
      ) : (
        <Section variant="list">
          <div className="lg:hidden">
            {sortedAndFiltered.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2.5 text-fg-3">
                <p className="text-sm font-medium text-fg">
                  {searchQuery || statusFilter !== "ALL" || shiftFilter !== "ALL"
                    ? "No waitlist entries match these filters."
                    : "Waitlist queue is empty."}
                </p>
                {(searchQuery || statusFilter !== "ALL" || shiftFilter !== "ALL") ? (
                  <Button
                    variant="link"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("ALL");
                      setShiftFilter("ALL");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : (
                  canManageWaitlist && (
                    <Button onClick={() => setShowAddDrawer(true)}>
                      <Plus className="w-4 h-4" />
                      <span>Add to Waitlist</span>
                    </Button>
                  )
                )}
              </div>
            ) : (
              sortedAndFiltered.map((entry, idx) => {
                const shiftName = shiftsEnabled
                  ? shiftNameById.get(entry.preferredShiftId) || "Preferred Shift"
                  : null;
                const freeCount = countMatchingFreeSeats(entry);
                const contextParts = [
                  shiftName,
                  entry.preferredZone ? formatZoneLabel(entry.preferredZone) : null,
                  freeCount > 0 ? `${freeCount} free` : "Full",
                ].filter(Boolean) as string[];

                return (
                  <RecordRow
                    key={entry.id}
                    showDivider={idx > 0}
                    avatarText=""
                    title={entry.studentName}
                    status={{
                      tone:
                        entry.status === "CONVERTED"
                          ? "ok"
                          : entry.status === "OFFERED"
                          ? "warn"
                          : entry.status === "CANCELLED"
                          ? "neutral"
                          : "bad",
                      label: statusLabel(entry.status),
                    }}
                    context={contextParts}
                    keyMetric={formatWaitDuration(entry.createdAt, todayIso)}
                    keyUnit="wait"
                    actionDotTone={
                      entry.status === "WAITING" && freeCount > 0
                        ? "amber"
                        : undefined
                    }
                    onPress={() => setSelectedEntry(entry)}
                    primaryAction={
                      entry.status === "WAITING" && canManageWaitlist
                        ? {
                            label: "Offer",
                            tone: "soft",
                            onClick: () =>
                              void handlePatchEntry(
                                entry,
                                { status: "OFFERED" },
                                {
                                  openWhatsApp: true,
                                  successMsg: `Offered seat to ${entry.studentName}.`,
                                }
                              ),
                          }
                        : entry.status === "OFFERED" && canAdmit
                        ? {
                            label: "Admit",
                            tone: "link",
                            onClick: () => openAdmissionFromWaitlist(entry),
                          }
                        : null
                    }
                  />
                );
              })
            )}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-10 text-overline uppercase tracking-[0.06em] font-semibold text-fg-3 border-b border-line">
                  <th className="py-2 px-4">Student</th>
                  <th className="py-2 px-4">
                    {shiftsEnabled ? "Shift & Preferences" : "Preferences"}
                  </th>
                  <th className="py-2 px-4">Seat Match</th>
                  <th className="py-2 px-4">Waited</th>
                  <th className="py-2 px-4">Status</th>
                  <th className="py-2 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedAndFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-6 text-center text-fg-3">
                      {searchQuery || statusFilter !== "ALL" || shiftFilter !== "ALL" ? (
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-fg">
                            No waitlist entries match these filters.
                          </p>
                          <Button
                            variant="link"
                            onClick={() => {
                              setSearchQuery("");
                              setStatusFilter("ALL");
                              setShiftFilter("ALL");
                            }}
                          >
                            Clear filters
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-fg">
                            Waitlist queue is empty.
                          </p>
                          <p className="text-caption text-fg-3">
                            Students waiting for full shifts or public branch slots appear here in FIFO order.
                          </p>
                          {canManageWaitlist && (
                            <Button onClick={() => setShowAddDrawer(true)}>
                              <Plus className="w-4 h-4" />
                              <span>Add to Waitlist</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  sortedAndFiltered.map((entry) => {
                    const shiftName =
                      shiftNameById.get(entry.preferredShiftId) || "Preferred Shift";
                    const freeCount = countMatchingFreeSeats(entry);
                    const prefMeta = [
                      entry.preferredFloor ? `Floor ${entry.preferredFloor}` : null,
                      entry.preferredZone ? formatZoneLabel(entry.preferredZone) : null,
                    ]
                      .filter(Boolean)
                      .join(" | ");

                    return (
                      <tr
                        key={entry.id}
                        onClick={() => setSelectedEntry(entry)}
                        className="h-[52px] border-b border-line hover:bg-sunken transition-colors cursor-pointer group"
                      >
                        <td className="py-2 px-4">
                          <EntityCell
                            title={entry.studentName}
                            subtitle={entry.phone}
                          />
                        </td>
                        <td className="py-2 px-4">
                          {shiftsEnabled && <p className="font-medium text-fg">{shiftName}</p>}
                          <p className={shiftsEnabled ? "text-caption text-fg-3" : "font-medium text-fg"}>
                            {prefMeta || entry.notes || "Any floor / zone"}
                          </p>
                        </td>
                        <td className="py-2 px-4 tabular-nums text-caption font-semibold">
                          {freeCount > 0 ? (
                            <span className="text-ok">{freeCount} free now</span>
                          ) : (
                            <span className="text-fg-3">Full</span>
                          )}
                        </td>
                        <td className="py-2 px-4 tabular-nums text-caption text-fg-2">
                          {formatWaitDuration(entry.createdAt, todayIso)}
                        </td>
                        <td className="py-2 px-4">
                          <Badge variant={statusBadgeVariant(entry.status)} dot>
                            {statusLabel(entry.status)}
                          </Badge>
                        </td>
                        <td className="py-2 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {entry.status === "WAITING" && canManageWaitlist && (
                              <TableActionPill
                                label="Offer"
                                dotTone={freeCount > 0 ? "amber" : undefined}
                                dotPulse={freeCount > 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlePatchEntry(
                                    entry,
                                    { status: "OFFERED" },
                                    {
                                      openWhatsApp: true,
                                      successMsg: `Offered seat to ${entry.studentName}.`,
                                    }
                                  );
                                }}
                              />
                            )}
                            {(entry.status === "WAITING" || entry.status === "OFFERED") &&
                              canAdmit && (
                                <TableActionPill
                                  label="Admit"
                                  tone="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openAdmissionFromWaitlist(entry);
                                  }}
                                />
                              )}
                            <TableRowMoreButton
                              ariaLabel={`Inspect ${entry.studentName}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEntry(entry);
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {/* Add to Waitlist Drawer */}
      <Drawer
        isOpen={showAddDrawer}
        onClose={() => setShowAddDrawer(false)}
        title="Add to Waitlist"
        subtitle="Record shift and seating preferences for FIFO follow-up."
      >
        <form onSubmit={handleAddSubmit} className="space-y-4 text-secondary">
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-1">
              Student Name
            </label>
            <input
              type="text"
              required
              value={wlName}
              onChange={(e) => setWlName(e.target.value)}
              placeholder="Full name"
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-1">
              Mobile Number
            </label>
            <input
              type="tel"
              inputMode="tel"
              required
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value)}
              placeholder="10-digit Indian mobile"
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>

          {shiftsEnabled && (
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Preferred Shift
              </label>
              <SelectDropdown
                fullWidth
                aria-label="Preferred shift"
                value={wlShiftId}
                onChange={(e) => setWlShiftId(e.target.value)}
              >
                {(activeShifts.length > 0 ? activeShifts : shifts).map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.startTime} – {sh.endTime})
                  </option>
                ))}
              </SelectDropdown>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Floor Preference
              </label>
              <SelectDropdown
                fullWidth
                aria-label="Preferred floor"
                value={wlFloor}
                onChange={(e) => setWlFloor(e.target.value)}
              >
                <option value="">Any Floor</option>
                {availableFloors.map((f) => (
                  <option key={f} value={String(f)}>
                    Floor {f}
                  </option>
                ))}
              </SelectDropdown>
            </div>
            <div>
              <label className="block text-caption font-semibold text-fg-2 mb-1">
                Zone Preference
              </label>
              <SelectDropdown
                fullWidth
                aria-label="Preferred zone"
                value={wlZone}
                onChange={(e) => setWlZone(e.target.value as "" | SeatZone)}
              >
                {ZONE_OPTIONS.map((z) => (
                  <option key={z.value || "any"} value={z.value}>
                    {z.label}
                  </option>
                ))}
              </SelectDropdown>
            </div>
          </div>

          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={wlNotes}
              onChange={(e) => setWlNotes(e.target.value)}
              placeholder="Exam target, window desk request, etc."
              className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowAddDrawer(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isAdding}>
              {isAdding ? "Adding..." : "Add to Waitlist"}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Desktop Inspect / Edit Drawer */}
      <Drawer
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry?.studentName || "Waitlist Entry"}
        subtitle={
          selectedEntry
            ? `${selectedEntry.phone} | Added ${formatWaitDuration(
                selectedEntry.createdAt,
                todayIso
              )}`
            : undefined
        }
      >
        {selectedEntry && (
          <div className="space-y-5 text-secondary">
            <div className="p-3.5 rounded-card bg-sunken border border-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-fg-3">Status</span>
                <Badge variant={statusBadgeVariant(selectedEntry.status)} dot>
                  {statusLabel(selectedEntry.status)}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-3">Matching Open Seats</span>
                <span className="font-semibold text-fg tabular-nums">
                  {countMatchingFreeSeats(selectedEntry)} available
                </span>
              </div>
              {selectedEntry.leadId && (
                <div className="flex items-center justify-between">
                  <span className="text-fg-3">Source Enquiry</span>
                  <Link
                    href={`/leads/${encodeURIComponent(selectedEntry.leadId)}`}
                    className="font-semibold text-accent hover:underline"
                  >
                    Open Lead Profile
                  </Link>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`tel:${selectedEntry.phone}`}
                className={buttonClasses({ variant: "secondary", className: "w-full" })}
              >
                <Phone className="w-4 h-4" />
                <span>Call</span>
              </a>
              <Button
                variant="secondary"
                disabled={busyAction}
                onClick={() =>
                  void handlePatchEntry(
                    selectedEntry,
                    { status: "OFFERED" },
                    {
                      openWhatsApp: true,
                      successMsg: `Offered seat to ${selectedEntry.studentName}.`,
                    }
                  )
                }
                className="w-full"
              >
                <MessageCircle className="w-4 h-4 text-ok" />
                <span>Offer via WhatsApp</span>
              </Button>
            </div>

            {canAdmit &&
              (selectedEntry.status === "WAITING" ||
                selectedEntry.status === "OFFERED") && (
                <Button
                  size="lg"
                  onClick={() => openAdmissionFromWaitlist(selectedEntry)}
                  className="w-full"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Convert &amp; Admit Student</span>
                </Button>
              )}

            {canManageWaitlist && (
              <div className="pt-3 border-t border-line space-y-3">
                <p className="text-overline uppercase font-semibold text-fg-3">
                  Edit Preferences &amp; Status
                </p>

                {shiftsEnabled && (
                  <div>
                    <label className="block text-caption text-fg-2 mb-1">
                      Preferred Shift
                    </label>
                    <SelectDropdown
                      fullWidth
                      value={editShiftId}
                      onChange={(e) => setEditShiftId(e.target.value)}
                    >
                      {shifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.name} ({sh.startTime})
                        </option>
                      ))}
                    </SelectDropdown>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-caption text-fg-2 mb-1">
                      Floor
                    </label>
                    <SelectDropdown
                      fullWidth
                      value={editFloor}
                      onChange={(e) => setEditFloor(e.target.value)}
                    >
                      <option value="">Any Floor</option>
                      {availableFloors.map((f) => (
                        <option key={f} value={String(f)}>
                          Floor {f}
                        </option>
                      ))}
                    </SelectDropdown>
                  </div>
                  <div>
                    <label className="block text-caption text-fg-2 mb-1">
                      Zone
                    </label>
                    <SelectDropdown
                      fullWidth
                      value={editZone}
                      onChange={(e) => setEditZone(e.target.value as "" | SeatZone)}
                    >
                      {ZONE_OPTIONS.map((z) => (
                        <option key={z.value || "any"} value={z.value}>
                          {z.label}
                        </option>
                      ))}
                    </SelectDropdown>
                  </div>
                </div>

                <div>
                  <label className="block text-caption text-fg-2 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm outline-none focus:border-accent"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyAction}
                    onClick={() =>
                      void handlePatchEntry(
                        selectedEntry,
                        {
                          preferredShiftId: editShiftId,
                          preferredFloor: editFloor ? Number(editFloor) : null,
                          preferredZone: editZone || null,
                          notes: editNotes,
                        },
                        { successMsg: "Updated preferences." }
                      )
                    }
                  >
                    Save Changes
                  </Button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedEntry.status !== "CONVERTED" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyAction}
                        onClick={() =>
                          void handlePatchEntry(selectedEntry, {
                            status: "CONVERTED",
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Converted</span>
                      </Button>
                    )}
                    {selectedEntry.status !== "CANCELLED" ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyAction}
                        onClick={() =>
                          void handlePatchEntry(selectedEntry, {
                            status: "CANCELLED",
                          })
                        }
                      >
                        <XCircle className="w-3.5 h-3.5 text-bad" />
                        <span>Cancel</span>
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyAction}
                        onClick={() =>
                          void handlePatchEntry(selectedEntry, {
                            status: "WAITING",
                          })
                        }
                      >
                        <span>Re-open</span>
                      </Button>
                    )}
                    <Button
                      variant="danger-outline"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleDeleteEntry(selectedEntry)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
