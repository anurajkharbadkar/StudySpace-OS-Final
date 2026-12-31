import type { LifecycleState } from "@/types";

export interface LifecycleInput {
  endDate: string; // YYYY-MM-DD
  referenceDate?: string; // YYYY-MM-DD (defaults to today)
  isEnquiry?: boolean;
  isPendingPayment?: boolean;
  isPaused?: boolean;
  isExited?: boolean;
  isBlocked?: boolean;
  expiringWindowDays?: number; // BR-01 default 7
  gracePeriodDays?: number; // BR-02 default 3
}

export interface LifecycleEvaluation {
  state: LifecycleState;
  daysUntilExpiry: number;
  graceDaysRemaining: number;
  allowCheckIn: boolean;
  shouldReleaseSeat: boolean;
  warningMessage?: string;
}

function parseIsoDayUtc(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/**
 * Evaluates the canonical 8-state membership lifecycle + BLOCKED state
 * according to PRD Section 9 business rules (BR-01, BR-02, BR-03).
 */
export function evaluateMembershipLifecycle(
  input: LifecycleInput
): LifecycleEvaluation {
  const expiringWindow = input.expiringWindowDays ?? 7;
  const graceDays = input.gracePeriodDays ?? 3;
  const refDate =
    input.referenceDate || new Date().toISOString().split("T")[0];

  const diffDays = Math.round(
    (parseIsoDayUtc(input.endDate) - parseIsoDayUtc(refDate)) / 86_400_000
  );

  if (input.isBlocked) {
    return {
      state: "BLOCKED",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: 0,
      allowCheckIn: false,
      shouldReleaseSeat: true,
      warningMessage: "Member is blocked. Contact branch manager or owner.",
    };
  }

  if (input.isExited) {
    return {
      state: "EXITED",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: 0,
      allowCheckIn: false,
      shouldReleaseSeat: true,
    };
  }

  if (input.isEnquiry) {
    return {
      state: "ENQUIRY",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: 0,
      allowCheckIn: false,
      shouldReleaseSeat: false,
    };
  }

  if (input.isPendingPayment) {
    return {
      state: "PENDING",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: 0,
      allowCheckIn: false,
      shouldReleaseSeat: false,
      warningMessage: "Enrollment pending payment confirmation.",
    };
  }

  if (input.isPaused) {
    return {
      state: "FROZEN",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: 0,
      allowCheckIn: false,
      shouldReleaseSeat: false,
      warningMessage: "Membership is currently frozen/paused.",
    };
  }

  if (diffDays > expiringWindow) {
    return {
      state: "ACTIVE",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: graceDays,
      allowCheckIn: true,
      shouldReleaseSeat: false,
    };
  }

  if (diffDays >= 0) {
    return {
      state: "EXPIRING",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: graceDays,
      allowCheckIn: true,
      shouldReleaseSeat: false,
      warningMessage:
        diffDays === 0
          ? "Membership expires today."
          : `Membership expires in ${diffDays} day(s).`,
    };
  }

  const daysPastExpiry = Math.abs(diffDays);
  if (daysPastExpiry <= graceDays) {
    const remaining = graceDays - daysPastExpiry;
    return {
      state: "GRACE",
      daysUntilExpiry: diffDays,
      graceDaysRemaining: remaining,
      allowCheckIn: true, // BR-03: Entry allowed during grace with warning
      shouldReleaseSeat: false,
      warningMessage: `Membership in grace period (${remaining} day(s) remaining before seat release).`,
    };
  }

  return {
    state: "EXPIRED",
    daysUntilExpiry: diffDays,
    graceDaysRemaining: 0,
    allowCheckIn: false,
    shouldReleaseSeat: true,
    warningMessage: "Membership expired and grace period ended.",
  };
}

/**
 * Computes renewal start and end dates per BR-05 & BR-06:
 * - Active/Expiring/Grace renewal: starts day after currentEndDate (BR-05)
 * - Late rejoin (expired beyond grace): starts on paymentDate (BR-06)
 */
export function computeRenewalPeriod(
  currentEndDate: string,
  paymentDate: string,
  durationDays: number,
  gracePeriodDays = 3
): { startDate: string; endDate: string; isLateRejoin: boolean } {
  const diffDays = Math.round(
    (parseIsoDayUtc(currentEndDate) - parseIsoDayUtc(paymentDate)) / 86_400_000
  );
  const isLateRejoin = diffDays < -gracePeriodDays;

  const startMs = isLateRejoin
    ? parseIsoDayUtc(paymentDate)
    : parseIsoDayUtc(currentEndDate) + 86_400_000;

  const endMs = startMs + durationDays * 86_400_000;
  return {
    startDate: new Date(startMs).toISOString().split("T")[0],
    endDate: new Date(endMs).toISOString().split("T")[0],
    isLateRejoin,
  };
}
