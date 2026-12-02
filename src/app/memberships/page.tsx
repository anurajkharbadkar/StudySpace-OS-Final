"use client";

import React, { useState } from "react";
import {
  Receipt,
  PauseCircle,
  PlayCircle,
  Clock,
  AlertTriangle,
  Calendar,
  ArrowRight,
  X,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SearchInput } from "@/components/ui/SearchInput";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import type { ActiveMembership, StudentStatus } from "@/types";

interface MembershipRowItem {
  studentId: string;
  studentCode: string;
  studentName: string;
  phone: string;
  studentStatus: StudentStatus;
  membership?: ActiveMembership;
}

export default function MembershipsPage() {
  const {
    students,
    pauseMembership,
    resumeMembership,
    showToast,
  } = useStudySpace();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "EXPIRING" | "PAUSED" | "OVERDUE">("ALL");

  // Pause modal state
  const [pauseModalStudent, setPauseModalStudent] = useState<MembershipRowItem | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [expectedResumeDate, setExpectedResumeDate] = useState("");

  // Collect all students with memberships
  const membershipItems: MembershipRowItem[] = students.map((s) => ({
    studentId: s.id,
    studentCode: s.studentCode,
    studentName: s.fullName,
    phone: s.phone,
    studentStatus: s.status,
    membership: s.activeMembership,
  }));

  const filteredItems = membershipItems.filter((item) => {
    const m = item.membership;
    if (!m) return false;

    const matchesSearch =
      item.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.studentCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.phone.includes(searchQuery) ||
      m.seatCode.toLowerCase().includes(searchQuery.toLowerCase());

    const memStatus = m.status;
    const matchesStatus =
      statusFilter === "ALL" ||
      memStatus === statusFilter ||
      (statusFilter === "EXPIRING" && item.studentStatus === "EXPIRING") ||
      (statusFilter === "OVERDUE" && (m.balanceDue > 0 || item.studentStatus === "OVERDUE"));

    return matchesSearch && matchesStatus;
  });

  const activeCount = membershipItems.filter((i) => i.membership?.status === "ACTIVE").length;
  const pausedCount = membershipItems.filter((i) => i.membership?.status === "PAUSED").length;
  const expiringCount = membershipItems.filter((i) => i.studentStatus === "EXPIRING").length;
  const overdueCount = membershipItems.filter((i) => (i.membership?.balanceDue || 0) > 0).length;

  const handleOpenPauseModal = (item: MembershipRowItem) => {
    setPauseModalStudent(item);
    setPauseReason("");
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    setExpectedResumeDate(nextWeek.toISOString().split("T")[0]);
  };

  const handleConfirmPause = async () => {
    if (!pauseModalStudent) return;
    if (!pauseReason.trim()) {
      showToast("Please enter a valid reason for pausing", "warning");
      return;
    }

    const res = await pauseMembership(pauseModalStudent.studentId, pauseReason, expectedResumeDate);
    showToast(res.message, res.success ? "success" : "error");
    setPauseModalStudent(null);
  };

  const handleResume = async (studentId: string, studentName: string) => {
    const res = await resumeMembership(studentId);
    showToast(`Resumed membership for ${studentName}!`, res.success ? "success" : "error");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00A896]/10 text-[#00A896] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0D2137]">
              Membership Lifecycle
            </h1>
          </div>
          <p className="hidden sm:block text-xs sm:text-sm text-[#64748B] mt-1">
            Track subscription plans, renewal periods, validity banking, and pause states.
          </p>
        </div>
      </div>

      {/* Mobile Compact 2x2 KPIs */}
      <MobileKpiGrid
        items={[
          { label: "Active", value: activeCount, tone: "success" },
          { label: "Paused", value: pausedCount, tone: "default" },
          { label: "Expiring (3d)", value: expiringCount, tone: "warning" },
          { label: "Overdue", value: overdueCount, tone: "danger" },
        ]}
      />

      {/* Metrics Row (Tablet/Desktop) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <MetricCard
          label="Active Memberships"
          value={activeCount}
          icon={Receipt}
          variant="success"
          subValue="Valid seated members"
        />
        <MetricCard
          label="Paused / Banked"
          value={pausedCount}
          icon={PauseCircle}
          variant="default"
          subValue="Validity days frozen"
        />
        <MetricCard
          label="Expiring Within 3 Days"
          value={expiringCount}
          icon={Clock}
          variant="warning"
          subValue="Action required for renewal"
        />
        <MetricCard
          label="Overdue Dues"
          value={overdueCount}
          icon={AlertTriangle}
          variant="danger"
          subValue="Pending fee balance"
        />
      </div>

      {/* Controls & Filter Tabs */}
      {/* Minimal Search & Status Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search name, code, phone, seat..."
          className="flex-1"
        />

        <SegmentedControl
          ariaLabel="Filter membership status"
          value={statusFilter}
          onChange={setStatusFilter}
          fullWidthOnMobile
          options={[
            { value: "ALL", label: "All" },
            { value: "ACTIVE", label: "Active" },
            { value: "EXPIRING", label: "Expiring" },
            { value: "PAUSED", label: "Paused" },
            { value: "OVERDUE", label: "Overdue" },
          ]}
        />
      </div>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs overflow-hidden">
        {/* Mobile & Tablet Membership Cards */}
        <div className="lg:hidden divide-y divide-[#F1F5F9]">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs">
              No memberships matching the current filter.
            </div>
          ) : (
            filteredItems.map((item) => {
              const m = item.membership!;
              const isPaused = m.status === "PAUSED";
              const balanceDuePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);
              return (
                <div key={item.studentId} className="p-4 space-y-3">
                  {/* Row 1: Identity + Seat + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#0D2137] truncate">
                          {item.studentName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono font-bold text-[11px] shrink-0">
                          {m.seatCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {m.planName} | {m.shiftName}
                      </p>
                    </div>
                    {isPaused ? (
                      <Badge variant="neutral">PAUSED</Badge>
                    ) : item.studentStatus === "EXPIRING" ? (
                      <Badge variant="expiring">EXPIRING</Badge>
                    ) : balanceDuePaise > 0 ? (
                      <Badge variant="overdue">OVERDUE</Badge>
                    ) : (
                      <Badge variant="active">ACTIVE</Badge>
                    )}
                  </div>

                  {/* Row 2: Validity + Balance + Action */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="text-xs space-y-0.5">
                      <p className="font-mono tabular-nums text-slate-500">
                        Valid till <span className="text-[#0D2137] font-semibold">{m.endDate}</span>
                      </p>
                      <p className={`font-mono tabular-nums font-semibold ${balanceDuePaise > 0 ? "text-red-600" : "text-emerald-700"}`}>
                        {balanceDuePaise > 0
                          ? `${formatPaise(balanceDuePaise)} due`
                          : `Paid ${formatPaise(m.paidAmountPaise ?? rupeesToPaise(m.paidAmount))}`}
                      </p>
                    </div>
                    {isPaused ? (
                      <button
                        onClick={() => handleResume(item.studentId, item.studentName)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        Resume
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenPauseModal(item)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        Pause
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Memberships Table (Desktop) */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500 text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-5">Student</th>
                <th className="py-3.5 px-4">Plan &amp; Shift</th>
                <th className="py-3.5 px-4">Seat</th>
                <th className="py-3.5 px-4">Validity Window</th>
                <th className="py-3.5 px-4">Fees &amp; Dues</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No memberships matching the current filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const m = item.membership!;
                  const isPaused = m.status === "PAUSED";
                  const balanceDuePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue);

                  return (
                    <tr key={item.studentId} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0D2137]">{item.studentName}</div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {item.studentCode} | {item.phone}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#0D2137]">{m.planName}</div>
                        <div className="text-[11px] text-[#00A896]">{m.shiftName}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono tabular-nums font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                          {m.seatCode}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs text-[#0D2137] flex items-center gap-1.5 font-mono tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{m.startDate}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span>{m.endDate}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-xs text-[#0D2137] font-mono tabular-nums">
                          {formatPaise(m.paidAmountPaise ?? rupeesToPaise(m.paidAmount))} / {formatPaise(m.feePaise ?? rupeesToPaise(m.fee))}
                        </div>
                        {balanceDuePaise > 0 && (
                          <div className="text-[11px] font-mono tabular-nums font-semibold text-red-600">
                            Due: {formatPaise(balanceDuePaise)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isPaused ? (
                          <Badge variant="neutral">PAUSED</Badge>
                        ) : item.studentStatus === "EXPIRING" ? (
                          <Badge variant="expiring">EXPIRING</Badge>
                        ) : balanceDuePaise > 0 ? (
                          <Badge variant="overdue">OVERDUE</Badge>
                        ) : (
                          <Badge variant="active">ACTIVE</Badge>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPaused ? (
                            <button
                              onClick={() => handleResume(item.studentId, item.studentName)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              Resume
                            </button>
                          ) : (
                            <button
                              onClick={() => handleOpenPauseModal(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-colors"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              Pause
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pause Modal */}
      {pauseModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D2137]/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between text-[#0D2137]">
              <div className="flex items-center gap-2">
                <PauseCircle className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base">
                  Pause Membership for {pauseModalStudent.studentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPauseModalStudent(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Freezing this membership freezes remaining validity days. When resumed, the expiration date will be automatically extended by the banked days.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reason for Pause (Required)
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPSC Mains exam trip, family emergency"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expected Resumption Date
                </label>
                <input
                  type="date"
                  value={expectedResumeDate}
                  onChange={(e) => setExpectedResumeDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:border-[#00A896]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setPauseModalStudent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmPause}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#00A896] hover:bg-[#008f80] text-white"
              >
                Confirm Pause
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
