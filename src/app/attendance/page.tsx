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
import { EntityCell, SeatPill } from "@/components/ui/DataTable";
import { PageHeader, type PageHeaderOverflowItem } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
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
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { ActiveSession, OverstayStatus, Student } from "@/types";
import { formatCompactDuration, formatShortDate } from "@/lib/domain/formatters";
import { formatPaise, formatWholeRupees, rupeesToPaise } from "@/lib/money";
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
    occupiedSeatsCount,
    totalSeatsCount,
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

  const [attendanceFilter, setAttendanceFilter] = useState<string>("ALL");

  const getSessionFloor = (s: ActiveSession) => {
    const seatRecord = seats.find((seat) => seat.seatCode === s.seatCode);
    const seatNum = parseInt(s.seatCode.replace(/\D/g, ""), 10);
    return seatRecord?.floor ?? (seatNum <= 40 ? 1 : 2);
  };

  const floorNumbers = Array.from(
    new Set(seats.length > 0 ? seats.map((s) => s.floor) : [1, 2])
  ).sort((a, b) => a - b);

  const filteredSessions = sortedSessions.filter((s) => {
    if (attendanceFilter === "OVERSTAY") return Boolean(s.isOverstaying);
    if (attendanceFilter.startsWith("FLOOR_")) {
      const targetFloor = Number(attendanceFilter.slice("FLOOR_".length));
      return getSessionFloor(s) === targetFloor;
    }
    return true;
  });

  const freeSeatsCount = Math.max(0, totalSeatsCount - occupiedSeatsCount);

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

  const desktopOverflowItems: PageHeaderOverflowItem[] = canExportCsv
    ? [
        {
          id: "export-attendance-csv",
          label: "Export Attendance CSV",
          icon: Download,
          onClick: () => exportCsv("attendance"),
        },
      ]
    : [];

  return (
    <div className="space-y-2.5 lg:space-y-4">
      {/* Terminal Title (Desktop lg+; Mobile uses TopNavbar ⋯) */}
      <PageHeader
        title="Attendance Terminal"
        hideOnMobile
        overflowItems={desktopOverflowItems}
        actions={
          canPunchAttendance ? (
            <Button onClick={() => setShowQrModal(true)}>
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan QR</span>
            </Button>
          ) : null
        }
      />

      {/* Error Banner (Non-destructive with Retry) */}
      {(hydrationError || attendanceError) && (
        <div
          role="alert"
          className="py-2 flex items-center justify-between gap-3 text-xs text-[#B91C1C]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{hydrationError || attendanceError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void retryHydration();
              void refreshAttendance();
            }}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Layer 1: Summary Strip */}
      <SummaryStrip
        mainLabel="Inside now"
        mainValue={resolvedSessions.length}
        secondary={[
          { label: "free seats", value: freeSeatsCount },
        ]}
        desktopItems={[
          { label: "Inside Now", value: resolvedSessions.length },
          { label: "Free Seats", value: freeSeatsCount },
          { label: "Total Capacity", value: totalSeatsCount },
        ]}
        breakdownTitle="Occupancy by Room & Shift"
        breakdownRows={[
          { label: "Inside Now", value: resolvedSessions.length },
          {
            label: "Overstaying",
            value: overstayingSessions.length,
            tone: overstayingSessions.length > 0 ? "bad" : "default",
          },
          { label: "Free Seats", value: freeSeatsCount, tone: "ok" },
          { label: "Total Seats", value: totalSeatsCount },
          ...floorNumbers.map((f) => ({
            label: `Floor ${f} Inside`,
            value: resolvedSessions.filter((s) => getSessionFloor(s) === f).length,
          })),
          ...shifts.slice(0, 4).map((sh) => ({
            label: `${sh.name} Inside`,
            value: resolvedSessions.filter(
              (s) => s.shiftId === sh.id || s.shiftName === sh.name
            ).length,
          })),
        ]}
      />

      {/* Layer 3: Controls Row (Search with Scan QR inside + Overstaying first chip + Floors + ResultLine) */}
      <ControlsRow
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, phone, seat..."
        searchAutoFocus
        searchEndAdornmentMobileOnly
        searchEndAdornment={
          canPunchAttendance ? (
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="px-2.5 py-1 rounded-md bg-[#E6F7F5] hover:bg-[#99E2D8]/40 text-[#00877A] text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#99E2D8]"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan QR</span>
            </button>
          ) : undefined
        }
        filterAriaLabel="Filter attendance sessions"
        filterValue={attendanceFilter}
        onFilterChange={(next) =>
          setAttendanceFilter((prev) => (prev === next ? "ALL" : next))
        }
        chips={[
          {
            value: "OVERSTAY",
            label: "Overstaying",
            count: overstayingSessions.length,
            dotTone: overstayingSessions.length > 0 ? "red" : undefined,
          },
          ...floorNumbers.map((f) => {
            const floorCount = resolvedSessions.filter(
              (s) => getSessionFloor(s) === f
            ).length;
            return {
              value: `FLOOR_${f}`,
              label: `Floor ${f}`,
              count: floorNumbers.length > 1 ? floorCount : undefined,
            };
          }),
        ]}
        resultCount={filteredSessions.length}
        resultNoun="active"
        sortValue={sortKey}
        defaultSortValue={defaultKey}
        onSortChange={setSortKey}
        onSortReset={resetSort}
        sortOptions={[
          { key: "default", label: "Longest inside", description: "Overstays and longest sessions on top" },
          { key: "name_asc", label: "Name (A to Z)" },
          { key: "seat_number", label: "Seat number" },
          { key: "check_in_time", label: "Check-in time" },
        ]}
      />

      {/* Instant Student Match Preview Card */}
      {searchQuery.length > 0 && !matchedStudent && (
        <p className="text-xs text-[#64748B] px-1">
          Type at least 2 characters to check in or out.
        </p>
      )}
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
                  <span className="flex items-center gap-1 tabular-nums text-slate-700">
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
                  <span className="text-amber-700 tabular-nums font-semibold">
                    Valid till: {matchedStudent.activeMembership?.endDate}
                  </span>
                </div>

                {matchedStudent.activeMembership?.balanceDue ? (
                  <p className="text-xs tabular-nums font-bold text-[#B91C1C] mt-1">
                    Outstanding balance:{" "}
                    {formatWholeRupees(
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
        <Section variant="list">

          {/* Mobile & Tablet 2-Line RecordRows */}
          <div className="lg:hidden">
            {filteredSessions.length === 0 ? (
              <div className="py-10 px-4 text-center text-[#64748B] space-y-3">
                <p className="text-sm font-medium">
                  No students currently checked in under this filter.
                </p>
                {attendanceFilter !== "ALL" ? (
                  <button
                    type="button"
                    onClick={() => setAttendanceFilter("ALL")}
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
          <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] dark:bg-slate-950/60 text-[11px] font-semibold text-[#64748B] uppercase tracking-[0.06em] border-b border-[#E2E8F0] dark:border-slate-800">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Seat</th>
                  <th className="py-3 px-4">Check-In Time</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4">Overstay Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-6 text-center text-[#64748B]">
                      <div className="space-y-3">
                        <p className="text-sm font-medium">
                          No students currently checked in under this filter.
                        </p>
                        {attendanceFilter !== "ALL" ? (
                          <button
                            type="button"
                            onClick={() => setAttendanceFilter("ALL")}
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
                        className="h-[60px] hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40 transition-colors group cursor-pointer"
                      >
                        <td className="py-2.5 px-4">
                          <EntityCell
                            title={session.studentName}
                            subtitle={student?.phone || session.studentId}
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <SeatPill seatCode={session.seatCode} />
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{session.checkInTime}</span>
                          </div>
                          {typeof session.elapsedMinutes === "number" && (
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              Elapsed {formatCompactDuration(session.elapsedMinutes)}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                          <div className="font-semibold text-[#0D2137] dark:text-slate-100">{session.shiftName}</div>
                          {session.shiftEndTime && (
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              Ends {session.shiftEndTime}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={badgeProps.variant} dot>
                            <span className="tabular-nums">{badgeProps.label}</span>
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {isOverstaying ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleNotifyOverstay(session);
                              }}
                              className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                            >
                              Notify Overstay
                            </button>
                          ) : canPunchAttendance ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCheckOut(session.studentId);
                              }}
                              className="text-xs font-medium text-[#008F80] hover:underline cursor-pointer"
                            >
                              Check out
                            </button>
                          ) : null}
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
