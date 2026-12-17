import type { MembershipPlan } from "@/types";

export type RoundingRule = "NEAREST_RUPEE" | "CEIL_RUPEE" | "FLOOR_RUPEE";

/**
 * BR-11: Applies deterministic rupee rounding in integer paise (multiples of 100 paise).
 * Zero floating-point arithmetic is used.
 */
export function roundPaisePerPolicy(
  amountPaise: number,
  rule: RoundingRule = "NEAREST_RUPEE"
): number {
  const safe = Math.round(amountPaise);
  const sign = safe < 0 ? -1 : 1;
  const abs = Math.abs(safe);
  const remainder = abs % 100;
  if (remainder === 0) return safe;

  const base = abs - remainder;
  if (rule === "FLOOR_RUPEE") {
    return sign * base;
  }
  if (rule === "CEIL_RUPEE") {
    return sign * (base + 100);
  }
  // NEAREST_RUPEE: half up (>= 50 paise rounds up)
  return sign * (remainder >= 50 ? base + 100 : base);
}

/**
 * Computes the last calendar day (YYYY-MM-DD) of the month containing `startDate`,
 * or N months forward when plan duration covers multiple months.
 */
export function computeCalendarMonthEndDate(
  startDate: string,
  durationDays = 30
): string {
  const [y, m] = startDate.split("-").map(Number);
  const monthsCount = Math.max(1, Math.round(durationDays / 30));
  // Day 0 of (m + monthsCount) yields last day of the target calendar month
  const endUtc = new Date(Date.UTC(y, m - 1 + monthsCount, 0));
  return endUtc.toISOString().slice(0, 10);
}

/**
 * FEE-02 / FEE-04 / BR-11:
 * Evaluates membership period & fee in integer paise when a plan uses
 * `CALENDAR_MONTH` billing or `proRataFirstMonth`.
 */
export function computePlanAdmissionCharge(params: {
  plan: Pick<
    MembershipPlan,
    | "durationDays"
    | "basePrice"
    | "basePricePaise"
    | "billingMode"
    | "proRataFirstMonth"
    | "roundingRule"
    | "depositPaise"
    | "registrationFeePaise"
  >;
  startDate: string; // YYYY-MM-DD
}): {
  startDate: string;
  endDate: string;
  feePaise: number;
  baseFeePaise: number;
  depositPaise: number;
  registrationFeePaise: number;
  isProRated: boolean;
  daysCovered: number;
} {
  const basePricePaise =
    typeof params.plan.basePricePaise === "number"
      ? params.plan.basePricePaise
      : Math.round((params.plan.basePrice || 0) * 100);
  const depositPaise = Math.max(0, Math.round(params.plan.depositPaise ?? 0));
  const registrationFeePaise = Math.max(
    0,
    Math.round(params.plan.registrationFeePaise ?? 0)
  );
  const roundingRule: RoundingRule = params.plan.roundingRule ?? "NEAREST_RUPEE";

  if (params.plan.billingMode === "CALENDAR_MONTH") {
    const endDate = computeCalendarMonthEndDate(
      params.startDate,
      params.plan.durationDays
    );
    const [y, m, d] = params.startDate.split("-").map(Number);
    const daysInStartMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startMs = Date.UTC(y, m - 1, d);
    const [ey, em, ed] = endDate.split("-").map(Number);
    const endMs = Date.UTC(ey, em - 1, ed);
    const daysCovered = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);

    if (params.plan.proRataFirstMonth && d > 1) {
      const remainingDaysInFirstMonth = Math.max(1, daysInStartMonth - d + 1);
      const fullMonths = Math.max(1, Math.round(params.plan.durationDays / 30));
      const perMonthPaise = Math.round(basePricePaise / fullMonths);
      const firstMonthPaise = roundPaisePerPolicy(
        Math.round((perMonthPaise * remainingDaysInFirstMonth) / daysInStartMonth),
        roundingRule
      );
      const extraMonthsPaise = Math.max(0, fullMonths - 1) * perMonthPaise;
      return {
        startDate: params.startDate,
        endDate,
        feePaise: firstMonthPaise + extraMonthsPaise,
        baseFeePaise: basePricePaise,
        depositPaise,
        registrationFeePaise,
        isProRated: true,
        daysCovered,
      };
    }

    return {
      startDate: params.startDate,
      endDate,
      feePaise: roundPaisePerPolicy(basePricePaise, roundingRule),
      baseFeePaise: basePricePaise,
      depositPaise,
      registrationFeePaise,
      isProRated: false,
      daysCovered,
    };
  }

  // Standard FIXED_DAYS billing
  const startUtc = new Date(`${params.startDate}T00:00:00Z`);
  startUtc.setUTCDate(startUtc.getUTCDate() + Math.max(1, params.plan.durationDays));
  return {
    startDate: params.startDate,
    endDate: startUtc.toISOString().slice(0, 10),
    feePaise: roundPaisePerPolicy(basePricePaise, roundingRule),
    baseFeePaise: basePricePaise,
    depositPaise,
    registrationFeePaise,
    isProRated: false,
    daysCovered: Math.max(1, params.plan.durationDays),
  };
}
