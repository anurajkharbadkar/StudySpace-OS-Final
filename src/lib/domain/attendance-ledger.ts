import type {
  AttendanceRecord,
  OverstayStatus,
  Seat,
  Student,
} from "@/types";
import type { BadgeVariant } from "@/components/ui/Badge";
import type { RecordRowTone } from "@/components/ui/RecordRow";
import {
  diffCalendarDays,
  extractIsoDatePart,
  formatCompactDuration,
} from "./formatters";

export type AttendanceLedgerEventFilter =
  | "ALL"
  | "CHECK_IN"
  | "CHECK_OUT"
  | "QR_SCAN"
  | "OVERSTAY";

export type AttendanceLedgerPeriod = "ALL" | "TODAY" | "7D" | "30D";

export interface AttendanceLedgerSummary {
  totalLogs: number;
  todayCheckIns: number;
  todayCheckOuts: number;
  todayTotal: number;
  qrScans: number;
  overstaysLogged: number;
}

export interface AttendanceEventPresentation {
  label: string;
  rowStatusLabel: string;
  rowTone: RecordRowTone;
  badgeVariant: BadgeVariant;
  sourceLabel: string;
}

const OVERSTAY_PRESENTATION: Partial<
  Record<
    OverstayStatus,
    { label: string; rowTone: RecordRowTone; badgeVariant: BadgeVariant }
  >
> = {
  CRITICAL_OVERSTAY: {
    label: "Critical overstay",
    rowTone: "bad",
    badgeVariant: "critical_overstay",
  },
  OVERSTAY: {
    label: "Overstay",
    rowTone: "warn",
    badgeVariant: "overstay",
  },
  GRACE_PERIOD: {
    label: "Grace",
    rowTone: "warn",
    badgeVariant: "grace_period",
  },
};

/**
 * Returns true if the attendance event carried an active overstay flag.
 */
export function isAttendanceOverstay(record: AttendanceRecord): boolean {
  return (
    record.overstayStatus === "OVERSTAY" ||
    record.overstayStatus === "CRITICAL_OVERSTAY"
  );
}

/**
 * Resolves branch ownership for historical records that predate explicit branchId persistence.
 */
export function inferAttendanceBranchId(
  record: AttendanceRecord,
  studentsById: Map<string, Student>,
  seatsByCode: Map<string, Seat>
): string | undefined {
  if (record.branchId) return record.branchId;
  const studentBranch = studentsById.get(record.studentId)?.branchId;
  if (studentBranch) return studentBranch;
  return seatsByCode.get(record.seatCode)?.branchId;
}

/**
 * Maps an attendance ledger record to consistent status labels, tones, and source names.
 */
export function getAttendanceEventPresentation(
  record: AttendanceRecord
): AttendanceEventPresentation {
  const isCheckIn = record.type === "CHECK_IN";
  const overstayOverride = record.overstayStatus
    ? OVERSTAY_PRESENTATION[record.overstayStatus]
    : undefined;

  const baseLabel = isCheckIn ? "Check-in" : "Check-out";
  const sourceLabel = record.source === "QR_SCAN" ? "QR Scan" : "Desk";

  if (overstayOverride && isAttendanceOverstay(record)) {
    const extraMins =
      typeof record.overstayMinutes === "number" && record.overstayMinutes > 0
        ? ` (+${formatCompactDuration(record.overstayMinutes)})`
        : "";
    return {
      label: `${baseLabel}${extraMins}`,
      rowStatusLabel: overstayOverride.label,
      rowTone: overstayOverride.rowTone,
      badgeVariant: overstayOverride.badgeVariant,
      sourceLabel,
    };
  }

  return {
    label: baseLabel,
    rowStatusLabel: baseLabel,
    rowTone: isCheckIn ? "ok" : "neutral",
    badgeVariant: isCheckIn ? "active" : "neutral",
    sourceLabel,
  };
}

/**
 * Formats session duration for check-out ledger entries cleanly.
 */
export function formatLedgerDuration(record: AttendanceRecord): string | null {
  if (
    record.type === "CHECK_OUT" &&
    typeof record.durationMinutes === "number" &&
    Number.isFinite(record.durationMinutes) &&
    record.durationMinutes >= 0
  ) {
    return formatCompactDuration(record.durationMinutes);
  }
  return null;
}

/**
 * Checks whether a YYYY-MM-DD record date falls inside the requested lookback period.
 */
export function matchesAttendancePeriod(
  recordDate: string | undefined,
  period: AttendanceLedgerPeriod,
  referenceDateIso: string
): boolean {
  if (period === "ALL") return true;
  const iso = extractIsoDatePart(recordDate);
  if (!iso || !referenceDateIso) return false;
  const delta = diffCalendarDays(iso, referenceDateIso);
  if (period === "TODAY") return delta === 0;
  if (period === "7D") return delta <= 0 && delta >= -6;
  if (period === "30D") return delta <= 0 && delta >= -29;
  return true;
}

/**
 * Filters immutable attendance records by branch scope, period window, event type chip, and query.
 */
export function filterAttendanceLedger(params: {
  records: AttendanceRecord[];
  studentsById: Map<string, Student>;
  seatsByCode: Map<string, Seat>;
  branchId?: string;
  period: AttendanceLedgerPeriod;
  eventFilter: AttendanceLedgerEventFilter;
  searchQuery: string;
  referenceDateIso: string;
}): AttendanceRecord[] {
  const {
    records,
    studentsById,
    seatsByCode,
    branchId,
    period,
    eventFilter,
    searchQuery,
    referenceDateIso,
  } = params;

  const branchScoped =
    branchId && branchId !== "ALL"
      ? records.filter((r) => {
          const resolvedBranch = inferAttendanceBranchId(r, studentsById, seatsByCode);
          return !resolvedBranch || resolvedBranch === branchId;
        })
      : records;

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return branchScoped.filter((record) => {
    if (!matchesAttendancePeriod(record.date, period, referenceDateIso)) {
      return false;
    }

    if (eventFilter === "CHECK_IN" && record.type !== "CHECK_IN") return false;
    if (eventFilter === "CHECK_OUT" && record.type !== "CHECK_OUT") return false;
    if (eventFilter === "QR_SCAN" && record.source !== "QR_SCAN") return false;
    if (eventFilter === "OVERSTAY" && !isAttendanceOverstay(record)) return false;

    if (!normalizedQuery) return true;

    return (
      record.studentName.toLowerCase().includes(normalizedQuery) ||
      record.studentPhone.toLowerCase().includes(normalizedQuery) ||
      record.seatCode.toLowerCase().includes(normalizedQuery) ||
      record.shiftName.toLowerCase().includes(normalizedQuery) ||
      record.id.toLowerCase().includes(normalizedQuery)
    );
  });
}

/**
 * Computes summary counts across branch-scoped attendance ledger records.
 */
export function summarizeAttendanceLedger(
  records: AttendanceRecord[],
  todayDateIso: string
): AttendanceLedgerSummary {
  let todayCheckIns = 0;
  let todayCheckOuts = 0;
  let qrScans = 0;
  let overstaysLogged = 0;

  for (const r of records) {
    const recordDate = extractIsoDatePart(r.date);
    const isToday = Boolean(todayDateIso) && recordDate === todayDateIso;
    if (isToday) {
      if (r.type === "CHECK_IN") todayCheckIns += 1;
      else if (r.type === "CHECK_OUT") todayCheckOuts += 1;
    }
    if (r.source === "QR_SCAN") qrScans += 1;
    if (isAttendanceOverstay(r)) overstaysLogged += 1;
  }

  return {
    totalLogs: records.length,
    todayCheckIns,
    todayCheckOuts,
    todayTotal: todayCheckIns + todayCheckOuts,
    qrScans,
    overstaysLogged,
  };
}
