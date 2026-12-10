/**
 * src/lib/money.ts
 * 
 * StudySpace OS - Financial Math & Minor Unit (Paise) Precision Utilities
 * Strictly enforces integer minor units (1 INR = 100 Paise) across all
 * financial transactions, ledgers, and reporting.
 */

export interface FormatPaiseOptions {
  /**
   * If true and paise represents a whole rupee amount (paise % 100 === 0),
   * omits the trailing decimal fraction (e.g., "₹1,200" instead of "₹1,200.00").
   * Default: false (strictly enforces 2 decimal places for financial audit precision).
   */
  hideZeroDecimals?: boolean;
}

/**
 * Converts a rupee amount (potentially floating point) to integer paise.
 * Uses scientific notation shift before rounding to eliminate IEEE 754 floating point arithmetic artifacts.
 * 
 * Example:
 * rupeesToPaise(1200) -> 120000
 * rupeesToPaise(19.99) -> 1999
 * rupeesToPaise(-50.50) -> -5050
 */
export function rupeesToPaise(rupees: number): number {
  if (typeof rupees !== "number" || isNaN(rupees)) {
    return 0;
  }
  const result = Math.round(Number(rupees + "e2"));
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Converts integer paise to a rupee decimal number.
 * 
 * Example:
 * paiseToRupees(120000) -> 1200
 * paiseToRupees(1999) -> 19.99
 * paiseToRupees(-5050) -> -50.5
 */
export function paiseToRupees(paise: number): number {
  if (typeof paise !== "number" || isNaN(paise)) {
    return 0;
  }
  const result = Math.round(paise) / 100;
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Formats an integer paise value into Indian currency string format (en-IN, INR).
 * Respects Indian numbering system (Lakhs and Crores).
 * 
 * Example:
 * formatPaise(120000) -> "₹1,200.00"
 * formatPaise(10000000) -> "₹1,00,000.00" (1 Lakh)
 * formatPaise(-5000) -> "-₹50.00"
 * formatPaise(120000, { hideZeroDecimals: true }) -> "₹1,200"
 */
export function formatPaise(paise: number, options?: FormatPaiseOptions): string {
  const safePaise = typeof paise === "number" && !isNaN(paise) ? paise : 0;
  const rupees = paiseToRupees(safePaise);

  const isWhole = safePaise % 100 === 0;
  const minDigits = options?.hideZeroDecimals && isWhole ? 0 : 2;
  const maxDigits = 2;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(rupees);
}

/**
 * Formats an integer paise value into whole-rupee Indian currency (e.g. "₹13,700").
 * Used across lists, summaries, and tiles; full paise remain on receipts, detail views, and CSV exports.
 */
export function formatWholeRupees(paise: number): string {
  const safePaise = typeof paise === "number" && !isNaN(paise) ? paise : 0;
  const roundedRupees = Math.round(paiseToRupees(safePaise));
  const cleanRupees = Object.is(roundedRupees, -0) ? 0 : roundedRupees;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cleanRupees);
}

/**
 * Computes balance due in integer paise.
 * balanceDue = max(0, (feePaise + depositPaise) - paidAmountPaise)
 */
export function calculateBalanceDuePaise(
  feePaise: number,
  depositPaise: number = 0,
  paidAmountPaise: number = 0
): number {
  const safeFee = typeof feePaise === "number" && !isNaN(feePaise) ? feePaise : 0;
  const safeDeposit = typeof depositPaise === "number" && !isNaN(depositPaise) ? depositPaise : 0;
  const safePaid = typeof paidAmountPaise === "number" && !isNaN(paidAmountPaise) ? paidAmountPaise : 0;
  return Math.max(0, safeFee + safeDeposit - safePaid);
}

/**
 * Computes cash drawer variance in integer paise.
 * variance = countedCashPaise - systemCashPaise
 */
export function calculateVariancePaise(
  countedCashPaise: number,
  systemCashPaise: number
): number {
  const safeCounted = typeof countedCashPaise === "number" && !isNaN(countedCashPaise) ? countedCashPaise : 0;
  const safeSystem = typeof systemCashPaise === "number" && !isNaN(systemCashPaise) ? systemCashPaise : 0;
  return safeCounted - safeSystem;
}
