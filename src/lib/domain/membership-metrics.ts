import type {
  MembershipPlan,
  PaymentTransaction,
  Seat,
  Shift,
  Student,
} from "@/types";
import { diffCalendarDays, extractIsoDatePart } from "./formatters";
import { rupeesToPaise } from "../money";

export interface ProRataCalculationInput {
  currentFeePaise: number;
  currentPaidPaise: number;
  currentStartDate: string;
  currentEndDate: string;
  newPlanPricePaise: number;
  asOfDate: string;
}

export interface ProRataCalculationResult {
  totalDays: number;
  remainingDays: number;
  unusedCreditPaise: number;
  netAdjustmentPaise: number;
  newBalanceDuePaise: number;
}

/**
 * Computes integer-paise pro-rata adjustment when changing a pass mid-term.
 * Never uses floating-point ledger arithmetic or allows negative net dues.
 */
export function computeProRataPlanChange(
  input: ProRataCalculationInput
): ProRataCalculationResult {
  const startIso = extractIsoDatePart(input.currentStartDate) || input.asOfDate;
  const endIso = extractIsoDatePart(input.currentEndDate) || input.asOfDate;
  const totalDays = Math.max(1, diffCalendarDays(endIso, startIso));
  const rawRemaining = diffCalendarDays(endIso, input.asOfDate);
  const remainingDays = Math.max(0, Math.min(totalDays, rawRemaining));

  // Pro-rata unused portion based on what was already paid vs current fee
  const effectiveBasePaidPaise = Math.min(
    Math.max(0, input.currentPaidPaise),
    Math.max(0, input.currentFeePaise)
  );
  const unusedCreditPaise = Math.round(
    (effectiveBasePaidPaise * remainingDays) / totalDays
  );
  const netAdjustmentPaise = input.newPlanPricePaise - unusedCreditPaise;
  const newBalanceDuePaise = Math.max(0, netAdjustmentPaise);

  return {
    totalDays,
    remainingDays,
    unusedCreditPaise,
    netAdjustmentPaise,
    newBalanceDuePaise,
  };
}

export interface ShiftOccupancyMetric {
  shiftId: string;
  shiftName: string;
  occupiedCount: number;
  totalSeats: number;
  occupancyPercent: number;
}

export interface MembershipMetricsSummary {
  activeCount: number;
  expiredCount: number;
  renewedWithin7DaysCount: number;
  renewalRatePercent: number;
  churnCount: number;
  pausedCount: number;
  occupancyByShift: ShiftOccupancyMetric[];
}

/**
 * Computes commercial membership KPIs: 7-day renewal rate, churn, paused count,
 * and occupancy by shift from real student, payment, shift, and seat records.
 */
export function computeMembershipMetrics(params: {
  students: ReadonlyArray<Student>;
  payments: ReadonlyArray<PaymentTransaction>;
  shifts: ReadonlyArray<Shift>;
  seats: ReadonlyArray<Seat>;
  plans?: ReadonlyArray<MembershipPlan>;
  todayIso: string;
}): MembershipMetricsSummary {
  const { students, payments, shifts, seats, todayIso } = params;
  const activeSeats = seats.filter((s) => s.isActive !== false);
  const totalSeats = activeSeats.length;

  let activeCount = 0;
  let expiredCount = 0;
  let churnCount = 0;
  let pausedCount = 0;
  let renewedWithin7DaysCount = 0;

  const renewalPaymentsByStudent = new Map<string, string[]>();
  for (const p of payments) {
    if (
      p.transactionType === "RENEWAL" ||
      (p.notes && p.notes.toLowerCase().includes("renewal"))
    ) {
      const d = extractIsoDatePart(p.date);
      if (d) {
        const list = renewalPaymentsByStudent.get(p.studentId) || [];
        list.push(d);
        renewalPaymentsByStudent.set(p.studentId, list);
      }
    }
  }

  for (const s of students) {
    const m = s.activeMembership;
    if (!m) continue;
    const isPaused = m.status === "PAUSED" || s.status === "FROZEN";
    const endIso = extractIsoDatePart(m.endDate);
    const daysLeft = endIso ? diffCalendarDays(endIso, todayIso) : null;
    const isExpired =
      !isPaused &&
      (s.status === "OVERDUE" ||
        s.status === "EXPIRED" ||
        (daysLeft !== null && daysLeft < 0));

    if (isPaused) {
      pausedCount++;
    } else if (isExpired) {
      expiredCount++;
      churnCount++;
    } else {
      activeCount++;
    }

    // Check if student renewed within 7 days of an ended/completed period
    const renewals = renewalPaymentsByStudent.get(s.id);
    if (renewals && renewals.length > 0 && (s.pastMemberships?.length || 0) > 0) {
      const lastPast = s.pastMemberships![s.pastMemberships!.length - 1];
      const parts = lastPast?.period?.split("–").map((x) => x.trim());
      const pastEnd = parts && parts.length > 1 ? extractIsoDatePart(parts[1]) : null;
      if (pastEnd) {
        const within7 = renewals.some((rDate) => {
          const delta = diffCalendarDays(rDate, pastEnd);
          return delta >= -7 && delta <= 7;
        });
        if (within7) renewedWithin7DaysCount++;
      } else {
        renewedWithin7DaysCount++;
      }
    }
  }

  const denominator = expiredCount + renewedWithin7DaysCount;
  const renewalRatePercent =
    denominator > 0
      ? Math.round((renewedWithin7DaysCount / denominator) * 100)
      : activeCount > 0
      ? 100
      : 0;

  const occupancyByShift: ShiftOccupancyMetric[] = shifts.map((sh) => {
    const occupiedCount = students.filter((s) => {
      const m = s.activeMembership;
      if (!m) return false;
      if (m.shiftId !== sh.id) return false;
      if (s.status === "INACTIVE" || s.status === "EXITED") return false;
      if (m.status === "PAUSED") return false;
      const due = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
      const endIso = extractIsoDatePart(m.endDate);
      const daysLeft = endIso ? diffCalendarDays(endIso, todayIso) : 1;
      return daysLeft >= 0 || due > 0;
    }).length;
    const occupancyPercent =
      totalSeats > 0 ? Math.min(100, Math.round((occupiedCount / totalSeats) * 100)) : 0;
    return {
      shiftId: sh.id,
      shiftName: sh.name,
      occupiedCount,
      totalSeats,
      occupancyPercent,
    };
  });

  return {
    activeCount,
    expiredCount,
    renewedWithin7DaysCount,
    renewalRatePercent,
    churnCount,
    pausedCount,
    occupancyByShift,
  };
}
