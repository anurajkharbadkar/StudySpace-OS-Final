"use client";

import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  LogOut,
  QrCode,
  Clock,
  Phone,
  UserCheck,
  Download,
  AlertTriangle,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { Badge } from "@/components/ui/Badge";
import { SearchInput } from "@/components/ui/SearchInput";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { ActiveSession, OverstayStatus, Student } from "@/types";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buildOverstayAlertWhatsAppLink } from "@/lib/whatsapp";

function getOverstayBadgeProps(status?: OverstayStatus, overstayMinutes = 0): {
  variant: "on_time" | "grace_period" | "overstay" | "critical_overstay";
  label: string;
} {
  switch (status) {
    case "CRITICAL_OVERSTAY":
      return { variant: "critical_overstay", label: `+${overstayMinutes}m CRITICAL` };
    case "OVERSTAY":
      return { variant: "overstay", label: `+${overstayMinutes}m OVERSTAY` };
    case "GRACE_PERIOD":
      return { variant: "grace_period", label: `+${overstayMinutes}m GRACE` };
    case "ON_TIME":
    default:
      return { variant: "on_time", label: "ON TIME" };
  }
}

export default function AttendanceTerminalPage() {
  const {
    students,
    seats,
    shifts,
    selectedShiftId,
    attendance,
    activeSessions,
    isHydrating,
    hydrationError,
    attendanceError,
    retryHydration,
    refreshAttendance,
    checkInStudent,
    checkOutStudent,
    currentlyInsideCount,
    currentTenantId,
    exportCsv,
    showToast,
  } = useStudySpace();

  const [searchQuery, setSearchQuery] = useState("");
  const [filterFloor, setFilterFloor] = useState<number | "ALL">("ALL");
  const [onlyOverstaying, setOnlyOverstaying] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [todayReadable, setTodayReadable] = useState("");

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setTodayReadable(
        new Date().toLocaleDateString("en-IN", {
          weekday: "short",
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

  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const libraryName =
    currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Apex Study Library";

  // Derive active session list from server-enriched activeSessions (with attendance fallback if /api/attendance failed)
  const resolvedSessions: ActiveSession[] =
    activeSessions.length > 0 || !attendanceError
      ? activeSessions
      : attendance
          .filter((a) => a.type === "CHECK_IN")
          .map((a) => ({
            tenantId: a.tenantId,
            studentId: a.studentId,
            studentName: a.studentName,
            seatCode: a.seatCode,
            shiftId: a.shiftId,
            shiftName: a.shiftName,
            checkInTime: a.timestamp,
            date: a.date,
            overstayStatus: a.overstayStatus ?? "ON_TIME",
            overstayMinutes: a.overstayMinutes ?? 0,
            isOverstaying:
              a.overstayStatus === "OVERSTAY" || a.overstayStatus === "CRITICAL_OVERSTAY",
          }));

  // Find matching student
  const queryClean = searchQuery.trim().toLowerCase();
  const matchedStudent: Student | undefined =
    queryClean.length >= 2
      ? students.find(
          (s) =>
            s.fullName.toLowerCase().includes(queryClean) ||
            (queryClean.replace(/\D/g, "").length > 0 &&
              s.phone.replace(/\D/g, "").includes(queryClean.replace(/\D/g, ""))) ||
            (s.activeMembership?.seatCode &&
              s.activeMembership.seatCode.toLowerCase().includes(queryClean)) ||
            s.studentCode.toLowerCase().includes(queryClean)
        )
      : undefined;

  const isInside = matchedStudent
    ? resolvedSessions.some((s) => s.studentId === matchedStudent.id) ||
      attendance.some((a) => a.studentId === matchedStudent.id && a.type === "CHECK_IN")
    : false;

  const handleCheckIn = (studentId: string) => {
    const res = checkInStudent(studentId);
    showToast(res.message, res.success ? "success" : "error");
    if (res.success) {
      setSearchQuery("");
    }
  };

  const handleCheckOut = (studentId: string) => {
    const res = checkOutStudent(studentId);
    showToast(res.message, res.success ? "success" : "error");
    if (res.success) {
      setSearchQuery("");
    }
  };

  const handleNotifyOverstay = (session: ActiveSession) => {
    const student = students.find((s) => s.id === session.studentId);
    const phone = student?.phone || "";
    const matchedShift = shifts.find(
      (sh) => sh.id === session.shiftId || sh.name === session.shiftName
    );
    const waUrl = buildOverstayAlertWhatsAppLink({
      phone,
      studentName: session.studentName,
      libraryName,
      shiftName: session.shiftName,
      scheduledEndTime: session.shiftEndTime || matchedShift?.endTime || "Shift End",
      seatCode: session.seatCode,
      overstayMinutes: session.overstayMinutes ?? 0,
    });
    if (!waUrl) {
      showToast("Valid student phone number is required to send WhatsApp alert.", "warning");
      return;
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const overstayingSessions = resolvedSessions.filter((s) => s.isOverstaying === true);
  const criticalSessions = resolvedSessions.filter(
    (s) => s.overstayStatus === "CRITICAL_OVERSTAY"
  );

  const filteredSessions = resolvedSessions.filter((s) => {
    if (onlyOverstaying && !s.isOverstaying) return false;
    if (filterFloor === "ALL") return true;
    const seatRecord = seats.find((seat) => seat.seatCode === s.seatCode);
    const seatNum = parseInt(s.seatCode.replace(/\D/g, ""), 10);
    const floor = seatRecord?.floor ?? (seatNum <= 40 ? 1 : 2);
    return floor === filterFloor;
  });

  const activeCountDisplay =
    resolvedSessions.length > 0 ? resolvedSessions.length : currentlyInsideCount;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Terminal Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0D2137]">
            Attendance Terminal
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 font-mono tabular-nums">
            {todayReadable ? `${todayReadable} | ` : ""}{activeShift?.name || "Active Shift"} |{" "}
            <span className="font-semibold text-[#00A896]">
              {activeCountDisplay} students currently inside
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => exportCsv("attendance")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0D2137] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#00A896]" />
            <span>Export CSV</span>
          </button>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            Scanner Ready
          </span>
        </div>
      </div>

      {/* Error Banner (Non-destructive with Retry) */}
      {(hydrationError || attendanceError) && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{hydrationError || attendanceError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void retryHydration();
              void refreshAttendance();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Urgent Overstay Alert Banner */}
      {criticalSessions.length > 0 && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="text-xs text-[#991B1B]">
              <p className="font-bold">
                Urgent Shift Overstay Alert ({criticalSessions.length} active over 45m)
              </p>
              <p className="mt-0.5 font-mono tabular-nums hidden sm:block">
                Seats:{" "}
                {criticalSessions
                  .map((s) => `${s.seatCode} (+${s.overstayMinutes ?? 0}m)`)
                  .join(" | ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyOverstaying(true)}
            className="px-3 py-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            Isolate Overstaying
          </button>
        </div>
      )}

      {/* Compact Enterprise Universal Search Bar */}
      <div className="relative">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search student by name, phone number (e.g. 98765), or seat (e.g. S-012)..."
          autoFocus
          endAdornment={
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="px-2.5 py-1 rounded-lg bg-[#E6F7F5] hover:bg-[#99E2D8]/40 text-[#00877A] text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#99E2D8]"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan QR</span>
            </button>
          }
        />

        {searchQuery.length > 0 && !matchedStudent && (
          <p className="text-xs text-[#64748B] mt-2 px-2">
            Type at least 2 characters. Showing live match...
          </p>
        )}
      </div>

      {/* Instant Student Match Preview Card */}
      {matchedStudent && (
        <div className="bg-white rounded-2xl border-2 border-[#00A896] p-5 sm:p-6 shadow-lg shadow-[#00A896]/10 animate-in fade-in zoom-in-98 duration-150">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            {/* Student info */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-[#0D2137] text-white font-bold text-lg flex items-center justify-center shrink-0 shadow-md">
                {matchedStudent.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-lg font-bold text-[#0D2137]">{matchedStudent.fullName}</h3>
                  <Badge variant={matchedStudent.status === "ACTIVE" ? "active" : "expiring"}>
                    {matchedStudent.status}
                  </Badge>
                  {isInside ? (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
                      Currently Inside
                    </span>
                  ) : (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      Not Checked In
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] mt-1.5">
                  <span className="flex items-center gap-1 font-mono tabular-nums text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {matchedStudent.phone}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="font-mono tabular-nums font-bold text-[#0D2137] bg-slate-100 px-2 py-0.5 rounded">
                    Seat: {matchedStudent.activeMembership?.seatCode || "FLEX"}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>{matchedStudent.activeMembership?.shiftName}</span>
                  <span className="text-slate-300">|</span>
                  <span className="text-amber-700 font-mono tabular-nums font-semibold">
                    Valid till: {matchedStudent.activeMembership?.endDate}
                  </span>
                </div>

                {matchedStudent.activeMembership?.balanceDue ? (
                  <p className="text-xs font-mono tabular-nums font-bold text-red-600 mt-1">
                    Outstanding balance:{" "}
                    {formatPaise(
                      matchedStudent.activeMembership.balanceDuePaise ??
                        rupeesToPaise(matchedStudent.activeMembership.balanceDue)
                    )}{" "}
                    due
                  </p>
                ) : null}
              </div>
            </div>

            {/* Prominent Action Button */}
            <div className="shrink-0 flex items-center gap-3">
              {isInside ? (
                <button
                  type="button"
                  onClick={() => handleCheckOut(matchedStudent.id)}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-red-400" />
                  <span>CHECK OUT NOW</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCheckIn(matchedStudent.id)}
                  className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white font-bold text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-[#00A896]/25 cursor-pointer transform hover:scale-[1.02]"
                >
                  <CheckCircle2 className="w-5 h-5 text-white" />
                  <span>CHECK IN</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton when Hydrating */}
      {isHydrating ? (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3 animate-pulse"
        >
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
          <div className="h-12 w-full bg-slate-100 rounded-xl" />
        </div>
      ) : (
        /* Currently Inside Active Roster Table */
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs overflow-hidden">
          {/* Table Header Bar */}
          <div className="p-4 sm:px-6 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-5 h-5 text-[#00A896]" />
              <h2 className="text-base font-bold text-[#0D2137]">
                Currently Inside Library
              </h2>
              <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-[#E6F7F5] text-[#00877A] border border-[#99E2D8]">
                {filteredSessions.length} Students
              </span>
            </div>

            {/* Filter controls: Overstaying + Floor filter */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyOverstaying((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono tabular-nums font-bold border transition-colors cursor-pointer ${
                  onlyOverstaying
                    ? "bg-[#DC2626] text-white border-[#DC2626] shadow-xs"
                    : overstayingSessions.length > 0
                    ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] hover:bg-[#FEE2E2]"
                    : "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] hover:text-[#0D2137]"
                }`}
              >
                Overstaying ({overstayingSessions.length})
              </button>

              <div className="flex items-center gap-1.5 p-1 bg-[#F1F5F9] rounded-xl text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setFilterFloor("ALL")}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    filterFloor === "ALL"
                      ? "bg-white text-[#0D2137] shadow-xs"
                      : "text-[#64748B] hover:text-[#0D2137]"
                  }`}
                >
                  All Floors
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFloor(1)}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    filterFloor === 1
                      ? "bg-white text-[#0D2137] shadow-xs"
                      : "text-[#64748B] hover:text-[#0D2137]"
                  }`}
                >
                  Floor 1
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFloor(2)}
                  className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                    filterFloor === 2
                      ? "bg-white text-[#0D2137] shadow-xs"
                      : "text-[#64748B] hover:text-[#0D2137]"
                  }`}
                >
                  Floor 2
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#F1F5F9]">
            {filteredSessions.length === 0 ? (
              <div className="py-10 px-4 text-center text-[#64748B] space-y-3">
                <p className="text-sm font-medium">
                  No students currently checked in under this filter.
                </p>
                {onlyOverstaying || filterFloor !== "ALL" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyOverstaying(false);
                      setFilterFloor("ALL");
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowQrModal(true)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Open Gate Pass QR Terminal
                  </button>
                )}
              </div>
            ) : (
              filteredSessions.map((session) => {
                const student = students.find((s) => s.id === session.studentId);
                const badgeProps = getOverstayBadgeProps(
                  session.overstayStatus,
                  session.overstayMinutes ?? 0
                );
                const isOverstaying = Boolean(session.isOverstaying);

                return (
                  <div key={`${session.studentId}-${session.seatCode}`} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#E6F7F5] text-[#00A896] font-bold text-xs flex items-center justify-center shrink-0">
                          {session.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#0D2137] text-sm truncate">
                            {session.studentName}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono tabular-nums">
                            {student?.phone || session.studentId}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono tabular-nums font-bold text-xs shrink-0">
                        {session.seatCode}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 font-mono tabular-nums">
                        In {session.checkInTime} | {session.shiftName}
                      </span>
                      <Badge variant={badgeProps.variant}>
                        <span className="font-mono tabular-nums">{badgeProps.label}</span>
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOverstaying && (
                        <button
                          type="button"
                          onClick={() => handleNotifyOverstay(session)}
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Notify Overstay</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCheckOut(session.studentId)}
                        className={`${isOverstaying ? "flex-1" : "w-full"} min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:text-red-600 hover:border-red-300 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer`}
                      >
                        Check Out
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Table Content (Desktop/Tablet) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] text-[11px] font-bold text-[#64748B] uppercase tracking-wider border-b border-[#E2E8F0]">
                  <th className="py-3 px-6">Student</th>
                  <th className="py-3 px-4">Seat</th>
                  <th className="py-3 px-4">Check-In Time</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4">Overstay Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-6 text-center text-[#64748B]">
                      <div className="space-y-3">
                        <p className="text-sm font-medium">
                          No students currently checked in under this filter.
                        </p>
                        {onlyOverstaying || filterFloor !== "ALL" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOnlyOverstaying(false);
                              setFilterFloor("ALL");
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                          >
                            Reset Filters
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowQrModal(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00A896] hover:bg-[#008f80] text-white text-xs font-semibold cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            Open Gate Pass QR Terminal
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((session) => {
                    const student = students.find((s) => s.id === session.studentId);
                    const badgeProps = getOverstayBadgeProps(
                      session.overstayStatus,
                      session.overstayMinutes ?? 0
                    );
                    const isOverstaying = Boolean(session.isOverstaying);

                    return (
                      <tr
                        key={`${session.studentId}-${session.seatCode}`}
                        className="hover:bg-[#F8FAFC] transition-colors group"
                      >
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#E6F7F5] text-[#00A896] font-bold text-xs flex items-center justify-center shrink-0">
                              {session.studentName.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-[#0D2137] text-sm">
                                {session.studentName}
                              </p>
                              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                                {student?.phone || session.studentId}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-xs text-[#0D2137]">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                            {session.seatCode}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span className="font-mono tabular-nums">{session.checkInTime}</span>
                          </div>
                          {typeof session.elapsedMinutes === "number" && (
                            <p className="text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
                              Elapsed: {session.elapsedMinutes}m
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          <div>{session.shiftName}</div>
                          {session.shiftEndTime && (
                            <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                              Ends {session.shiftEndTime}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge variant={badgeProps.variant}>
                            <span className="font-mono tabular-nums">{badgeProps.label}</span>
                          </Badge>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isOverstaying && (
                              <button
                                type="button"
                                onClick={() => handleNotifyOverstay(session)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Notify Overstay</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCheckOut(session.studentId)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Check Out
                            </button>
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
      )}

      {/* Dynamic Rotating QR Terminal Modal */}
      <QrTerminalModal isOpen={showQrModal} onClose={() => setShowQrModal(false)} />
    </div>
  );
}
