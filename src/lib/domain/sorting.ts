import type {
  AttendanceRecord,
  Expense,
  Locker,
  PaymentTransaction,
  Student,
  WaitlistEntry,
} from "@/types";
import { diffCalendarDays, extractIsoDatePart } from "./formatters";
import { parseTimeToMinutes } from "./overstay";
import { rupeesToPaise } from "../money";

/**
 * Case-insensitive, leading-whitespace-trimmed, locale-aware name comparison
 * (supports English and Devanagari scripts sensibly).
 */
export function compareNames(
  a?: string | null,
  b?: string | null
): number {
  const na = (a ?? "").trim();
  const nb = (b ?? "").trim();
  if (!na && !nb) return 0;
  if (!na) return 1;
  if (!nb) return -1;
  return na.localeCompare(nb, undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

/**
 * Parses a date or ISO timestamp into epoch ms, returning null for empty/invalid values.
 */
export function parseDateMs(value?: string | null): number | null {
  if (!value || !value.trim()) return null;
  const ms = Date.parse(value.trim());
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Compares two numeric values with empty/null always placed last regardless of direction.
 */
export function compareNullableNumber(
  a: number | null | undefined,
  b: number | null | undefined,
  dir: "asc" | "desc" = "asc"
): number {
  const aValid = typeof a === "number" && Number.isFinite(a);
  const bValid = typeof b === "number" && Number.isFinite(b);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return dir === "asc" ? a - b : b - a;
}

/**
 * Compares two date strings by real timestamp, placing empty dates last.
 */
export function compareDates(
  a?: string | null,
  b?: string | null,
  dir: "asc" | "desc" = "asc"
): number {
  return compareNullableNumber(parseDateMs(a), parseDateMs(b), dir);
}

/**
 * Compares two alphanumeric codes (e.g., S-007, L-12) naturally, empty values last.
 */
export function compareCodes(a?: string | null, b?: string | null): number {
  const ca = (a ?? "").trim();
  const cb = (b ?? "").trim();
  if (!ca && !cb) return 0;
  if (!ca) return 1;
  if (!cb) return -1;
  return ca.localeCompare(cb, undefined, { numeric: true, sensitivity: "base" });
}

export function getStudentBalancePaise(student: Student): number {
  return (
    student.activeMembership?.balanceDuePaise ??
    rupeesToPaise(student.activeMembership?.balanceDue || 0)
  );
}

export type StudentFilterBucket =
  | "PENDING"
  | "NEEDS_ACTION"
  | "ACTIVE"
  | "PAUSED"
  | "LEFT";

/**
 * Assigns each student to a mutually exclusive directory filter bucket so
 * chip counts, summary breakdown rows, and filtered table rows always match.
 */
export function getStudentFilterBucket(
  student: Student,
  todayIso?: string
): StudentFilterBucket {
  if (student.status === "PENDING") return "PENDING";
  if (
    student.status === "FROZEN" ||
    student.activeMembership?.status === "PAUSED"
  ) {
    return "PAUSED";
  }
  if (student.status === "EXITED" || student.status === "INACTIVE") {
    return "LEFT";
  }
  const balPaise = getStudentBalancePaise(student);
  const hasEndDate = Boolean(extractIsoDatePart(student.activeMembership?.endDate));
  const daysLeft = getDaysLeft(student.activeMembership?.endDate, todayIso);
  const isDateExpired = daysLeft !== null && daysLeft < 0;
  const isDateExpiring = daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;
  const hasStaleOrExplicitStatus =
    !hasEndDate &&
    (student.status === "EXPIRING" ||
      student.status === "OVERDUE" ||
      student.status === "EXPIRED");
  if (
    hasStaleOrExplicitStatus ||
    isDateExpired ||
    isDateExpiring ||
    !student.activeMembership ||
    balPaise > 0
  ) {
    return "NEEDS_ACTION";
  }
  return "ACTIVE";
}

export type StudentMajorStatusKey =
  | "EXPIRED"
  | "EXPIRING"
  | "ACTIVE"
  | "NO_PLAN"
  | "PENDING"
  | "PAUSED"
  | "LEFT";

export interface StudentMajorStatusMeta {
  key: StudentMajorStatusKey;
  label: string;
  order: number;
}

/**
 * Classifies a student into a single major status group so Urgency sorting
 * and visual list group headers stay aligned across mobile and desktop.
 */
export function getStudentMajorStatusGroup(
  student: Student,
  todayIso?: string
): StudentMajorStatusMeta {
  if (student.status === "EXITED" || student.status === "INACTIVE") {
    return { key: "LEFT", label: "Left", order: 6 };
  }
  if (
    student.status === "FROZEN" ||
    student.activeMembership?.status === "PAUSED"
  ) {
    return { key: "PAUSED", label: "Paused", order: 5 };
  }
  if (student.status === "PENDING") {
    return { key: "PENDING", label: "Pending Approval", order: 4 };
  }

  const hasEndDate = Boolean(extractIsoDatePart(student.activeMembership?.endDate));
  const daysLeft = getDaysLeft(student.activeMembership?.endDate, todayIso);

  if (
    (daysLeft !== null && daysLeft < 0) ||
    (!hasEndDate &&
      (student.status === "EXPIRED" ||
        student.activeMembership?.status === "EXPIRED" ||
        student.status === "OVERDUE"))
  ) {
    return { key: "EXPIRED", label: "Expired", order: 0 };
  }
  if (
    (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7) ||
    (!hasEndDate && student.status === "EXPIRING")
  ) {
    return { key: "EXPIRING", label: "Expiring Soon", order: 1 };
  }
  if (!student.activeMembership) {
    return { key: "NO_PLAN", label: "No Plan Yet", order: 3 };
  }
  return { key: "ACTIVE", label: "Active", order: 2 };
}

/**
 * Returns true when a non-archived, non-paused student's pass has ended
 * (by explicit EXPIRED status or past membership end date).
 */
export function isStudentPassExpired(
  student: Student,
  todayIso?: string
): boolean {
  return getStudentMajorStatusGroup(student, todayIso).key === "EXPIRED";
}

function getDaysLeft(endDate?: string | null, todayIso?: string): number | null {
  const endIso = extractIsoDatePart(endDate);
  if (!endIso || !todayIso) return null;
  return diffCalendarDays(endIso, todayIso);
}

/**
 * Urgency rank for Needs action:
 * 0 = Ended or overdue
 * 1 = Has pending dues
 * 2 = Expiring within 7 days
 * 3 = Other / Active
 */
export function getStudentUrgencyTier(
  student: Student,
  todayIso: string
): number {
  const daysLeft = getDaysLeft(student.activeMembership?.endDate, todayIso);
  const balancePaise = getStudentBalancePaise(student);
  const isArchived =
    student.status === "INACTIVE" || student.status === "EXITED";
  if (isArchived) return 4;

  const isEndedOrOverdue =
    student.status === "OVERDUE" ||
    student.status === "EXPIRED" ||
    (daysLeft !== null && daysLeft < 0);
  if (isEndedOrOverdue) return 0;
  if (balancePaise > 0) return 1;
  if (
    student.status === "EXPIRING" ||
    (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7)
  ) {
    return 2;
  }
  return 3;
}

export type StudentSortKey =
  | "default"
  | "name_asc"
  | "newest_joined"
  | "highest_dues"
  | "seat_number"
  | "plan"
  | "shift";

export function sortStudents(
  list: Student[],
  sortKey: StudentSortKey,
  todayIso: string
): Student[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "default") {
      const aGroup = getStudentMajorStatusGroup(a, todayIso);
      const bGroup = getStudentMajorStatusGroup(b, todayIso);
      cmp = aGroup.order - bGroup.order;
      if (cmp === 0 && (aGroup.order === 0 || aGroup.order === 2)) {
        cmp = compareNullableNumber(
          getStudentBalancePaise(a),
          getStudentBalancePaise(b),
          "desc"
        );
      }
      if (cmp === 0) {
        cmp = compareDates(
          a.activeMembership?.endDate,
          b.activeMembership?.endDate,
          "asc"
        );
      }
    } else if (sortKey === "name_asc") {
      cmp = compareNames(a.fullName, b.fullName);
    } else if (sortKey === "newest_joined") {
      cmp = compareDates(a.joinDate, b.joinDate, "desc");
    } else if (sortKey === "highest_dues") {
      cmp = compareNullableNumber(
        getStudentBalancePaise(a),
        getStudentBalancePaise(b),
        "desc"
      );
    } else if (sortKey === "seat_number") {
      cmp = compareCodes(
        a.activeMembership?.seatCode,
        b.activeMembership?.seatCode
      );
    } else if (sortKey === "plan") {
      cmp = compareNames(
        a.activeMembership?.planName,
        b.activeMembership?.planName
      );
    } else if (sortKey === "shift") {
      cmp = compareNames(
        a.activeMembership?.shiftName,
        b.activeMembership?.shiftName
      );
    }

    if (cmp !== 0) return cmp;
    const nameCmp = compareNames(a.fullName, b.fullName);
    return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
  });
}

export type PassGroupKey = "NEEDS_ACTION" | "ACTIVE" | "ENDED_EARLIER";
export type PassSortKey =
  | "default"
  | "highest_dues"
  | "plan"
  | "shift"
  | "name_asc";

export interface PassSortableItem {
  studentId: string;
  studentName: string;
  studentStatus: Student["status"];
  membership?: Student["activeMembership"];
}

export function getPassGroup(
  item: PassSortableItem,
  todayIso: string
): PassGroupKey {
  const m = item.membership;
  if (!m) return "ENDED_EARLIER";
  const balancePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
  const daysLeft = getDaysLeft(m.endDate, todayIso);
  const isPaused = m.status === "PAUSED" || item.studentStatus === "FROZEN";
  const isExpired =
    item.studentStatus === "EXPIRED" ||
    item.studentStatus === "OVERDUE" ||
    (daysLeft !== null && daysLeft < 0);
  const isExpiring =
    item.studentStatus === "EXPIRING" ||
    (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7);

  if (balancePaise > 0 || isPaused || isExpiring) {
    return "NEEDS_ACTION";
  }
  if (isExpired) {
    return "ENDED_EARLIER";
  }
  return "ACTIVE";
}

export function sortPassesInGroup(
  items: PassSortableItem[],
  group: PassGroupKey,
  sortKey: PassSortKey
): PassSortableItem[] {
  return [...items].sort((a, b) => {
    const ma = a.membership;
    const mb = b.membership;
    const da = ma ? ma.balanceDuePaise ?? rupeesToPaise(ma.balanceDue || 0) : 0;
    const db = mb ? mb.balanceDuePaise ?? rupeesToPaise(mb.balanceDue || 0) : 0;

    let cmp = 0;
    if (sortKey === "default") {
      if (group === "NEEDS_ACTION") {
        // Ended recently first, then most due, then ending soonest
        const aEndMs = parseDateMs(ma?.endDate);
        const bEndMs = parseDateMs(mb?.endDate);
        cmp = compareNullableNumber(aEndMs, bEndMs, "desc");
        if (cmp === 0) cmp = compareNullableNumber(da, db, "desc");
      } else if (group === "ACTIVE") {
        cmp = compareDates(ma?.endDate, mb?.endDate, "asc");
      } else {
        cmp = compareDates(ma?.endDate, mb?.endDate, "desc");
      }
    } else if (sortKey === "highest_dues") {
      cmp = compareNullableNumber(da, db, "desc");
    } else if (sortKey === "plan") {
      cmp = compareNames(ma?.planName, mb?.planName);
    } else if (sortKey === "shift") {
      cmp = compareNames(ma?.shiftName, mb?.shiftName);
    } else if (sortKey === "name_asc") {
      cmp = compareNames(a.studentName, b.studentName);
    }

    if (cmp !== 0) return cmp;
    const nameCmp = compareNames(a.studentName, b.studentName);
    return nameCmp !== 0 ? nameCmp : a.studentId.localeCompare(b.studentId);
  });
}

export type PaymentSortKey =
  | "default"
  | "highest_amount"
  | "mode"
  | "has_dues";

export function sortPayments(
  list: PaymentTransaction[],
  sortKey: PaymentSortKey,
  studentDuesMap?: Map<string, number>
): PaymentTransaction[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "highest_amount") {
      const aa = a.amountPaise ?? rupeesToPaise(a.amount || 0);
      const ab = b.amountPaise ?? rupeesToPaise(b.amount || 0);
      cmp = compareNullableNumber(aa, ab, "desc");
    } else if (sortKey === "mode") {
      cmp = compareNames(a.method, b.method);
    } else if (sortKey === "has_dues" && studentDuesMap) {
      const da = studentDuesMap.get(a.studentId) ?? 0;
      const db = studentDuesMap.get(b.studentId) ?? 0;
      cmp = compareNullableNumber(da > 0 ? 1 : 0, db > 0 ? 1 : 0, "desc");
      if (cmp === 0) cmp = compareNullableNumber(da, db, "desc");
    }
    if (cmp === 0) {
      cmp = compareDates(a.date, b.date, "desc");
    }
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

export type ExpenseSortKey = "default" | "highest_amount" | "category";

export function sortExpenses(
  list: Expense[],
  sortKey: ExpenseSortKey
): Expense[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "highest_amount") {
      const aa = a.amountPaise ?? rupeesToPaise(a.amount || 0);
      const ab = b.amountPaise ?? rupeesToPaise(b.amount || 0);
      cmp = compareNullableNumber(aa, ab, "desc");
    } else if (sortKey === "category") {
      cmp = compareNames(a.category, b.category);
    }
    if (cmp === 0) {
      cmp = compareDates(a.date, b.date, "desc");
    }
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

export type AttendanceSortKey =
  | "default"
  | "name_asc"
  | "seat_number"
  | "check_in_time";

export type AttendanceLedgerSortKey =
  | "newest"
  | "oldest"
  | "name_asc"
  | "seat_number";

/**
 * Resolves an attendance record's calendar date + 12h/24h time label into comparable
 * pseudo-epoch milliseconds so ledger sorting works reliably across "08:15 AM" & ISO dates.
 */
export function getAttendanceTimestampMs(
  dateStr?: string | null,
  timeStr?: string | null
): number | null {
  const iso = extractIsoDatePart(dateStr);
  if (!iso) return parseDateMs(timeStr);

  if (timeStr && timeStr.trim()) {
    const cleanTime = timeStr.trim();
    if (/^\d{1,2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(cleanTime)) {
      const combinedMs = parseDateMs(`${iso}T${cleanTime}`);
      if (combinedMs !== null) return combinedMs;
    }
  }

  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return null;

  let minutesFromMidnight = 0;
  if (timeStr && timeStr.trim()) {
    try {
      minutesFromMidnight = parseTimeToMinutes(timeStr.trim());
    } catch {
      const parsedTimeMs = parseDateMs(timeStr);
      if (parsedTimeMs !== null) return parsedTimeMs;
    }
  }
  return Date.UTC(year, month - 1, day, 0, minutesFromMidnight);
}

function compareAttendanceChronology(
  a: Pick<AttendanceRecord, "date" | "timestamp">,
  b: Pick<AttendanceRecord, "date" | "timestamp">,
  dir: "asc" | "desc"
): number {
  return compareNullableNumber(
    getAttendanceTimestampMs(a.date, a.timestamp),
    getAttendanceTimestampMs(b.date, b.timestamp),
    dir
  );
}

export function sortAttendance(
  list: AttendanceRecord[],
  sortKey: AttendanceSortKey
): AttendanceRecord[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "default") {
      const aInside = a.type === "CHECK_IN" ? 0 : 1;
      const bInside = b.type === "CHECK_IN" ? 0 : 1;
      cmp = aInside - bInside;
      if (cmp === 0) {
        cmp = compareAttendanceChronology(a, b, aInside === 0 ? "asc" : "desc");
      }
    } else if (sortKey === "name_asc") {
      cmp = compareNames(a.studentName, b.studentName);
    } else if (sortKey === "seat_number") {
      cmp = compareCodes(a.seatCode, b.seatCode);
    } else if (sortKey === "check_in_time") {
      cmp = compareAttendanceChronology(a, b, "desc");
    }

    if (cmp !== 0) return cmp;
    const nameCmp = compareNames(a.studentName, b.studentName);
    return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
  });
}

/**
 * Sorts immutable attendance ledger events cleanly across 12h/24h timestamps,
 * placing CHECK_OUT right ahead of CHECK_IN when two events share the exact minute.
 */
export function sortAttendanceLedger(
  list: AttendanceRecord[],
  sortKey: AttendanceLedgerSortKey
): AttendanceRecord[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "newest" || sortKey === "oldest") {
      const dir = sortKey === "newest" ? "desc" : "asc";
      cmp = compareAttendanceChronology(a, b, dir);
      if (cmp === 0 && a.type !== b.type) {
        // Check-out happened after check-in within the same minute
        const aWeight = a.type === "CHECK_OUT" ? 1 : 0;
        const bWeight = b.type === "CHECK_OUT" ? 1 : 0;
        cmp = dir === "desc" ? bWeight - aWeight : aWeight - bWeight;
      }
    } else if (sortKey === "name_asc") {
      cmp = compareNames(a.studentName, b.studentName);
    } else if (sortKey === "seat_number") {
      cmp = compareCodes(a.seatCode, b.seatCode);
    }

    if (cmp !== 0) return cmp;
    if (sortKey !== "newest" && sortKey !== "oldest") {
      const timeCmp = compareAttendanceChronology(a, b, "desc");
      if (timeCmp !== 0) return timeCmp;
    }
    const nameCmp = compareNames(a.studentName, b.studentName);
    return nameCmp !== 0 ? nameCmp : b.id.localeCompare(a.id);
  });
}

export type WaitlistSortKey = "default" | "shift";

export function sortWaitlist(
  list: WaitlistEntry[],
  sortKey: WaitlistSortKey
): WaitlistEntry[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "shift") {
      cmp = compareNames(a.preferredShiftId, b.preferredShiftId);
    }
    if (cmp === 0) {
      // Oldest request first (FIFO)
      cmp = compareDates(a.createdAt, b.createdAt, "asc");
    }
    if (cmp !== 0) return cmp;
    return a.id.localeCompare(b.id);
  });
}

export type LockerSortKey = "default" | "status" | "student";

export function sortLockers(
  list: Locker[],
  sortKey: LockerSortKey,
  studentById?: Map<string, Student>,
  todayIso?: string
): Locker[] {
  const isUrgent = (l: Locker): number => {
    if (!l.assignedStudentId || !studentById) return 1;
    const s = studentById.get(l.assignedStudentId);
    if (!s) return 1;
    const tier = getStudentUrgencyTier(s, todayIso || "");
    return tier <= 2 ? 0 : 1;
  };

  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "default") {
      cmp = isUrgent(a) - isUrgent(b);
      if (cmp === 0) cmp = compareCodes(a.lockerCode, b.lockerCode);
    } else if (sortKey === "status") {
      cmp = compareNames(a.status, b.status);
    } else if (sortKey === "student") {
      const sa = a.assignedStudentId ? studentById?.get(a.assignedStudentId)?.fullName : "";
      const sb = b.assignedStudentId ? studentById?.get(b.assignedStudentId)?.fullName : "";
      cmp = compareNames(sa, sb);
    }
    if (cmp !== 0) return cmp;
    return compareCodes(a.lockerCode, b.lockerCode) || a.id.localeCompare(b.id);
  });
}

export type DuesReportSortKey = "default" | "name_asc" | "last_reminder";

export interface DuesAgeingItem {
  student: Student;
  balancePaise: number;
  daysOverdue: number;
  lastReminderSentAt?: string | null;
}

export function sortDuesAgeing(
  list: DuesAgeingItem[],
  sortKey: DuesReportSortKey
): DuesAgeingItem[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "default") {
      cmp = compareNullableNumber(a.daysOverdue, b.daysOverdue, "desc");
      if (cmp === 0) {
        cmp = compareNullableNumber(a.balancePaise, b.balancePaise, "desc");
      }
    } else if (sortKey === "name_asc") {
      cmp = compareNames(a.student.fullName, b.student.fullName);
    } else if (sortKey === "last_reminder") {
      cmp = compareDates(a.lastReminderSentAt, b.lastReminderSentAt, "asc");
    }
    if (cmp !== 0) return cmp;
    const nameCmp = compareNames(a.student.fullName, b.student.fullName);
    return nameCmp !== 0 ? nameCmp : a.student.id.localeCompare(b.student.id);
  });
}

export type StaffSortKey = "default" | "last_active";

export interface StaffSortable {
  id: string;
  name: string;
  role: string;
  lastActiveAt?: string | null;
}

const ROLE_RANK: Record<string, number> = {
  OWNER: 0,
  LIBRARY_OWNER: 0,
  PLATFORM_ADMIN: 0,
  MANAGER: 1,
  LIBRARY_MANAGER: 1,
  BRANCH_MANAGER: 1,
  FRONT_DESK: 2,
  FRONT_DESK_OPERATOR: 2,
  STAFF: 2,
};

export function sortStaff<T extends StaffSortable>(
  list: T[],
  sortKey: StaffSortKey
): T[] {
  return [...list].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "last_active") {
      cmp = compareDates(a.lastActiveAt, b.lastActiveAt, "desc");
    } else {
      const ra = ROLE_RANK[a.role] ?? 9;
      const rb = ROLE_RANK[b.role] ?? 9;
      cmp = ra - rb;
    }
    if (cmp !== 0) return cmp;
    const nameCmp = compareNames(a.name, b.name);
    return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
  });
}

/**
 * Formats an ISO date or timestamp into a day group label ("Today", "Yesterday", or "14 Oct 2026")
 * using IST date boundaries.
 */
export function getDayGroupLabel(
  isoDateOrTimestamp: string | undefined | null,
  todayIso: string
): string {
  const ms = parseDateMs(isoDateOrTimestamp);
  if (ms === null) return "Earlier";
  const dateOnly = new Date(ms + 330 * 60_000).toISOString().slice(0, 10);
  if (todayIso && dateOnly === todayIso) return "Today";
  if (todayIso) {
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    const yestIso = new Date(todayMs - 86_400_000).toISOString().slice(0, 10);
    if (dateOnly === yestIso) return "Yesterday";
  }
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

/**
 * Preserves a previously captured ID order so inline mutations (e.g. Collect, Remind)
 * do not cause rows to jump while the user is looking at the list.
 */
export function applyStableSnapshotOrder<T>(
  items: T[],
  getId: (item: T) => string,
  snapshotIds: string[] | null
): T[] {
  if (!snapshotIds || snapshotIds.length === 0) return items;
  const rank = new Map<string, number>();
  snapshotIds.forEach((id, idx) => rank.set(id, idx));
  return [...items].sort((a, b) => {
    const ra = rank.get(getId(a));
    const rb = rank.get(getId(b));
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return 0;
  });
}
