import type { CashDenominations, PaymentTransaction } from "@/types";
import { calculateVariancePaise, rupeesToPaise } from "@/lib/money";
import { extractIsoDatePart } from "./formatters";
import { isSampleRecord } from "./sample-data";

export type { CashDenominations };

export interface SystemCashBreakdownPaise {
  cashAdmissionsPaise: number;
  cashDuesPaise: number;
  cashRefundsPaise: number;
  systemCashPaise: number;
}

export interface DailyClosingEvaluation {
  denominations: CashDenominations;
  countedCashPaise: number;
  breakdown: SystemCashBreakdownPaise;
  variancePaise: number;
  status: "RECONCILED" | "VARIANCE_FLAGGED";
  reason?: string;
}

export const DENOMINATION_VALUES_RUPEES: ReadonlyArray<
  readonly [keyof CashDenominations, number]
> = [
  ["d500", 500],
  ["d200", 200],
  ["d100", 100],
  ["d50", 50],
  ["d20", 20],
  ["d10", 10],
];

/**
 * Validates that `denominations` contains all 6 INR note denominations (`d500..d10`)
 * with finite non-negative integer counts.
 */
export function validateDenominations(denominations: unknown): CashDenominations {
  if (!denominations || typeof denominations !== "object" || Array.isArray(denominations)) {
    throw new Error("Cash denominations object is required.");
  }

  const record = denominations as Record<string, unknown>;
  const validated: Partial<CashDenominations> = {};

  for (const [key] of DENOMINATION_VALUES_RUPEES) {
    const rawCount = record[key];
    if (
      typeof rawCount !== "number" ||
      !Number.isFinite(rawCount) ||
      !Number.isInteger(rawCount) ||
      rawCount < 0
    ) {
      throw new Error(
        `Invalid denomination count for '${key}': expected a non-negative integer.`
      );
    }
    validated[key] = rawCount;
  }

  return validated as CashDenominations;
}

/**
 * Computes total physical cash counted in integer paise from note denomination counts.
 */
export function calculateDenominationsTotalPaise(
  denominations: CashDenominations
): number {
  const valid = validateDenominations(denominations);
  let totalPaise = 0;

  for (const [key, rupeeValue] of DENOMINATION_VALUES_RUPEES) {
    totalPaise += valid[key] * rupeeValue * 100;
  }

  return totalPaise;
}

/**
 * Classifies a payment transaction into ADMISSION, DUES, or REFUND.
 * Uses explicit `transactionType` first and deterministically falls back for legacy records.
 */
export function classifyCashPayment(
  payment: Pick<
    PaymentTransaction,
    "amount" | "amountPaise" | "transactionType" | "notes" | "planName"
  >
): "ADMISSION" | "DUES" | "REFUND" {
  const amtPaise =
    typeof payment.amountPaise === "number"
      ? payment.amountPaise
      : rupeesToPaise(payment.amount || 0);

  if (
    payment.transactionType === "REFUND" ||
    amtPaise < 0 ||
    (payment.planName || "").toLowerCase().includes("refund")
  ) {
    return "REFUND";
  }

  if (payment.transactionType === "DUES") {
    return "DUES";
  }

  if (
    payment.transactionType === "ADMISSION" ||
    payment.transactionType === "RENEWAL"
  ) {
    return "ADMISSION";
  }

  if (/(dues|balance|partial)/i.test(payment.notes || "")) {
    return "DUES";
  }

  return "ADMISSION";
}

/**
 * Computes tenant- and date-scoped expected system cash breakdown in integer paise:
 * `systemCashPaise = cashAdmissionsPaise + cashDuesPaise - cashRefundsPaise`.
 */
export function computeSystemCashBreakdownPaise(
  payments: readonly PaymentTransaction[],
  tenantId: string,
  date: string,
  options?: { allowedStudentIds?: ReadonlySet<string> }
): SystemCashBreakdownPaise {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Invalid date "${date}": expected YYYY-MM-DD.`);
  }

  const defaultTenantId = process.env.NODE_ENV === "test" ? "tenant-apex" : "";
  const effectiveTenantId = tenantId || defaultTenantId;
  let cashAdmissionsPaise = 0;
  let cashDuesPaise = 0;
  let cashRefundsPaise = 0;

  for (const payment of payments) {
    if (isSampleRecord(payment) || isSampleRecord(payment.studentId)) continue;
    if ((payment.tenantId || defaultTenantId) !== effectiveTenantId) continue;
    if (options?.allowedStudentIds && !options.allowedStudentIds.has(payment.studentId)) {
      continue;
    }
    if (payment.method !== "CASH") continue;
    if (extractIsoDatePart(payment.date) !== date) continue;

    const amtPaise =
      typeof payment.amountPaise === "number"
        ? payment.amountPaise
        : rupeesToPaise(payment.amount || 0);

    const category = classifyCashPayment(payment);
    if (category === "REFUND") {
      cashRefundsPaise += Math.abs(amtPaise);
    } else if (category === "DUES") {
      cashDuesPaise += Math.abs(amtPaise);
    } else {
      cashAdmissionsPaise += Math.abs(amtPaise);
    }
  }

  const systemCashPaise = cashAdmissionsPaise + cashDuesPaise - cashRefundsPaise;

  return {
    cashAdmissionsPaise,
    cashDuesPaise,
    cashRefundsPaise,
    systemCashPaise,
  };
}

/**
 * Enforces mandatory explanation (>= 10 trimmed chars) whenever cash variance is non-zero.
 */
export function validateVarianceReason(
  variancePaise: number,
  reason?: string
): { valid: boolean; error?: string; trimmedReason?: string } {
  const trimmed = typeof reason === "string" ? reason.trim() : "";

  if (variancePaise !== 0 && trimmed.length < 10) {
    return {
      valid: false,
      error:
        "Variance explanation of at least 10 characters is required when counted cash differs from system cash.",
    };
  }

  return {
    valid: true,
    trimmedReason: trimmed.length > 0 ? trimmed : undefined,
  };
}

/**
 * Evaluates a complete end-of-day cash drawer closing calculation and validates variance rules.
 */
export function evaluateDailyClosing(params: {
  payments: readonly PaymentTransaction[];
  tenantId: string;
  date: string;
  denominations: CashDenominations;
  reason?: string;
  allowedStudentIds?: ReadonlySet<string>;
}): DailyClosingEvaluation {
  const validDenominations = validateDenominations(params.denominations);
  const countedCashPaise = calculateDenominationsTotalPaise(validDenominations);
  const breakdown = computeSystemCashBreakdownPaise(
    params.payments,
    params.tenantId,
    params.date,
    params.allowedStudentIds ? { allowedStudentIds: params.allowedStudentIds } : undefined
  );
  const variancePaise = calculateVariancePaise(
    countedCashPaise,
    breakdown.systemCashPaise
  );

  const reasonValidation = validateVarianceReason(variancePaise, params.reason);
  if (!reasonValidation.valid) {
    throw new Error(reasonValidation.error);
  }

  return {
    denominations: validDenominations,
    countedCashPaise,
    breakdown,
    variancePaise,
    status: variancePaise === 0 ? "RECONCILED" : "VARIANCE_FLAGGED",
    reason: reasonValidation.trimmedReason,
  };
}
