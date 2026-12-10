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

function getCurrentIstMinutes(): number {
  const istNow = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000);
  return istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
}

function isWithinShiftWindow(shift: Shift | undefined, nowMinutes: number): boolean {
  if (!shift) return true;
  if (shift.code === "FULL") return true;
  try {
    const start = parseTimeToMinutes(shift.startTime);
    const end = parseTimeToMinutes(shift.endTime);
    if (shift.crossesMidnight || end <= start) {
      return nowMinutes >= start || nowMinutes <= end;
    }
    // Allow 30-min early arrival buffer before shift start
    return nowMinutes >= Math.max(0, start - 30) && nowMinutes <= end;
  } catch {
    return true;
  }
}

/**
 * Shared server-side check-in validator used by manual check-in and rotating QR scans.
 * Implements ATT-02 and BR-03: rejects BLOCKED/EXPIRED/PAUSED/branch mismatches,
 * allows GRACE members with an explicit due warning, and flags out-of-shift scans.
 */
export function validateAttendanceCheckIn(params: {
  student: Student;
  checkInDate: string;
  branches?: Branch[];
  shifts?: Shift[];
  seats?: Seat[];
  requestedBranchId?: string | null;
  nowMinutes?: number;
}): AttendanceValidationResult {
  const {
    student,
    checkInDate,
    branches = [],
    shifts = [],
    seats = [],
    requestedBranchId,
    nowMinutes = getCurrentIstMinutes(),
  } = params;

  if (student.status === "INACTIVE") {
    return {
      allowed: false,
      httpStatus: 400,
      error: "Cannot check in: Student account is INACTIVE.",
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  if (student.status === "BLOCKED") {
    return {
      allowed: false,
      httpStatus: 403,
      error: "Cannot check in: Member access is BLOCKED.",
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  if (!student.activeMembership) {
    return {
      allowed: false,
      httpStatus: 400,
      error: "No active membership found for this student.",
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  const membership = student.activeMembership;
  if (String(membership.status) === "BLOCKED") {
    return {
      allowed: false,
      httpStatus: 403,
      error: "Cannot check in: Membership status is BLOCKED.",
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  const invalidStatuses = new Set(["EXPIRED", "PAUSED", "FROZEN", "CANCELLED", "EXITED"]);
  if (invalidStatuses.has(String(membership.status))) {
    return {
      allowed: false,
      httpStatus: 400,
      error: `Cannot check in: Membership status is ${membership.status}.`,
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  if (
    requestedBranchId &&
    student.branchId &&
    student.branchId !== requestedBranchId
  ) {
    return {
      allowed: false,
      httpStatus: 403,
      error: "Cannot check in: Member belongs to another branch.",
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: 0,
      shiftMismatchWarning: false,
    };
  }

  const branch =
    branches.find(
      (b) => b.tenantId === student.tenantId && b.id === student.branchId
    ) ??
    branches.find((b) => b.tenantId === student.tenantId && b.isDefault);

  const seatBranchId = seats.find((s) => s.id === membership.seatId)?.branchId;
  const resolvedBranch =
    branch ??
    branches.find((b) => b.tenantId === student.tenantId && b.id === seatBranchId);

  const expiringWindowDays =
    resolvedBranch?.expiringWindowDays ??
    resolvedBranch?.focusRulesConfig?.expiringWindowDays ??
    7;
  const gracePeriodDays = resolvedBranch?.gracePeriodDays ?? 3;

  const evalResult = evaluateMembershipLifecycle({
    endDate: membership.endDate,
    referenceDate: checkInDate,
    isPaused: String(membership.status) === "PAUSED" || String(membership.status) === "FROZEN",
    isExited: String(membership.status) === "EXITED",
    isBlocked: false,
    isPendingPayment: String(membership.status) === "PENDING",
    isEnquiry: String(membership.status) === "ENQUIRY",
    expiringWindowDays,
    gracePeriodDays,
  });

  if (evalResult.state === "EXPIRED") {
    return {
      allowed: false,
      httpStatus: 400,
      error: `Cannot check in: Membership expired on ${membership.endDate}.`,
      graceDueWarning: false,
      graceDaysLeft: 0,
      balanceDuePaise: membership.balanceDuePaise ?? 0,
      shiftMismatchWarning: false,
    };
  }

  const matchedShift = shifts.find(
    (sh) =>
      (!sh.tenantId || sh.tenantId === student.tenantId) &&
      (sh.id === membership.shiftId || sh.name === membership.shiftName)
  );
  const shiftMismatchWarning = matchedShift
    ? !isWithinShiftWindow(matchedShift, nowMinutes)
    : false;

  const balanceDuePaise = membership.balanceDuePaise ?? Math.round((membership.balanceDue || 0) * 100);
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
  if (shiftMismatchWarning && matchedShift) {
    warnings.push(`Outside assigned shift (${matchedShift.name})`);
  }

  return {
    allowed: true,
    httpStatus: 200,
    graceDueWarning,
    graceDaysLeft: evalResult.graceDaysRemaining,
    balanceDuePaise,
    shiftMismatchWarning,
    warningMessage: warnings.length > 0 ? warnings.join(" · ") : undefined,
  };
}
