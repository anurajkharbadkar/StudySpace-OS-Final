"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Lock, Clock, Plus, KeyRound, MessageCircle, CheckCircle2, XCircle } from "lucide-react";
import type { Locker, Seat, Shift, Student, WaitlistEntry } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SortControl } from "@/components/ui/SortControl";
import { SelectDropdown } from "@/components/ui/Dropdown";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  compareCodes,
  compareDates,
  compareNames,
  getStudentUrgencyTier,
  type LockerSortKey,
  type WaitlistSortKey,
} from "@/lib/domain/sorting";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { formatPaise } from "@/lib/money";
import { evaluateFloatingCapacity } from "@/lib/domain/floating-pool";
import { useOptionalStudySpace } from "@/context/StudySpaceContext";

export function LockersAndWaitlistPanel({
  tenantId,
  userRole,
  floor,
  shift,
  seats,
  students,
  onNotify,
  initialTab = "lockers",
  mode = "both",
}: {
  tenantId: string;
  userRole: string;
  floor: number;
  shift: Shift;
  seats: Seat[];
  students: Student[];
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  initialTab?: "lockers" | "waitlist";
  mode?: "both" | "lockers" | "waitlist";
}) {
  const studySpace = useOptionalStudySpace();
  const canManageLockers = studySpace
    ? studySpace.hasUserPermission("LOCKER_MANAGE")
    : true;
  const userSortId = studySpace?.sessionUser?.id || tenantId;
  const {
    sortKey: lockerSortKey,
    defaultKey: lockerDefaultKey,
    setSortKey: setLockerSortKey,
    resetSort: resetLockerSort,
  } = useModuleSort<LockerSortKey>({
    moduleKey: "lockers",
    userId: userSortId,
  });
  const {
    sortKey: waitlistSortKey,
    defaultKey: waitlistDefaultKey,
    setSortKey: setWaitlistSortKey,
    resetSort: resetWaitlistSort,
  } = useModuleSort<WaitlistSortKey>({
    moduleKey: "waitlist",
    userId: userSortId,
  });
  const [activeTab, setActiveTab] = useState<"lockers" | "waitlist">(
    mode === "both" ? initialTab : mode
  );
  useEffect(() => {
    setActiveTab(mode === "both" ? initialTab : mode);
  }, [initialTab, mode]);
  const [lockers, setLockers] = useState<Locker[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [assignStudentId, setAssignStudentId] = useState<string>(students[0]?.id || "");

  // Waitlist form
  const [wlName, setWlName] = useState("");
  const [wlPhone, setWlPhone] = useState("");
  const [wlNotes, setWlNotes] = useState("");

  const floating = evaluateFloatingCapacity({
    seats,
    students,
    shiftId: shift.id,
    floor,
  });

  const loadAll = useCallback(async () => {
    try {
      const headers = { "x-tenant-id": tenantId, "x-user-role": userRole };
      const [lRes, wRes] = await Promise.all([
        fetch("/api/lockers", { headers }),
        fetch("/api/waitlist", { headers }),
      ]);
      if (lRes.ok) {
        const lData = (await lRes.json()) as { lockers?: Locker[] };
        setLockers(lData.lockers ?? []);
      }
      if (wRes.ok) {
        const wData = (await wRes.json()) as { waitlist?: WaitlistEntry[] };
        setWaitlist(wData.waitlist ?? []);
      }
    } catch {
      // ignore initial fetch errors
    }
  }, [tenantId, userRole]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const handleLockerAction = async (
    lockerId: string,
    action: "ASSIGN" | "RELEASE" | "MAINTENANCE"
  ) => {
    const res = await fetch("/api/lockers", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
        "x-user-role": userRole,
      },
      body: JSON.stringify({
        lockerId,
        action,
        studentId: action === "ASSIGN" ? assignStudentId : undefined,
      }),
    });
    const data = (await res.json()) as { error?: string; success?: boolean };
    if (!res.ok || !data.success) {
      onNotify(data.error || "Locker action failed.", "error");
      return;
    }
    onNotify(`Locker ${action.toLowerCase()} completed.`, "success");
    await loadAll();
  };

  const handleGenerateLockers = async () => {
    const res = await fetch("/api/lockers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
        "x-user-role": userRole,
      },
      body: JSON.stringify({ floor, count: 6 }),
    });
    const data = (await res.json()) as { error?: string; createdCount?: number };
    if (!res.ok) {
      onNotify(data.error || "Failed to generate lockers.", "error");
      return;
    }
    onNotify(`Added ${data.createdCount ?? 6} lockers on Floor ${floor}.`, "success");
    await loadAll();
  };

  const handleAddWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/waitlist", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
        "x-user-role": userRole,
      },
      body: JSON.stringify({
        studentName: wlName,
        phone: wlPhone,
        preferredShiftId: shift.id,
        preferredFloor: floor,
        notes: wlNotes,
      }),
    });
    const data = (await res.json()) as { error?: string; success?: boolean };
    if (!res.ok || !data.success) {
      onNotify(data.error || "Failed to add to waitlist.", "error");
      return;
    }
    onNotify(`Added ${wlName} to ${shift.name} waitlist.`, "success");
    setWlName("");
    setWlPhone("");
    setWlNotes("");
    await loadAll();
  };

  const handleWaitlistStatus = async (
    id: string,
    status: "OFFERED" | "CONVERTED" | "CANCELLED",
    entry?: WaitlistEntry
  ) => {
    const res = await fetch("/api/waitlist", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": tenantId,
        "x-user-role": userRole,
      },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      if (status === "OFFERED" && entry) {
        const digits = entry.phone.replace(/\D/g, "").slice(-10);
        const msg = encodeURIComponent(
          `Hello ${entry.studentName}, a seat for ${shift.name} on Floor ${floor} is now available. Please reply or visit the desk to confirm.`
        );
        window.open(`https://wa.me/91${digits}?text=${msg}`, "_blank", "noopener,noreferrer");
      }
      onNotify(`Waitlist status updated to ${status}.`, "info");
      await loadAll();
    }
  };

  const todayIso = getTodayIstDateString();
  const studentById = new Map(students.map((s) => [s.id, s]));
  const floorLockers = lockers
    .filter((l) => l.floor === floor)
    .sort((a, b) => {
      let cmp = 0;
      if (lockerSortKey === "default") {
        const aUrg = a.assignedStudentId
          ? (getStudentUrgencyTier(studentById.get(a.assignedStudentId)!, todayIso) <= 2 ? 0 : 1)
          : 1;
        const bUrg = b.assignedStudentId
          ? (getStudentUrgencyTier(studentById.get(b.assignedStudentId)!, todayIso) <= 2 ? 0 : 1)
          : 1;
        cmp = aUrg - bUrg;
      } else if (lockerSortKey === "status") {
        cmp = compareNames(a.status, b.status);
      } else if (lockerSortKey === "student") {
        cmp = compareNames(a.assignedStudentName, b.assignedStudentName);
      }
      if (cmp !== 0) return cmp;
      return compareCodes(a.lockerCode, b.lockerCode) || a.id.localeCompare(b.id);
    });

  const sortedWaitlist = [...waitlist].sort((a, b) => {
    let cmp = 0;
    if (waitlistSortKey === "shift") {
      cmp = compareNames(a.preferredShiftId, b.preferredShiftId);
    }
    if (cmp === 0) {
      cmp = compareDates(a.createdAt, b.createdAt, "asc");
    }
    return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
  });

  const effectiveTab = mode === "both" ? activeTab : mode;

  return (
    <div className="bg-surface rounded-container border border-line p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-3">
        {mode === "both" ? (
          <div className="flex items-center gap-2 text-caption font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("lockers")}
              className={`min-h-10 lg:min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control cursor-pointer transition-colors ${
                effectiveTab === "lockers"
                  ? "bg-chip-active text-chip-active-fg"
                  : "text-fg-2 hover:bg-sunken hover:text-fg"
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lockers ({floorLockers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("waitlist")}
              className={`min-h-10 lg:min-h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-control cursor-pointer transition-colors ${
                effectiveTab === "waitlist"
                  ? "bg-chip-active text-chip-active-fg"
                  : "text-fg-2 hover:bg-sunken hover:text-fg"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                Waitlist ({waitlist.filter((w) => w.status === "WAITING").length})
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-section font-semibold text-fg">
            {mode === "lockers" ? (
              <>
                <Lock className="w-4 h-4 text-accent" />
                <span>Floor {floor} Lockers ({floorLockers.length})</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4 text-accent" />
                <span>
                  Shift Waitlist ({waitlist.filter((w) => w.status === "WAITING").length} waiting)
                </span>
              </>
            )}
          </div>
        )}

        <div className="text-caption tabular-nums text-fg-2 bg-sunken px-3 py-1.5 rounded-control border border-line">
          Floating Pool ({shift.name}):{" "}
          <strong className="text-fg">
            {floating.availableFloatingSlots} / {floating.totalFlexibleSeats} free
          </strong>
        </div>
      </div>

      {effectiveTab === "lockers" ? (
        <div className="space-y-4 text-caption">
          {canManageLockers && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-fg-2">Assign to:</span>
                <SelectDropdown
                  variant="compact"
                  aria-label="Assign locker to student"
                  value={assignStudentId}
                  onChange={(e) => setAssignStudentId(e.target.value)}
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.studentCode})
                    </option>
                  ))}
                </SelectDropdown>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleGenerateLockers()}
              >
                <Plus className="w-3.5 h-3.5 text-accent" />
                <span>Add 6 Lockers</span>
              </Button>
            </div>
          )}

          <div className="flex justify-end">
            <SortControl
              value={lockerSortKey}
              defaultValue={lockerDefaultKey}
              onChange={setLockerSortKey}
              onReset={resetLockerSort}
              options={[
                { key: "default", label: "Locker # (urgent pinned)", description: "Overdue or expiring pinned on top" },
                { key: "status", label: "Status" },
                { key: "student", label: "Student" },
              ]}
            />
          </div>

          {floorLockers.length === 0 ? (
            <p className="text-fg-3 py-4">
              No lockers configured on Floor {floor} yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {floorLockers.map((lk) => (
                <div
                  key={lk.id}
                  className="p-3 rounded-control border border-line bg-sunken space-y-2"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-semibold text-fg">
                      {lk.lockerCode}
                    </span>
                    <Badge
                      variant={
                        lk.status === "AVAILABLE"
                          ? "active"
                          : lk.status === "ASSIGNED"
                            ? "expiring"
                            : "overdue"
                      }
                    >
                      {lk.status}
                    </Badge>
                  </div>
                  <div className="text-overline text-fg-3 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>{lk.keyStatus}</span>
                  </div>
                  <div className="text-overline tabular-nums text-fg-2">
                    {formatPaise(lk.rentPaise)}/mo
                  </div>
                  {lk.assignedStudentName && (
                    <div className="text-overline font-semibold text-fg truncate">
                      {lk.assignedStudentName}
                    </div>
                  )}
                  {canManageLockers && (
                    <div className="pt-1">
                      {lk.status === "AVAILABLE" ? (
                        <Button
                          size="sm"
                          onClick={() => void handleLockerAction(lk.id, "ASSIGN")}
                          className="w-full"
                        >
                          Assign
                        </Button>
                      ) : lk.status === "ASSIGNED" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleLockerAction(lk.id, "RELEASE")}
                          className="w-full"
                        >
                          Release Key
                        </Button>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-caption">
          {canManageLockers && (
            <form
              onSubmit={handleAddWaitlist}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-sunken p-3 rounded-control border border-line"
            >
            <input
              type="text"
              value={wlName}
              onChange={(e) => setWlName(e.target.value)}
              placeholder="Student name"
              className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
            <input
              type="tel"
              inputMode="tel"
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm tabular-nums focus:outline-none focus:border-accent"
            />
            <input
              type="text"
              value={wlNotes}
              onChange={(e) => setWlNotes(e.target.value)}
              placeholder="Preference notes (optional)"
              className="min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm focus:outline-none focus:border-accent"
            />
            <Button type="submit" size="md">
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Waitlist</span>
            </Button>
          </form>
          )}

          <div className="flex justify-end">
            <SortControl
              value={waitlistSortKey}
              defaultValue={waitlistDefaultKey}
              onChange={setWaitlistSortKey}
              onReset={resetWaitlistSort}
              options={[
                { key: "default", label: "Oldest first (FIFO)", description: "First come, first served" },
                { key: "shift", label: "Shift preference" },
              ]}
            />
          </div>

          {sortedWaitlist.length === 0 ? (
            <p className="text-fg-3 py-4">No students on the waitlist.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-secondary">
                <thead>
                  <tr className="h-10 border-b border-line text-fg-3 text-overline uppercase">
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Mobile</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sortedWaitlist.map((w) => (
                    <tr key={w.id} className="h-[52px] hover:bg-sunken transition-colors">
                      <td className="py-2 px-3 font-medium text-fg">
                        {w.studentName}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-fg-2">
                        {w.phone}
                      </td>
                      <td className="py-2 px-3">
                        <Badge
                          variant={
                            w.status === "CONVERTED"
                              ? "active"
                              : w.status === "OFFERED"
                                ? "expiring"
                                : "overdue"
                          }
                        >
                          {w.status}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleWaitlistStatus(w.id, "OFFERED", w)}
                          className="text-ok"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Offer</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleWaitlistStatus(w.id, "CONVERTED")}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Convert</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleWaitlistStatus(w.id, "CANCELLED")}
                          className="text-bad hover:bg-bad-tint"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>Cancel</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
