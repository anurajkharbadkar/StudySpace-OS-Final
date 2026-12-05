"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users,
  IndianRupee,
  AlertTriangle,
  AlertCircle,
  UserPlus,
  CheckCircle2,
  CreditCard,
  Grid3X3,
  ArrowRight,
  Sparkles,
  Phone,
  Clock,
  MessageCircle,
  Layers,
  RefreshCw,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { MetricCard } from "@/components/ui/MetricCard";
import { MobileKpiGrid } from "@/components/mobile/MobileKpiGrid";
import { FilterChips } from "@/components/ui/FilterChips";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Drawer";
import { Student } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buildDuesReminderWhatsAppLink } from "@/lib/whatsapp";

export default function DashboardPage() {
  const {
    students,
    seats,
    plans,
    shifts,
    selectedShiftId,
    payments,
    attendance,
    currentTenantId,
    isHydrating,
    hydrationError,
    retryHydration,
    checkOutStudent,
    renewMembership,
    occupiedSeatsCount,
    totalSeatsCount,
    todayCollectionTotalPaise,
    todayCashTotalPaise,
    todayUpiTotalPaise,
    expiringMembershipsCount,
    duesOutstandingCount,
    duesOutstandingTotalPaise,
    currentlyInsideCount,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canAdmit = hasUserPermission("ADMISSION_CREATE");
  const canPunchAttendance = hasUserPermission("ATTENDANCE_PUNCH");
  const canRenew =
    hasUserPermission("ADMISSION_CREATE") || hasUserPermission("PAYMENT_COLLECT");
  const canViewFinancials =
    hasUserPermission("REPORTS_FINANCIAL_VIEW") ||
    hasUserPermission("DAILY_CASH_TOTAL_VIEW");

  // Renewal drawer state
  const [selectedStudentForRenewal, setSelectedStudentForRenewal] = useState<Student | null>(null);
  const [renewPlanId, setRenewPlanId] = useState(() => plans[0]?.id || "");
  const [renewMethod, setRenewMethod] = useState<"CASH" | "UPI">("UPI");

  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.id === renewPlanId)) {
      setRenewPlanId(plans[0].id);
    }
  }, [plans, renewPlanId]);
  const [attentionTab, setAttentionTab] = useState<"EXPIRING" | "DUES">("EXPIRING");
  const [todayReadable, setTodayReadable] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setTodayReadable(
        new Date().toLocaleDateString("en-IN", {
          weekday: "long",
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      );
    });
    return () => {
      active = false;
    };
  }, []);

  // Spatial floor stats
  const floor1Seats = seats.filter((s) => s.floor === 1);
  const floor1Occupied = floor1Seats.filter((s) => s.status === "OCCUPIED" || s.status === "EXPIRING").length;
  const floor1Rate = floor1Seats.length > 0 ? Math.round((floor1Occupied / floor1Seats.length) * 100) : 0;

  const floor2Seats = seats.filter((s) => s.floor === 2);
  const floor2Occupied = floor2Seats.filter((s) => s.status === "OCCUPIED" || s.status === "EXPIRING").length;
  const floor2Rate = floor2Seats.length > 0 ? Math.round((floor2Occupied / floor2Seats.length) * 100) : 0;

  // Filter expiring and dues students
  const expiringStudents = students.filter(
    (s) => s.status === "EXPIRING" || s.status === "OVERDUE"
  );
  const duesStudents = students.filter(
    (s) => (s.activeMembership?.balanceDue || 0) > 0 || s.status === "OVERDUE"
  );

  const displayList = attentionTab === "EXPIRING" ? expiringStudents : duesStudents;

  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const libraryName =
    currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Apex Study Library";

  const handleOpenWhatsApp = (student: Student) => {
    const balanceDuePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);
    const waUrl = buildDuesReminderWhatsAppLink({
      phone: student.phone,
      studentName: student.fullName,
      libraryName,
      shiftName: student.activeMembership?.shiftName || activeShift?.name || "Study Shift",
      expiryDate: student.activeMembership?.endDate,
      seatCode: student.activeMembership?.seatCode || "FLEX",
      balanceDuePaise,
    });
    if (!waUrl) {
      showToast("Valid student phone number is required for WhatsApp reminders.", "warning");
      return;
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // Recent attendance entries
  const recentAttendance = attendance.slice(0, 6);

  const handleQuickCheckOut = async (studentId: string) => {
    const res = await checkOutStudent(studentId);
    showToast(res.message, res.success ? "success" : "error");
  };

  const handleConfirmRenewal = async () => {
    if (!selectedStudentForRenewal || !selectedStudentForRenewal.activeMembership) return;
    const selectedPlan = plans.find((p) => p.id === renewPlanId) || plans[0];
    if (!selectedPlan) return;
    const renewAmount = selectedPlan.basePrice || 1200;
    const res = await renewMembership(
      selectedStudentForRenewal.id,
      selectedPlan.id,
      selectedStudentForRenewal.activeMembership.shiftId,
      selectedStudentForRenewal.activeMembership.seatId,
      renewAmount,
      renewMethod
    );
    if (res.success) {
      showToast(`Renewed membership for ${selectedStudentForRenewal.fullName}!`, "success");
      setSelectedStudentForRenewal(null);
    } else if (res.message) {
      showToast(res.message, "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#0D2137]">
              Operations Dashboard
            </h1>
            <span className="p-1 rounded-full bg-[#E6F7F5] text-[#00A896]">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <p className="hidden sm:block text-sm text-[#64748B] mt-1 font-mono tabular-nums">
            {todayReadable ? `${todayReadable} | ` : ""}{activeShift?.name || "Active Shift"} operational across Floor 1 and Floor 2.
          </p>
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-2.5">
          {canAdmit && (
            <Link
              href="/admissions/new"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold shadow-sm transition-all shadow-[#00A896]/20 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              New Admission
            </Link>
          )}
          {canPunchAttendance && (
            <Link
              href="/attendance"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#0D2137] hover:bg-[#F8FAFC] text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#00A896]" />
              Check In
            </Link>
          )}
        </div>
      </div>

      {/* Hydration Error & Loading States */}
      {hydrationError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{hydrationError}</span>
          </div>
          <button
            type="button"
            onClick={() => void retryHydration()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {isHydrating && (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-28 rounded-xl bg-slate-200/70 border border-slate-200" />
          ))}
        </div>
      )}

      {/* Mobile Compact 2x2 KPI Grid */}
      <MobileKpiGrid
        items={[
          {
            label: "Occupied Seats",
            value: `${occupiedSeatsCount} / ${totalSeatsCount}`,
            tone: "success",
          },
          {
            label: "Collected Today",
            value: canViewFinancials ? formatPaise(todayCollectionTotalPaise) : "Restricted",
            tone: "default",
          },
          {
            label: "Expiring (3d)",
            value: expiringMembershipsCount,
            tone: expiringMembershipsCount > 0 ? "warning" : "default",
          },
          {
            label: "Dues Pending",
            value: formatPaise(duesOutstandingTotalPaise),
            tone: duesOutstandingCount > 0 ? "danger" : "default",
          },
        ]}
      />

      {/* 4 Core KPI Metric Cards (Tablet/Desktop) */}
      <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Occupied Seats"
          value={occupiedSeatsCount}
          subValue={`/ ${totalSeatsCount} total`}
          trend={{ text: `${totalSeatsCount > 0 ? Math.round((occupiedSeatsCount/totalSeatsCount)*100) : 0}% occupancy`, positive: true }}
          icon={Users}
          variant="success"
        />

        <MetricCard
          label="Today's Collections"
          value={canViewFinancials ? formatPaise(todayCollectionTotalPaise) : "Restricted"}
          subValue={
            canViewFinancials
              ? `Cash: ${formatPaise(todayCashTotalPaise)} | UPI: ${formatPaise(todayUpiTotalPaise)}`
              : "Requires financial view permission"
          }
          trend={{ text: `${payments.length} ledger receipts`, positive: true }}
          icon={IndianRupee}
          variant="default"
        />

        <MetricCard
          label="Expiring Memberships"
          value={expiringMembershipsCount}
          subValue="Next 3 days"
          trend={{ text: "Action required", positive: false }}
          icon={AlertTriangle}
          variant={expiringMembershipsCount > 0 ? "warning" : "default"}
        />

        <MetricCard
          label="Dues Outstanding"
          value={formatPaise(duesOutstandingTotalPaise)}
          subValue={`${duesOutstandingCount} student accounts`}
          trend={{ text: "Pending clearance", positive: false }}
          icon={AlertCircle}
          variant={duesOutstandingCount > 0 ? "danger" : "default"}
        />
      </div>

      {/* Spatial Floor Capacity Bar Widget */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Floor 1 Spatial Bar */}
        <Link
          href="/seats"
          className="p-4 rounded-2xl bg-white border border-slate-200/80 hover:border-[#00A896] transition-colors flex items-center justify-between group"
        >
          <div className="space-y-1.5 flex-1 pr-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0D2137] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#00A896]" />
                Floor 1 | Silent Study & Cabins
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-[#00A896]">{floor1Rate}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#00A896] rounded-full transition-all duration-300"
                style={{ width: `${floor1Rate}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              {floor1Occupied} of {floor1Seats.length} desks in use | {floor1Seats.length - floor1Occupied} vacant
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold text-[#00877A] bg-[#E6F7F5] group-hover:bg-[#99E2D8]/40 shrink-0 inline-flex items-center gap-1">
            <span>View Floor 1</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        {/* Floor 2 Spatial Bar */}
        <Link
          href="/seats"
          className="p-4 rounded-2xl bg-white border border-slate-200/80 hover:border-[#00A896] transition-colors flex items-center justify-between group"
        >
          <div className="space-y-1.5 flex-1 pr-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0D2137] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                Floor 2 | Reading Hall & Pods
              </span>
              <span className="text-xs font-bold font-mono tabular-nums text-blue-600">{floor2Rate}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-300"
                style={{ width: `${floor2Rate}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              {floor2Occupied} of {floor2Seats.length} desks in use | {floor2Seats.length - floor2Occupied} vacant
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 group-hover:bg-blue-100 shrink-0 inline-flex items-center gap-1">
            <span>View Floor 2</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>

      {/* Main Two Column Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Action Required Priority Queue (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden flex flex-col">
          <div className="px-6 py-3.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 bg-white">
            <FilterChips
              ariaLabel="Priority queue filter"
              value={attentionTab}
              onChange={setAttentionTab}
              options={[
                { value: "EXPIRING", label: "Expiring", count: expiringStudents.length },
                { value: "DUES", label: "Pending Dues", count: duesStudents.length },
              ]}
            />

            <span className="text-xs font-medium text-[#5E7279] tabular-nums">
              {displayList.length} requiring follow-up
            </span>
          </div>

          <div className="divide-y divide-[#F1F5F9] flex-1 overflow-y-auto max-h-[380px]">
            {displayList.length === 0 ? (
              <div className="p-8 text-center text-[#64748B]">
                <p className="text-sm">No items requiring immediate action.</p>
              </div>
            ) : (
              displayList.map((student) => (
                <div
                  key={student.id}
                  className="p-4 sm:px-6 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#E6F7F5] text-[#00A896] font-bold text-sm flex items-center justify-center shrink-0 border border-[#99E2D8]">
                      {student.fullName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#0D2137] truncate">
                          {student.fullName}
                        </span>
                        <span className="text-xs font-mono px-1.5 py-0.5 bg-slate-100 rounded text-slate-700 font-semibold whitespace-nowrap shrink-0">
                          {student.activeMembership?.seatCode || "FLEX"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] mt-0.5">
                        <span className="flex items-center gap-1 whitespace-nowrap">
                          <Phone className="w-3 h-3" />
                          {student.phone}
                        </span>
                        <span className={`whitespace-nowrap ${attentionTab === "EXPIRING" ? "text-amber-700 font-semibold" : "text-red-700 font-semibold"}`}>
                          {attentionTab === "EXPIRING"
                            ? `Exp: ${student.activeMembership?.endDate || "Soon"}`
                            : `Due: ${formatPaise(student.activeMembership?.balanceDuePaise ?? rupeesToPaise(student.activeMembership?.balanceDue || 0))}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* WhatsApp 1-click alert */}
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsApp(student)}
                      title="Send WhatsApp renewal alert"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50 border border-emerald-200 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>

                    {canRenew && (
                      <button
                        onClick={() => setSelectedStudentForRenewal(student)}
                        className="px-4 min-h-[44px] rounded-lg bg-[#00A896] hover:bg-[#008f80] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Renew
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 bg-[#F8FAFC] border-t border-[#E2E8F0] px-6 flex justify-between items-center text-xs">
            <span className="text-[#64748B]">Automated WhatsApp reminders supported</span>
            <Link
              href="/students"
              className="text-[#00A896] hover:underline font-semibold flex items-center gap-1"
            >
              View all students <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Right Column: Live Attendance Stream (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between bg-white">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00A896]" />
              <h2 className="text-base font-bold text-[#0D2137]">Live Attendance Stream</h2>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#E6F7F5] text-[#00877A] border border-[#99E2D8]">
              {currentlyInsideCount} Inside
            </span>
          </div>

          <div className="divide-y divide-[#F1F5F9] flex-1 overflow-y-auto max-h-[380px]">
            {recentAttendance.length === 0 ? (
              <div className="p-8 text-center text-[#64748B]">
                <p className="text-sm">No students currently checked in today.</p>
              </div>
            ) : (
              recentAttendance.map((record) => (
                <div
                  key={record.id}
                  className="p-3.5 sm:px-6 hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-xs text-[#0D2137] truncate">
                        {record.studentName}
                      </p>
                      <p className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono font-medium text-slate-700">
                          {record.seatCode}
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {record.timestamp}
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleQuickCheckOut(record.studentId)}
                    className="px-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  >
                    Out
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="p-3 bg-[#F8FAFC] border-t border-[#E2E8F0] px-6 flex justify-between items-center text-xs">
            <span className="text-[#64748B]">Morning Shift active</span>
            <Link
              href="/attendance"
              className="text-[#00A896] hover:underline font-semibold flex items-center gap-1"
            >
              Open Terminal <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Dock */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-6">
        <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-4">
          Quick Operational Shortcuts
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <Link
            href="/admissions/new"
            className="p-3 sm:p-4 rounded-xl border border-[#E2E8F0] hover:border-[#00A896] hover:bg-[#E6F7F5]/30 transition-all flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#E6F7F5] text-[#00A896] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0D2137]">New Admission</p>
              <p className="text-xs text-[#64748B]">Atomic 5-step stepper</p>
            </div>
          </Link>

          <Link
            href="/attendance"
            className="p-3 sm:p-4 rounded-xl border border-[#E2E8F0] hover:border-[#00A896] hover:bg-[#E6F7F5]/30 transition-all flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#16A34A] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0D2137]">Check-In Terminal</p>
              <p className="text-xs text-[#64748B]">Instant search match</p>
            </div>
          </Link>

          <Link
            href="/seats"
            className="p-3 sm:p-4 rounded-xl border border-[#E2E8F0] hover:border-[#00A896] hover:bg-[#E6F7F5]/30 transition-all flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Grid3X3 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0D2137]">Spatial Seat Map</p>
              <p className="text-xs text-[#64748B]">Shift & Floor layouts</p>
            </div>
          </Link>

          <Link
            href="/payments"
            className="p-3 sm:p-4 rounded-xl border border-[#E2E8F0] hover:border-[#00A896] hover:bg-[#E6F7F5]/30 transition-all flex items-center gap-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#FAF5FF] text-[#9333EA] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0D2137]">Payments & Closing</p>
              <p className="text-xs text-[#64748B]">Cash vs UPI drawer</p>
            </div>
          </Link>
        </div>
      </div>

      {/* 1-Click Renewal Slide-Over Drawer */}
      <Drawer
        isOpen={!!selectedStudentForRenewal}
        onClose={() => setSelectedStudentForRenewal(null)}
        title="1-Click Membership Renewal"
        subtitle={`Extending seat allocation for ${selectedStudentForRenewal?.fullName}`}
      >
        {selectedStudentForRenewal && selectedStudentForRenewal.activeMembership && (
          <div className="space-y-5">
            {/* Student mini card */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-[#0D2137] text-base">
                  {selectedStudentForRenewal.fullName}
                </span>
                <Badge variant="active">{selectedStudentForRenewal.activeMembership.seatCode}</Badge>
              </div>
              <p className="text-xs text-[#64748B]">
                {selectedStudentForRenewal.phone} | {selectedStudentForRenewal.activeMembership.shiftName}
              </p>
              <p className="text-xs text-amber-700 font-semibold mt-1">
                Current validity ends: {selectedStudentForRenewal.activeMembership.endDate}
              </p>
            </div>

            {/* Plan selection */}
            <div>
              <label className="block text-xs font-bold text-[#0D2137] uppercase tracking-wider mb-2">
                Renewal Duration
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {plans.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setRenewPlanId(p.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      renewPlanId === p.id
                        ? "border-[#00A896] bg-[#E6F7F5] text-[#0D2137]"
                        : "border-[#E2E8F0] hover:border-slate-300 bg-white"
                    }`}
                  >
                    <p className="text-xs font-semibold">
                      {p.name} ({p.durationDays} Days)
                    </p>
                    <p className="text-sm font-bold text-[#00A896] mt-0.5 tabular-nums">
                      {formatPaise(p.basePricePaise ?? p.basePrice * 100)}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="block text-xs font-bold text-[#0D2137] uppercase tracking-wider mb-2">
                Payment Mode
              </label>
              <div className="flex gap-3">
                {(["UPI", "CASH"] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setRenewMethod(method)}
                    className={`flex-1 py-2.5 rounded-xl border text-xs font-bold transition-all ${
                      renewMethod === method
                        ? "border-[#00A896] bg-[#00A896] text-white"
                        : "border-[#E2E8F0] text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {/* Price Preview */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Renewal Cost:</span>
                <span className="font-bold text-[#0D2137]">{formatPaise(renewPlanId === "plan-quarterly" ? 320000 : 120000)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Seat Retention:</span>
                <span className="font-semibold text-[#00A896]">
                  Preserved ({selectedStudentForRenewal.activeMembership.seatCode})
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-sm">
                <span>Amount Collected:</span>
                <span className="text-[#00A896] font-mono">{formatPaise(renewPlanId === "plan-quarterly" ? 320000 : 120000)}</span>
              </div>
            </div>

            {/* Submit */}
            <div className="pt-3 flex gap-3">
              <button
                onClick={handleConfirmRenewal}
                className="flex-1 py-3 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-sm transition-colors shadow-sm cursor-pointer"
              >
                Confirm Renewal & Generate Receipt
              </button>
              <button
                onClick={() => setSelectedStudentForRenewal(null)}
                className="px-4 py-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
