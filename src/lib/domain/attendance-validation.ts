import type { Branch, Seat, Shift, Student } from "@/types";
import { evaluateMembershipLifecycle } from "@/lib/domain/membership-lifecycle";
import { parseTimeToMinutes, IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { formatPaise } from "@/lib/money";

export interface AttendanceValidationResult {
  allowed: boolean;
  httpStatus: number;
  error?: string;
  graceDueWarning: boolean;
  graceDaysLeft: number;
  balanceDuePaise: number;
  shiftMismatchWarning: boolean;
  warningMessage?: string;
}

export interface AttendanceCheckOutValidationResult {
  allowed: boolean;
  httpStatus: number;
  error?: string;
}

function getCurrentIstMinutes(): number {
  const istNow = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000);
  return istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
}

function extractIsoDate(value?: string | null): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function isWithinShiftWindow(shift: Shift | undefined, nowMinutes: number): boolean {
  if (!shift) return true;
  if (shift.code === "FULL") return true;
  try {
    const start = parseTimeToMinutes(shift.startTime);
    const end = parseTimeToMinutes(shift.endTime);
    // 24-hour full-day shift
    if (start === end) return true;

    const earlyBufferStart = (start - 30 + 1440) % 1440;
    if (shift.crossesMidnight || end <= start) {
      return nowMinutes >= earlyBufferStart || nowMinutes <= end;
    }
    if (earlyBufferStart > start) {
      // Shift starts shortly after midnight (e.g. 00:15 -> buffer 23:45)
      return nowMinutes >= earlyBufferStart || (nowMinutes >= 0 && nowMinutes <= end);
    }
    return nowMinutes >= earlyBufferStart && nowMinutes <= end;
  } catch {
    return false;
  }
}

function denyCheckIn(
  httpStatus: number,
  error: string,
  extra: Partial<AttendanceValidationResult> = {}
): AttendanceValidationResult {
  return {
    allowed: false,
    httpStatus,
    error,
    graceDueWarning: false,
    graceDaysLeft: 0,
    balanceDuePaise: 0,
    shiftMismatchWarning: false,
    ...extra,
  };
}

/**
 * Shared server-side check-in validator used across manual check-in, staff QR terminal,
 * and member QR/code self-check-in.
 * Enforces member status, active pass & dates, assigned seat availability, branch isolation,
 * and strict shift-time bounds.
 */
export function validateAttendanceCheckIn(params: {
  student: Student;
  checkInDate: string;
  branches?: Branch[];
  shifts?: Shift[];
  seats?: Seat[];
  requestedBranchId?: string | null;
  shiftsEnabled?: boolean;
  nowMinutes?: number;
}): AttendanceValidationResult {
  const {
    student,
    checkInDate,
    branches = [],
    shifts = [],
    seats = [],
    requestedBranchId,
    shiftsEnabled = true,
    nowMinutes = getCurrentIstMinutes(),
  } = params;

  const studentStatus = String(student.status || "").toUpperCase();
  if (studentStatus === "BLOCKED") {
    return denyCheckIn(403, "Cannot check in: Member access is BLOCKED.");
  }
  if (
    studentStatus === "INACTIVE" ||
    studentStatus === "EXITED" ||
    studentStatus === "LEFT"
  ) {
    return denyCheckIn(400, `Cannot check in: Member account is ${studentStatus}.`);
  }
  if (studentStatus === "PENDING" || studentStatus === "ENQUIRY") {
    return denyCheckIn(400, "Cannot check in: Enrollment approval is still pending.");
  }

  if (!student.activeMembership) {
    return denyCheckIn(400, "No active membership found for this member.");
  }

  const membership = student.activeMembership;
  const memStatus = String(membership.status || "").toUpperCase();
  if (memStatus === "BLOCKED") {
    return denyCheckIn(403, "Cannot check in: Membership status is BLOCKED.");
  }

  const invalidStatuses = new Set([
    "EXPIRED",
    "PAUSED",
    "FROZEN",
    "CANCELLED",
    "EXITED",
    "COMPLETED",
    "PENDING",
    "ENQUIRY",
  ]);
  if (invalidStatuses.has(memStatus)) {
    return denyCheckIn(400, `Cannot check in: Membership status is ${memStatus}.`);
  }

  const startIso = extractIsoDate(membership.startDate);
  if (startIso && checkInDate < startIso) {
    return denyCheckIn(400, `Cannot check in: Membership starts on ${startIso}.`);
  }

  const membershipSeat = seats.find((s) => s.id === membership.seatId);
  if (
    membershipSeat &&
    membershipSeat.type !== "ROTATIONAL" &&
    (membershipSeat.status === "BLOCKED" || membershipSeat.isActive === false)
  ) {
    return denyCheckIn(
      403,
      `Cannot check in: Assigned seat ${membershipSeat.seatCode} is unavailable. Contact desk.`
    );
  }

  const tenantBranches = branches.filter(
    (b) => (!b.tenantId || b.tenantId === student.tenantId) && b.isActive !== false
  );
  const studentBranchId = (student.branchId || membershipSeat?.branchId || "").trim();
  const cleanRequestedBranch =
    typeof requestedBranchId === "string" &&
    requestedBranchId.trim().length > 0 &&
    requestedBranchId.trim() !== "ALL"
      ? requestedBranchId.trim()
      : "";

  if (studentBranchId) {
    const matchedStudentBranch = branches.find(
      (b) => (!b.tenantId || b.tenantId === student.tenantId) && b.id === studentBranchId
    );
    if (matchedStudentBranch && matchedStudentBranch.isActive === false) {
      return denyCheckIn(403, "Cannot check in: Member's assigned branch is inactive.");
    }
    if (cleanRequestedBranch && studentBranchId !== cleanRequestedBranch) {
      return denyCheckIn(403, "Cannot check in: Member belongs to another branch.");
    }
  } else if (tenantBranches.length > 1 && cleanRequestedBranch) {
    return denyCheckIn(403, "Cannot check in: Member is not assigned to this branch.");
  }

  const resolvedBranch =
    branches.find(
      (b) =>
        (!b.tenantId || b.tenantId === student.tenantId) &&
        b.id === (studentBranchId || membershipSeat?.branchId)
    ) ??
    branches.find(
      (b) => (!b.tenantId || b.tenantId === student.tenantId) && b.isDefault
    );

  const expiringWindowDays =
    resolvedBranch?.expiringWindowDays ??
    resolvedBranch?.focusRulesConfig?.expiringWindowDays ??
    7;
  const gracePeriodDays = resolvedBranch?.gracePeriodDays ?? 3;

  const evalResult = evaluateMembershipLifecycle({
    endDate: membership.endDate,
    referenceDate: checkInDate,
    isPaused: memStatus === "PAUSED" || memStatus === "FROZEN",
    isExited: memStatus === "EXITED",
    isBlocked: false,
    isPendingPayment: memStatus === "PENDING",
    isEnquiry: memStatus === "ENQUIRY",
    expiringWindowDays,
    gracePeriodDays,
  });

  if (evalResult.state === "EXPIRED") {
    return denyCheckIn(
      400,
      `Cannot check in: Membership expired on ${membership.endDate}.`,
      { balanceDuePaise: membership.balanceDuePaise ?? 0 }
    );
  }

  const balanceDuePaise =
    membership.balanceDuePaise ?? Math.round((membership.balanceDue || 0) * 100);

  if (shiftsEnabled) {
    const tenantShifts = shifts.filter(
      (sh) => !sh.tenantId || sh.tenantId === student.tenantId
    );
    const matchedShift = tenantShifts.find(
      (sh) => sh.id === membership.shiftId || sh.name === membership.shiftName
    );
    if (!matchedShift && tenantShifts.length > 0 && (membership.shiftId || membership.shiftName)) {
      return denyCheckIn(
        400,
        "Cannot check in: Assigned shift not found. Contact desk.",
        { balanceDuePaise }
      );
    }
    if (matchedShift && !isWithinShiftWindow(matchedShift, nowMinutes)) {
      return denyCheckIn(
        403,
        `Cannot check in: Outside assigned shift hours (${matchedShift.name}: ${matchedShift.startTime} - ${matchedShift.endTime}).`,
        {
          balanceDuePaise,
          shiftMismatchWarning: true,
        }
      );
    }
  }

  const graceDueWarning = evalResult.state === "GRACE" || balanceDuePaise > 0;
  const warnings: string[] = [];
  if (evalResult.state === "GRACE") {
    warnings.push(
      `Grace period (${evalResult.graceDaysRemaining}d left before seat release)`
    );
  }
  if (balanceDuePaise > 0) {
    warnings.push(`Pending dues: ${formatPaise(balanceDuePaise)}`);
  }

  return {
    allowed: true,
    httpStatus: 200,
    graceDueWarning,
    graceDaysLeft: evalResult.graceDaysRemaining,
    balanceDuePaise,
    shiftMismatchWarning: false,
    warningMessage: warnings.length > 0 ? warnings.join(" — ") : undefined,
  };
}

/**
 * Validates branch isolation on check-out so members cannot check out at a different branch's terminal/QR.
 */
export function validateAttendanceCheckOut(params: {
  student: Student;
  activeSessionBranchId?: string | null;
  branches?: Branch[];
  seats?: Seat[];
  requestedBranchId?: string | null;
}): AttendanceCheckOutValidationResult {
  const {
    student,
    activeSessionBranchId,
    branches = [],
    seats = [],
    requestedBranchId,
  } = params;

  const cleanRequestedBranch =
    typeof requestedBranchId === "string" &&
    requestedBranchId.trim().length > 0 &&
    requestedBranchId.trim() !== "ALL"
      ? requestedBranchId.trim()
      : "";

  if (!cleanRequestedBranch) {
    return { allowed: true, httpStatus: 200 };
  }

  const tenantBranches = branches.filter(
    (b) => (!b.tenantId || b.tenantId === student.tenantId) && b.isActive !== false
  );
  const membershipSeat = seats.find((s) => s.id === student.activeMembership?.seatId);
  const studentBranchId = (
    activeSessionBranchId ||
    student.branchId ||
    membershipSeat?.branchId ||
    ""
  ).trim();

  if (studentBranchId && studentBranchId !== cleanRequestedBranch) {
    return {
      allowed: false,
      httpStatus: 403,
      error: "Cannot check out: Member belongs to another branch.",
    };
  }
  if (!studentBranchId && tenantBranches.length > 1) {
    return {
      allowed: false,
      httpStatus: 403,
      error: "Cannot check out: Member is not assigned to this branch.",
    };
  }

  return { allowed: true, httpStatus: 200 };
}
