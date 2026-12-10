"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Lock, Clock, Plus, KeyRound, MessageCircle, CheckCircle2, XCircle } from "lucide-react";
import type { Locker, Seat, Shift, Student, WaitlistEntry } from "@/types";
import { Badge } from "@/components/ui/Badge";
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
}: {
  tenantId: string;
  userRole: string;
  floor: number;
  shift: Shift;
  seats: Seat[];
  students: Student[];
  onNotify: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  initialTab?: "lockers" | "waitlist";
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
  const [activeTab, setActiveTab] = useState<"lockers" | "waitlist">(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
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

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("lockers")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
              activeTab === "lockers"
                ? "bg-[#00A896] text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lockers ({floorLockers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("waitlist")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer ${
              activeTab === "waitlist"
                ? "bg-[#00A896] text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              Waitlist ({waitlist.filter((w) => w.status === "WAITING").length})
            </span>
          </button>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          Floating Pool ({shift.name}):{" "}
          <strong className="text-[#0D2137]">
            {floating.availableFloatingSlots} / {floating.totalFlexibleSeats} free
          </strong>
        </div>
      </div>

      {activeTab === "lockers" ? (
        <div className="space-y-4 text-xs">
          {canManageLockers && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600">Assign to:</span>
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
              <button
                type="button"
                onClick={() => void handleGenerateLockers()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#0D2137] font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#00A896]" />
                <span>Add 6 Lockers</span>
              </button>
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
            <p className="text-slate-500 py-4">
              No lockers configured on Floor {floor} yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {floorLockers.map((lk) => (
                <div
                  key={lk.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#0D2137]">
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
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" />
                    <span>{lk.keyStatus}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    {formatPaise(lk.rentPaise)}/mo
                  </div>
                  {lk.assignedStudentName && (
                    <div className="text-[11px] font-semibold text-slate-700 truncate">
                      {lk.assignedStudentName}
                    </div>
                  )}
                  {canManageLockers && (
                    <div className="pt-1">
                      {lk.status === "AVAILABLE" ? (
                        <button
                          type="button"
                          onClick={() => void handleLockerAction(lk.id, "ASSIGN")}
                          className="w-full py-1 rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Assign
                        </button>
                      ) : lk.status === "ASSIGNED" ? (
                        <button
                          type="button"
                          onClick={() => void handleLockerAction(lk.id, "RELEASE")}
                          className="w-full py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Release Key
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4 text-xs">
          {canManageLockers && (
            <form
              onSubmit={handleAddWaitlist}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200"
            >
            <input
              type="text"
              value={wlName}
              onChange={(e) => setWlName(e.target.value)}
              placeholder="Student name"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="tel"
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value)}
              placeholder="10-digit mobile"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
            />
            <input
              type="text"
              value={wlNotes}
              onChange={(e) => setWlNotes(e.target.value)}
              placeholder="Preference notes (optional)"
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add to Waitlist</span>
            </button>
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
            <p className="text-slate-500 py-4">No students on the waitlist.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 text-[11px] uppercase">
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Mobile</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedWaitlist.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2.5 px-3 font-semibold text-[#0D2137]">
                        {w.studentName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">
                        {w.phone}
                      </td>
                      <td className="py-2.5 px-3">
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
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void handleWaitlistStatus(w.id, "OFFERED", w)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Offer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleWaitlistStatus(w.id, "CONVERTED")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Convert</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleWaitlistStatus(w.id, "CANCELLED")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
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
