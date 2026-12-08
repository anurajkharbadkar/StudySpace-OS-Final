"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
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
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { Badge } from "@/components/ui/Badge";
import { CsvActionIcon } from "@/components/ui/CsvActionIcon";
import { FilterChips } from "@/components/ui/FilterChips";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { SortControl } from "@/components/ui/SortControl";
import { useModuleSort } from "@/hooks/useModuleSort";
import {
  compareCodes,
  compareDates,
  compareNames,
  compareNullableNumber,
  type AttendanceSortKey,
} from "@/lib/domain/sorting";
import { RecordRow, type RecordRowTone } from "@/components/ui/RecordRow";
import { Section } from "@/components/ui/Section";
import { SearchInput } from "@/components/ui/SearchInput";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { ActiveSession, OverstayStatus, Student } from "@/types";
import { formatCompactDuration, formatShortDate } from "@/lib/domain/formatters";
import { formatPaise, rupeesToPaise } from "@/lib/money";
import { buildOverstayAlertWhatsAppLink } from "@/lib/whatsapp";

function getOverstayBadgeProps(status?: OverstayStatus, overstayMinutes = 0): {
  variant: "on_time" | "grace_period" | "overstay" | "critical_overstay";
  label: string;
} {
  const formatted = formatCompactDuration(overstayMinutes);
  switch (status) {
    case "CRITICAL_OVERSTAY":
      return { variant: "critical_overstay", label: `+${formatted} CRITICAL` };
    case "OVERSTAY":
      return { variant: "overstay", label: `+${formatted} OVERSTAY` };
    case "GRACE_PERIOD":
      return { variant: "grace_period", label: `+${formatted} GRACE` };
    case "ON_TIME":
    default:
      return { variant: "on_time", label: "ON TIME" };
  }
}

function getMobileAttendanceStatus(
  status?: OverstayStatus,
  overstayMinutes = 0
): { tone: RecordRowTone; label: string } {
  switch (status) {
    case "CRITICAL_OVERSTAY":
      return { tone: "bad", label: "Overstaying" };
    case "OVERSTAY":
      return {
        tone: "warn",
        label: overstayMinutes > 0 ? `Over ${formatCompactDuration(overstayMinutes)}` : "Past shift",
      };
    case "GRACE_PERIOD":
      return { tone: "warn", label: "Grace" };
    case "ON_TIME":
    default:
      return { tone: "ok", label: "Inside" };
  }
}

export default function AttendanceTerminalPage() {
  const router = useRouter();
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
    sessionUser,
    tenantMeta,
    exportCsv,
    hasUserPermission,
    showToast,
  } = useStudySpace();

  const canPunchAttendance = hasUserPermission("ATTENDANCE_PUNCH");
  const canExportCsv = hasUserPermission("CSV_EXPORT");

  const {
    sortKey,
    defaultKey,
    setSortKey,
    resetSort,
    stabilizeOrder,
  } = useModuleSort<AttendanceSortKey>({
    moduleKey: "attendance",
    userId: sessionUser?.id || currentTenantId,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [filterFloor, setFilterFloor] = useState<number | "ALL">("ALL");
  const [onlyOverstaying, setOnlyOverstaying] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [todayReadable, setTodayReadable] = useState("");
  const [selectedSession, setSelectedSession] = useState<ActiveSession | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(25);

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
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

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

  const handleCheckIn = async (studentId: string) => {
    const res = await checkInStudent(studentId);
    showToast(res.message, res.success ? "success" : "error");
    if (res.success) {
      setSearchQuery("");
    }
  };

  const handleCheckOut = async (studentId: string) => {
    const res = await checkOutStudent(studentId);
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

  const sortedSessions = stabilizeOrder(
    [...resolvedSessions].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "default") {
        // Longest time inside on top (highest elapsedMinutes / earliest checkInTime)
        cmp = compareNullableNumber(a.elapsedMinutes ?? null, b.elapsedMinutes ?? null, "desc");
        if (cmp === 0) cmp = compareDates(a.checkInTime, b.checkInTime, "asc");
      } else if (sortKey === "name_asc") {
        cmp = compareNames(a.studentName, b.studentName);
      } else if (sortKey === "seat_number") {
        cmp = compareCodes(a.seatCode, b.seatCode);
      } else if (sortKey === "check_in_time") {
        cmp = compareDates(a.checkInTime, b.checkInTime, "desc");
      }
      if (cmp !== 0) return cmp;
      return compareNames(a.studentName, b.studentName) || a.studentId.localeCompare(b.studentId);
    }),
    (s) => s.studentId
  );

  const filteredSessions = sortedSessions.filter((s) => {
    if (onlyOverstaying && !s.isOverstaying) return false;
    if (filterFloor === "ALL") return true;
    const seatRecord = seats.find((seat) => seat.seatCode === s.seatCode);
    const seatNum = parseInt(s.seatCode.replace(/\D/g, ""), 10);
    const floor = seatRecord?.floor ?? (seatNum <= 40 ? 1 : 2);
    return floor === filterFloor;
  });

  const activeCountDisplay =
    resolvedSessions.length > 0 ? resolvedSessions.length : currentlyInsideCount;

  useRegisterMobileActions(
    {
      menuItems: canExportCsv
        ? [
            {
              id: "export-attendance-csv",
              label: "Export Attendance CSV",
              icon: Download,
              onClick: () => exportCsv("attendance"),
            },
          ]
        : [],
    },
    [canExportCsv]
  );

  return (
    <div className="space-y-4 sm:space-y-6 max-w-5xl mx-auto">
      {/* Terminal Title (Desktop lg+; Mobile uses TopNavbar ⋯) */}
      <div className="hidden lg:flex lg:items-center lg:justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight text-[#0D2137]">
          Attendance Terminal
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          {canExportCsv && (
            <CsvActionIcon onExport={() => exportCsv("attendance")} />
          )}

          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] text-xs font-bold">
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

      {/* Minimal Overstay Status Strip */}
      {criticalSessions.length > 0 && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-xl bg-[#FEF2F2]/70 border border-[#FECACA] flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0 text-[#7F1D1D]">
            <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />
            <div className="min-w-0 truncate">
              <span className="font-semibold tabular-nums">
                {criticalSessions.length} active over 45m
              </span>
              <span className="hidden sm:inline text-[#991B1B]/80 font-mono tabular-nums ml-2">
                |{" "}
                {criticalSessions
                  .map((s) => `${s.seatCode} (+${s.overstayMinutes ?? 0}m)`)
                  .join(" | ")}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyOverstaying((prev) => !prev)}
            className="shrink-0 font-semibold text-[#B91C1C] hover:underline cursor-pointer whitespace-nowrap min-h-[28px] px-1"
          >
            {onlyOverstaying ? "Show all" : "Filter"}
          </button>
        </div>
      )}

      {/* Compact Enterprise Universal Search Bar */}
      <div className="relative">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search name, phone, seat..."
          autoFocus
          endAdornment={
            canPunchAttendance ? (
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="px-2.5 py-1 rounded-lg bg-[#E6F7F5] hover:bg-[#99E2D8]/40 text-[#00877A] text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#99E2D8]"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Scan QR</span>
              </button>
            ) : undefined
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
            {canPunchAttendance && (
              <div className="shrink-0 flex items-center gap-3">
                {isInside ? (
                  <button
                    type="button"
                    onClick={() => handleCheckOut(matchedStudent.id)}
                    className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-white" />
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
            )}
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
        /* Currently Inside Active Roster: plain header + controls above edge-to-edge bleed list */
        <div className="space-y-3">
          {/* Plain Header & Filter Strip (no outer box) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 text-[#00A896]" />
                <h2 className="text-base font-bold text-[#0D2137]">
                  Currently Inside Library
                </h2>
                <span className="text-xs font-mono tabular-nums font-bold px-2 py-0.5 rounded-full bg-[#E6F7F5] text-[#00877A]">
                  {filteredSessions.length}
                </span>
              </div>
              <p className="text-xs text-[#5E7279] tabular-nums">
                <strong className="text-[#0D2137] font-semibold">{resolvedSessions.length}</strong> inside
                {"  "}
                <strong className={overstayingSessions.length > 0 ? "text-[#B91C1C] font-semibold" : "text-[#0D2137] font-semibold"}>
                  {overstayingSessions.length}
                </strong>{" "}
                past shift
              </p>
            </div>

            {/* Unified 1-tap FilterChips + Overstaying toggle across Desktop & Mobile */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={onlyOverstaying}
                onClick={() => setOnlyOverstaying((prev) => !prev)}
                className={`relative min-h-[36px] px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap after:content-[""] after:absolute after:-inset-y-1 after:inset-x-0 ${
                  onlyOverstaying
                    ? "bg-[#B91C1C] text-white"
                    : overstayingSessions.length > 0
                    ? "bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]"
                    : "bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0] hover:text-[#0D2137]"
                }`}
              >
                Overstaying ({overstayingSessions.length})
              </button>

              <FilterChips<number | "ALL">
                ariaLabel="Filter active floor"
                value={filterFloor}
                onChange={setFilterFloor}
                options={[
                  { value: "ALL", label: "All Floors", count: resolvedSessions.length },
                  { value: 1, label: "Floor 1" },
                  { value: 2, label: "Floor 2" },
                ]}
              />
            </div>

            <div className="flex items-center justify-end px-0.5 pt-1">
              <SortControl
                value={sortKey}
                defaultValue={defaultKey}
                onChange={setSortKey}
                onReset={resetSort}
                options={[
                  { key: "default", label: "Longest inside", description: "Overstays and longest sessions on top" },
                  { key: "name_asc", label: "Name (A to Z)" },
                  { key: "seat_number", label: "Seat number" },
                  { key: "check_in_time", label: "Check-in time" },
                ]}
              />
            </div>
          </div>

          <Section variant="bleed">

          {/* Mobile & Tablet 2-Line RecordRows */}
          <div className="lg:hidden">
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
              <>
                {filteredSessions.slice(0, visibleLimit).map((session, idx) => {
                  const mobileStatus = getMobileAttendanceStatus(
                    session.overstayStatus,
                    session.overstayMinutes ?? 0
                  );
                  const elapsedMins = session.elapsedMinutes ?? 0;
                  const elapsedDisplay =
                    elapsedMins > 0
                      ? formatCompactDuration(elapsedMins)
                      : session.checkInTime;
                  const keyTone =
                    session.overstayStatus === "CRITICAL_OVERSTAY"
                      ? "bad"
                      : session.overstayStatus === "OVERSTAY" ||
                        session.overstayStatus === "GRACE_PERIOD"
                      ? "warn"
                      : "default";

                  return (
                    <RecordRow
                      key={`${session.studentId}-${session.seatCode}`}
                      showDivider={idx > 0}
                      avatarText=""
                      title={session.studentName}
                      status={mobileStatus}
                      context={[session.seatCode, `In ${session.checkInTime}`]}
                      keyMetric={elapsedDisplay}
                      keyTone={keyTone}
                      onPress={() => setSelectedSession(session)}
                      primaryAction={
                        canPunchAttendance
                          ? {
                              label: "Check out",
                              tone: session.isOverstaying ? "primary" : "soft",
                              onClick: () => handleCheckOut(session.studentId),
                              ariaLabel: `Check out ${session.studentName}`,
                            }
                          : null
                      }
                    />
                  );
                })}
                {filteredSessions.length > visibleLimit && (
                  <div className="p-3 text-center border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((n) => n + 25)}
                      className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-[#00877A] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      Load more ({filteredSessions.length - visibleLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Table Content (Desktop/Tablet) */}
          <div className="hidden lg:block overflow-x-auto">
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
                  filteredSessions.slice(0, visibleLimit).map((session) => {
                    const student = students.find((s) => s.id === session.studentId);
                    const badgeProps = getOverstayBadgeProps(
                      session.overstayStatus,
                      session.overstayMinutes ?? 0
                    );
                    const isOverstaying = Boolean(session.isOverstaying);

                    return (
                      <tr
                        key={`${session.studentId}-${session.seatCode}`}
                        onClick={() => setSelectedSession(session)}
                        className="hover:bg-[#F8FAFC] transition-colors group cursor-pointer"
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
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                              Elapsed: {formatCompactDuration(session.elapsedMinutes)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          <div>{session.shiftName}</div>
                          {session.shiftEndTime && (
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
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
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleNotifyOverstay(session);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Notify Overstay</span>
                              </button>
                            )}
                            {canPunchAttendance && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCheckOut(session.studentId);
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-300 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Check Out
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
          </Section>
        </div>
      )}

      {/* Dynamic Rotating QR Terminal Modal */}
      <QrTerminalModal isOpen={showQrModal} onClose={() => setShowQrModal(false)} />

      {/* Mobile Session Detail Sheet */}
      <MobileDetailSheet
        isOpen={Boolean(selectedSession)}
        onClose={() => setSelectedSession(null)}
        title={selectedSession?.studentName || "Session Details"}
        subtitle={
          selectedSession
            ? `Checked in ${formatShortDate(selectedSession.date)} at ${selectedSession.checkInTime}`
            : undefined
        }
        fields={
          selectedSession
            ? [
                { label: "Seat", value: selectedSession.seatCode, mono: true },
                { label: "Shift", value: selectedSession.shiftName },
                {
                  label: "Time inside",
                  value: formatCompactDuration(selectedSession.elapsedMinutes ?? 0),
                },
                {
                  label: "Status",
                  value: getMobileAttendanceStatus(
                    selectedSession.overstayStatus,
                    selectedSession.overstayMinutes ?? 0
                  ).label,
                },
              ]
            : []
        }
        primaryAction={
          selectedSession && canPunchAttendance
            ? {
                label: "Check out",
                onClick: () => {
                  const id = selectedSession.studentId;
                  setSelectedSession(null);
                  handleCheckOut(id);
                },
              }
            : null
        }
        secondaryActions={
          selectedSession
            ? [
                {
                  id: "view-student-profile",
                  label: "Open student profile",
                  icon: UserCheck,
                  onClick: () => {
                    const id = selectedSession.studentId;
                    setSelectedSession(null);
                    router.push(`/students/${encodeURIComponent(id)}`);
                  },
                },
                ...(selectedSession.isOverstaying
                  ? [
                      {
                        id: "notify-overstay",
                        label: "Notify about overstay on WhatsApp",
                        icon: MessageCircle,
                        onClick: () => {
                          const sess = selectedSession;
                          setSelectedSession(null);
                          handleNotifyOverstay(sess);
                        },
                      },
                    ]
                  : []),
              ]
            : []
        }
      />
    </div>
  );
}
