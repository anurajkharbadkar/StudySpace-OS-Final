import { describe, it, expect } from "vitest";
import type { PaymentTransaction } from "@/types";
import {
  validateDenominations,
  calculateDenominationsTotalPaise,
  classifyCashPayment,
  computeSystemCashBreakdownPaise,
  validateVarianceReason,
  evaluateDailyClosing,
} from "@/lib/domain/daily-closing";

describe("Daily Closing Domain Engine (src/lib/domain/daily-closing.ts)", () => {
  it("computes exact paise totals from INR note denominations", () => {
    const total = calculateDenominationsTotalPaise({
      d500: 2, // 1000
      d200: 1, // 200
      d100: 3, // 300
      d50: 1,  // 50
      d20: 2,  // 40
      d10: 5,  // 50
    });
    expect(total).toBe(164000); // ₹1,640.00 = 164000 paise

    expect(
      calculateDenominationsTotalPaise({
        d500: 0,
        d200: 0,
        d100: 0,
        d50: 0,
        d20: 0,
        d10: 0,
      })
    ).toBe(0);
  });

  it("rejects negative, fractional, non-finite, or incomplete denomination payloads", () => {
    expect(() =>
      validateDenominations({ d500: -1, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 })
    ).toThrow();
    expect(() =>
      validateDenominations({ d500: 1.5, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 })
    ).toThrow();
    expect(() =>
      validateDenominations({ d500: Number.NaN, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 })
    ).toThrow();
    expect(() => validateDenominations({ d500: 1 })).toThrow();
    expect(() => validateDenominations(null)).toThrow();
  });

  it("computes System Cash = Cash Admissions + Cash Dues - Cash Refunds scoped by tenant & date", () => {
    const payments: PaymentTransaction[] = [
      {
        id: "p1",
        tenantId: "tenant-apex",
        receiptNo: "APX-1",
        studentId: "s1",
        studentName: "A",
        studentPhone: "9999999999",
        amount: 1200,
        amountPaise: 120000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: "2026-10-13T09:15:00.000Z",
        planName: "Monthly Pass",
        seatCode: "S-001",
      },
      {
        id: "p2",
        tenantId: "tenant-apex",
        receiptNo: "APX-2",
        studentId: "s2",
        studentName: "B",
        studentPhone: "9999999998",
        amount: 500,
        amountPaise: 50000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "DUES",
        date: "2026-10-13 11:30 AM",
        planName: "Monthly Pass",
        seatCode: "S-002",
      },
      {
        id: "p3",
        tenantId: "tenant-apex",
        receiptNo: "APX-3",
        studentId: "s3",
        studentName: "C",
        studentPhone: "9999999997",
        amount: -200,
        amountPaise: -20000,
        balanceRemaining: 0,
        method: "CASH",
        date: "2026-10-13T16:00:00.000Z",
        planName: "Security Deposit Refund",
        seatCode: "S-003",
      },
      {
        id: "p4",
        tenantId: "tenant-apex",
        receiptNo: "APX-4",
        studentId: "s4",
        studentName: "D",
        studentPhone: "9999999996",
        amount: 100,
        amountPaise: 10000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "REFUND",
        date: "2026-10-13T17:00:00.000Z",
        planName: "Fee Refund",
        seatCode: "S-004",
      },
      // Non-cash must be excluded
      {
        id: "p5",
        tenantId: "tenant-apex",
        receiptNo: "APX-5",
        studentId: "s5",
        studentName: "E",
        studentPhone: "9999999995",
        amount: 2000,
        amountPaise: 200000,
        balanceRemaining: 0,
        method: "UPI",
        transactionType: "ADMISSION",
        date: "2026-10-13T18:00:00.000Z",
        planName: "Monthly Pass",
        seatCode: "S-005",
      },
      // Other tenant must be excluded
      {
        id: "p6",
        tenantId: "tenant-zenith",
        receiptNo: "ZNT-1",
        studentId: "s6",
        studentName: "F",
        studentPhone: "9999999994",
        amount: 900,
        amountPaise: 90000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: "2026-10-13T18:00:00.000Z",
        planName: "Monthly Pass",
        seatCode: "S-001",
      },
      // Other date must be excluded
      {
        id: "p7",
        tenantId: "tenant-apex",
        receiptNo: "APX-7",
        studentId: "s7",
        studentName: "G",
        studentPhone: "9999999993",
        amount: 800,
        amountPaise: 80000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: "2026-10-12T18:00:00.000Z",
        planName: "Monthly Pass",
        seatCode: "S-006",
      },
    ];

    const breakdown = computeSystemCashBreakdownPaise(
      payments,
      "tenant-apex",
      "2026-10-13"
    );

    expect(breakdown).toEqual({
      cashAdmissionsPaise: 120000,
      cashDuesPaise: 50000,
      cashRefundsPaise: 30000,
      systemCashPaise: 140000,
    });
  });

  it("classifies legacy payments without transactionType deterministically", () => {
    expect(
      classifyCashPayment({
        amount: 500,
        amountPaise: 50000,
        notes: "Dues Clearance Payment",
        planName: "Monthly Pass",
      })
    ).toBe("DUES");
    expect(
      classifyCashPayment({
        amount: 1200,
        amountPaise: 120000,
        notes: "New admission",
        planName: "Monthly Pass",
      })
    ).toBe("ADMISSION");
    expect(
      classifyCashPayment({
        amount: -200,
        amountPaise: -20000,
        planName: "Refund",
      })
    ).toBe("REFUND");
  });

  it("enforces mandatory >= 10 trimmed character reason when variance != 0", () => {
    expect(validateVarianceReason(0, undefined)).toEqual({
      valid: true,
      trimmedReason: undefined,
    });
    expect(validateVarianceReason(-100, "   9_chars!!  ").valid).toBe(false);
    expect(validateVarianceReason(100, "").valid).toBe(false);
    expect(validateVarianceReason(-100, "   10chars!!!  ")).toEqual({
      valid: true,
      trimmedReason: "10chars!!!",
    });
  });

  it("evaluates complete daily closing and returns RECONCILED or VARIANCE_FLAGGED", () => {
    const payments: PaymentTransaction[] = [
      {
        id: "p1",
        tenantId: "tenant-apex",
        receiptNo: "APX-1",
        studentId: "s1",
        studentName: "A",
        studentPhone: "9999999999",
        amount: 1000,
        amountPaise: 100000,
        balanceRemaining: 0,
        method: "CASH",
        date: "2026-10-13T10:00:00.000Z",
        planName: "Monthly Pass",
        seatCode: "S-001",
      },
    ];

    const reconciled = evaluateDailyClosing({
      payments,
      tenantId: "tenant-apex",
      date: "2026-10-13",
      denominations: { d500: 2, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
    });
    expect(reconciled.status).toBe("RECONCILED");
    expect(reconciled.variancePaise).toBe(0);
    expect(reconciled.countedCashPaise).toBe(100000);

    expect(() =>
      evaluateDailyClosing({
        payments,
        tenantId: "tenant-apex",
        date: "2026-10-13",
        denominations: { d500: 1, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 },
        reason: "short",
      })
    ).toThrow();

    const flagged = evaluateDailyClosing({
      payments,
      tenantId: "tenant-apex",
      date: "2026-10-13",
      denominations: { d500: 1, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 },
      reason: "   Short by Rs 100 due to petty change   ",
    });
    expect(flagged.status).toBe("VARIANCE_FLAGGED");
    expect(flagged.variancePaise).toBe(-10000);
    expect(flagged.reason).toBe("Short by Rs 100 due to petty change");
  });
});
