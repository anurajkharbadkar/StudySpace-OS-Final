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
import { EntityCell, SeatPill, TableActionPill } from "@/components/ui/DataTable";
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
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { AttendanceLedgerTab } from "@/components/attendance/AttendanceLedgerTab";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import { ActiveSession, OverstayStatus, Student } from "@/types";
import {
  formatCompactDuration,
  formatShortDate,
  getTodayIstDateString,
  matchesSearchQuery,
} from "@/lib/domain/formatters";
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
    shiftsEnabled,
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
    currentBranchId,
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

  const [activeTab, setActiveTab] = useState<"inside" | "ledger">("inside");
  const [searchQuery, setSearchQuery] = useState("");
  const [showQrModal, setShowQrModal] = useState(false);
  const [todayReadable, setTodayReadable] = useState("");
  const [todayIso, setTodayIso] = useState("");
  const [selectedSession, setSelectedSession] = useState<ActiveSession | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(25);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const now = new Date();
      setTodayIso(getTodayIstDateString(now));
      setTodayReadable(
        now.toLocaleDateString("en-IN", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      );
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("tab") === "ledger") {
          setActiveTab("ledger");
        }
        const f = (params.get("filter") || "").toUpperCase();
        const g = (params.get("guide") || "").toUpperCase();
        if (f === "OVERSTAY" || g === "OVERSTAY") {
          setAttendanceFilter("OVERSTAY");
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeShift = shifts.find((s) => s.id === selectedShiftId) || shifts[0];
  const libraryName =
    tenantMeta?.name ||
    (currentTenantId === "tenant-zenith" ? "Zenith Reading Hall" : "Study Library");

  const isAllBranches = !currentBranchId || currentBranchId === "ALL";
  const branchSeats = isAllBranches
    ? seats
    : seats.filter((s) => !s.branchId || s.branchId === currentBranchId);
  const branchStudents = isAllBranches
    ? students
    : students.filter((s) => !s.branchId || s.branchId === currentBranchId);

  const branchSeatCodes = new Set(branchSeats.map((s) => s.seatCode));
  const branchStudentIds = new Set(branchStudents.map((s) => s.id));

  // Derive active session list from server-enriched activeSessions (with attendance fallback if /api/attendance failed)
  const rawSessions: ActiveSession[] =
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

  const resolvedSessions: ActiveSession[] = isAllBranches
    ? rawSessions
    : rawSessions.filter((s) => {
        const stu = students.find((st) => st.id === s.studentId);
        if (stu?.branchId) return stu.branchId === currentBranchId;
        const seatMatch = seats.find(
          (seat) => seat.seatCode === s.seatCode && (!seat.branchId || seat.branchId === currentBranchId)
        );
        if (seatMatch?.branchId) return seatMatch.branchId === currentBranchId;
        return branchStudentIds.has(s.studentId) || branchSeatCodes.has(s.seatCode);
      });

  // Find matching student
  const queryClean = searchQuery.trim().toLowerCase();
  const matchedStudent: Student | undefined =
    queryClean.length >= 2
      ? branchStudents.find((s) =>
          matchesSearchQuery(
            searchQuery,
            [s.fullName, s.activeMembership?.seatCode, s.studentCode],
            [s.phone]
          )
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

  useEffect(() => {
    setVisibleLimit(25);
  }, [searchQuery, attendanceFilter, currentBranchId]);

  const getSessionFloor = (s: ActiveSession): number | null => {
    const seatRecord =
      branchSeats.find((seat) => seat.seatCode === s.seatCode) ||
      seats.find((seat) => seat.seatCode === s.seatCode);
    if (seatRecord?.floor != null) return seatRecord.floor;
    const prefixMatch = s.seatCode.match(/^F(\d+)/i);
    if (prefixMatch) return Number(prefixMatch[1]);
    if (/flex/i.test(s.seatCode)) return null;
    const seatNum = parseInt(s.seatCode.replace(/\D/g, ""), 10);
    if (!Number.isFinite(seatNum)) return null;
    return seatNum <= 40 ? 1 : 2;
  };

  const floorNumbers = Array.from(
    new Set(branchSeats.length > 0 ? branchSeats.map((s) => s.floor) : [1, 2])
  ).sort((a, b) => a - b);

  const filteredSessions = sortedSessions.filter((s) => {
    const student =
      branchStudents.find((st) => st.id === s.studentId) ||
      students.find((st) => st.id === s.studentId);
    if (
      !matchesSearchQuery(
        searchQuery,
        [s.studentName, s.seatCode, student?.studentCode, s.shiftName],
        [student?.phone]
      )
    ) {
      return false;
    }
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
    <div className="space-y-4 lg:space-y-5">
      {/* Terminal Title (Desktop lg+; Mobile uses TopNavbar ⋯) */}
      <div data-guide="attendance-checkin">
        <PageHeader
          title="Gate Check-In"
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
      </div>

      {/* Error Banner (Non-destructive with Retry) */}
      {(hydrationError || attendanceError) && (
        <div
          role="alert"
          className="py-2 flex items-center justify-between gap-3 text-secondary text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>{hydrationError || attendanceError}</span>
          </div>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => {
              void retryHydration();
              void refreshAttendance();
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            Retry
          </Button>
        </div>
      )}

      {/* Primary View Switcher: Inside Now (live floor) vs Attendance Ledger (immutable history) */}
      <SegmentedControl<"inside" | "ledger">
        variant="underline"
        ariaLabel="Attendance terminal views"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          {
            value: "inside",
            label: "Inside Now",
            count: resolvedSessions.length,
          },
          {
            value: "ledger",
            label: "Attendance Ledger",
            count: attendance.length,
          },
        ]}
      />

      {activeTab === "ledger" ? (
        <AttendanceLedgerTab
          attendance={attendance}
          students={students}
          seats={seats}
          currentBranchId={currentBranchId}
          userId={sessionUser?.id || currentTenantId}
          todayIso={todayIso}
          isHydrating={isHydrating}
          canExportCsv={canExportCsv}
          onExportCsv={() => exportCsv("attendance")}
          onSwitchToInside={() => setActiveTab("inside")}
        />
      ) : (
        <>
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
        breakdownTitle="Live Room Occupancy"
        breakdownContent={
          resolvedSessions.length === 0
            ? undefined
            : (close) => (
                <div className="space-y-4">
                  {/* Floor Occupancy Tiles (Tap to Filter) */}
                  <section aria-label="Floor Occupancy" className="space-y-2">
                    <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                      Floor Load (Tap to filter)
                    </h4>
                    <div
                      className={`grid ${
                        floorNumbers.length === 1 ? "grid-cols-1" : "grid-cols-2"
                      } gap-2.5`}
                    >
                      {floorNumbers.map((f) => {
                        const floorInside = resolvedSessions.filter(
                          (s) => getSessionFloor(s) === f
                        ).length;
                        const floorCapacity = branchSeats.filter(
                          (seat) => seat.floor === f && seat.isActive !== false
                        ).length;
                        const pct =
                          floorCapacity > 0
                            ? Math.round((floorInside / floorCapacity) * 100)
                            : 0;
                        return (
                          <Button
                            key={f}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setAttendanceFilter(`FLOOR_${f}`);
                              close();
                            }}
                            className="!h-auto !p-3 !rounded-card !border !border-line !bg-surface hover:!bg-sunken/60 !flex !flex-col !items-stretch !text-left"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                                Floor {f}
                              </span>
                              {floorCapacity > 0 && (
                                <span className="text-caption font-semibold text-accent tabular-nums">
                                  {pct}%
                                </span>
                              )}
                            </div>
                            <span className="mt-1 text-price font-bold text-fg tabular-nums">
                              {floorInside}
                              {floorCapacity > 0 && (
                                <span className="text-caption font-normal text-fg-3">
                                  {" "}
                                  / {floorCapacity}
                                </span>
                              )}
                            </span>
                            {floorCapacity > 0 && (
                              <div className="mt-2 h-1.5 rounded-full bg-sunken overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-accent"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                            )}
                          </Button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Shift Mix Pills */}
                  {shiftsEnabled && shifts.length > 0 && (
                    <section aria-label="Active Shift Mix" className="space-y-2">
                      <h4 className="text-overline uppercase tracking-[0.06em] font-semibold text-fg-3">
                        Active Shift Mix
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {shifts.slice(0, 6).map((sh) => {
                          const count = resolvedSessions.filter(
                            (s) => s.shiftId === sh.id || s.shiftName === sh.name
                          ).length;
                          return (
                            <span
                              key={sh.id}
                              className="inline-flex items-center gap-2 rounded-tag border border-line bg-surface px-3 py-1.5 text-caption"
                            >
                              <span className="font-medium text-ink-2">{sh.name}</span>
                              <span className="font-bold text-fg tabular-nums">
                                {count}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Overstay Alert */}
                  {overstayingSessions.length > 0 ? (
                    <div className="rounded-card border border-bad/25 bg-bad-bg p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-row font-semibold text-bad">
                          {overstayingSessions.length}{" "}
                          {overstayingSessions.length === 1 ? "student" : "students"} overstaying
                        </p>
                        <p className="text-caption text-fg-2 tabular-nums">
                          {criticalSessions.length > 0
                            ? `${criticalSessions.length} critical (>30m past shift)`
                            : `${resolvedSessions.length - overstayingSessions.length} currently on-time`}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setAttendanceFilter("OVERSTAY");
                          close();
                        }}
                      >
                        Filter
                      </Button>
                    </div>
                  ) : (
                    <div className="rounded-card border border-line bg-ok-bg px-3.5 py-2.5 flex items-center justify-between gap-2 text-caption text-ok font-medium">
                      <span>All {resolvedSessions.length} active check-ins are within shift hours.</span>
                    </div>
                  )}
                </div>
              )
        }
      />

      {/* Layer 3: Controls Row (Search with Scan QR inside + Overstaying first chip + Floors + ResultLine) */}
      <ControlsRow
        dataGuide="attendance-controls"
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search name, phone, seat..."
        searchAutoFocus
        searchEndAdornmentMobileOnly
        searchEndAdornment={
          canPunchAttendance ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowQrModal(true)}
              className="!min-h-11 lg:!min-h-9 !px-3 whitespace-nowrap shrink-0"
            >
              <QrCode className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
              <span>Scan QR</span>
            </Button>
          ) : undefined
        }
        filterAriaLabel="Filter attendance sessions"
        filterValue={attendanceFilter}
        onFilterChange={(next) =>
          setAttendanceFilter((prev) => (next === "ALL" ? "ALL" : prev === next ? "ALL" : next))
        }
        chips={[
          { value: "ALL", label: "All", count: resolvedSessions.length },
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
        <p className="text-caption text-fg-3 px-1">
          Type at least 2 characters to check in or out.
        </p>
      )}
      {matchedStudent && (
        <Section variant="card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            {/* Student info */}
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-sunken text-fg-2 font-semibold text-lg flex items-center justify-center shrink-0">
                {matchedStudent.fullName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-lg font-semibold text-fg">{matchedStudent.fullName}</h3>
                  <Badge variant={matchedStudent.status === "ACTIVE" ? "active" : "expiring"}>
                    {matchedStudent.status}
                  </Badge>
                  <Badge variant={isInside ? "occupied" : "neutral"}>
                    {isInside ? "Currently Inside" : "Not Checked In"}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-caption text-fg-3 mt-1.5">
                  <span className="flex items-center gap-1 tabular-nums text-fg-2">
                    <Phone className="w-3.5 h-3.5 text-fg-3" strokeWidth={1.75} />
                    {matchedStudent.phone}
                  </span>
                  <span className="font-mono font-medium text-fg bg-sunken px-2 py-0.5 rounded-tag border border-line">
                    Seat {matchedStudent.activeMembership?.seatCode || "FLEX"}
                  </span>
                  {shiftsEnabled && matchedStudent.activeMembership?.shiftName && (
                    <span>{matchedStudent.activeMembership.shiftName}</span>
                  )}
                  <span className="text-warn tabular-nums font-medium">
                    Valid till {matchedStudent.activeMembership?.endDate}
                  </span>
                </div>

                {matchedStudent.activeMembership?.balanceDue ? (
                  <p className="text-caption tabular-nums font-semibold text-bad mt-1">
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
                  <Button
                    type="button"
                    variant="danger"
                    size="lg"
                    onClick={() => handleCheckOut(matchedStudent.id)}
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.75} />
                    <span>Check out</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    onClick={() => handleCheckIn(matchedStudent.id)}
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                    <span>Check in</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Loading Skeleton when Hydrating */}
      {isHydrating ? (
        <div
          data-testid="loading-skeleton"
          aria-busy="true"
          className="py-2 space-y-3 animate-pulse"
        >
          <div className="h-5 w-48 bg-sunken rounded-tag" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
          <div className="h-14 w-full bg-sunken rounded-control" />
        </div>
      ) : (
        <Section variant="list">

          {/* Mobile & Tablet Text-Led 2-Line Rows (no avatars on Attendance) */}
          <div className="lg:hidden">
            {filteredSessions.length === 0 ? (
              <div className="py-12 px-4 text-center text-fg-3 space-y-3">
                <p className="text-sm font-medium text-fg">
                  No students currently checked in under this filter.
                </p>
                {attendanceFilter !== "ALL" || searchQuery.trim().length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="md"
                    onClick={() => {
                      setAttendanceFilter("ALL");
                      setSearchQuery("");
                    }}
                  >
                    Clear filters
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => setShowQrModal(true)}
                  >
                    <QrCode className="w-4 h-4" strokeWidth={1.75} />
                    <span>Open Gate Pass QR Terminal</span>
                  </Button>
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
                      title={session.studentName}
                      status={mobileStatus}
                      context={[session.seatCode, `In ${session.checkInTime}`]}
                      keyMetric={elapsedDisplay}
                      keyTone={keyTone}
                      actionDotTone={
                        session.isOverstaying
                          ? session.overstayStatus === "CRITICAL_OVERSTAY"
                            ? "red"
                            : "amber"
                          : undefined
                      }
                      onPress={() => setSelectedSession(session)}
                      primaryAction={
                        canPunchAttendance
                          ? {
                              label: "Check out",
                              tone: "link",
                              onClick: () => handleCheckOut(session.studentId),
                              ariaLabel: `Check out ${session.studentName}`,
                            }
                          : null
                      }
                    />
                  );
                })}
                {filteredSessions.length > visibleLimit && (
                  <div className="p-3 text-center border-t border-line">
                    <Button
                      type="button"
                      variant="link"
                      size="md"
                      onClick={() => setVisibleLimit((n) => n + 25)}
                    >
                      Load more ({filteredSessions.length - visibleLimit} remaining)
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Table Content (Desktop/Tablet — directly on page background) */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="h-10 bg-page sticky top-0 z-20 text-overline font-semibold text-fg-3 uppercase tracking-[0.06em] border-b border-line">
                  <th className="py-2 px-4">Student</th>
                  <th className="py-2 px-4">Seat</th>
                  <th className="py-2 px-4">Check-In Time</th>
                  {shiftsEnabled && <th className="py-2 px-4">Shift</th>}
                  <th className="py-2 px-4">Overstay Status</th>
                  <th className="py-2 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={shiftsEnabled ? 6 : 5} className="py-12 px-6 text-center text-fg-3">
                      <div className="space-y-3">
                        <p className="text-sm font-medium text-fg">
                          No students currently checked in under this filter.
                        </p>
                        {attendanceFilter !== "ALL" || searchQuery.trim().length > 0 ? (
                          <Button
                            type="button"
                            variant="link"
                            size="md"
                            onClick={() => {
                              setAttendanceFilter("ALL");
                              setSearchQuery("");
                            }}
                          >
                            Clear filters
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            onClick={() => setShowQrModal(true)}
                          >
                            <QrCode className="w-4 h-4" strokeWidth={1.75} />
                            <span>Open Gate Pass QR Terminal</span>
                          </Button>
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
                        className="h-[52px] border-b border-line hover:bg-sunken transition-colors duration-[120ms] group cursor-pointer"
                      >
                        <td className="py-2 px-4">
                          <EntityCell
                            title={session.studentName}
                            subtitle={student?.phone || session.studentId}
                          />
                        </td>
                        <td className="py-2 px-4">
                          <SeatPill seatCode={session.seatCode} />
                        </td>
                        <td className="py-2 px-4 text-secondary text-fg-2">
                          <div className="flex items-center gap-1.5 tabular-nums font-medium text-fg">
                            <Clock className="w-3.5 h-3.5 text-fg-3" strokeWidth={1.75} />
                            <span>{session.checkInTime}</span>
                          </div>
                          {typeof session.elapsedMinutes === "number" && (
                            <p className="text-caption text-fg-3 tabular-nums mt-0.5">
                              Elapsed {formatCompactDuration(session.elapsedMinutes)}
                            </p>
                          )}
                        </td>
                        {shiftsEnabled && (
                          <td className="py-2 px-4">
                            <div className="font-medium text-sm text-fg">{session.shiftName}</div>
                            {session.shiftEndTime && (
                              <div className="text-caption text-fg-3 tabular-nums">
                                Ends {session.shiftEndTime}
                              </div>
                            )}
                          </td>
                        )}
                        <td className="py-2 px-4">
                          <Badge variant={badgeProps.variant} dot>
                            <span className="tabular-nums">{badgeProps.label}</span>
                          </Badge>
                        </td>
                        <td className="py-2 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2.5 whitespace-nowrap">
                            {isOverstaying && (
                              <Button
                                type="button"
                                variant="link"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleNotifyOverstay(session);
                                }}
                                className="!text-bad hover:!text-bad whitespace-nowrap"
                              >
                                Notify Overstay
                              </Button>
                            )}
                            {canPunchAttendance && (
                              <TableActionPill
                                label="Check out"
                                showChevron
                                dotTone={
                                  isOverstaying
                                    ? session.overstayStatus === "CRITICAL_OVERSTAY"
                                      ? "red"
                                      : "amber"
                                    : undefined
                                }
                                dotPulse={isOverstaying}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCheckOut(session.studentId);
                                }}
                              />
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
      )}
        </>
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
                ...(shiftsEnabled
                  ? [{ label: "Shift", value: selectedSession.shiftName }]
                  : []),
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
