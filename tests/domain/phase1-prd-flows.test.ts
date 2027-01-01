import { describe, expect, it } from "vitest";
import { validateAttendanceCheckIn } from "@/lib/domain/attendance-validation";
import {
  computePlanAdmissionCharge,
  roundPaisePerPolicy,
} from "@/lib/domain/billing-rules";
import { computeRenewalPeriod } from "@/lib/domain/membership-lifecycle";
import { recordDepositLedgerEntry } from "@/lib/domain/deposit-ledger";
import { evaluateDailyClosing } from "@/lib/domain/daily-closing";
import { validateMinorGuardianConsent } from "@/lib/domain/dpdp";
import type { Branch, PaymentTransaction, Seat, Shift, Student, StudySpaceDatabase } from "@/types";

describe("Phase 1 PRD Domain & Business Rules Regression Suite", () => {
  const baseBranches: Branch[] = [
    {
      id: "branch-main",
      tenantId: "tenant-apex",
      name: "Main Branch",
      code: "MAIN",
      receiptPrefix: "APX",
      gracePeriodDays: 3,
      expiringWindowDays: 7,
      seatHoldMinutes: 10,
      isDefault: true,
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ];

  const baseShifts: Shift[] = [
    {
      id: "shift-mrn",
      tenantId: "tenant-apex",
      name: "Morning",
      code: "MRN",
      startTime: "06:00 AM",
      endTime: "02:00 PM",
    },
  ];

  const baseSeats: Seat[] = [
    {
      id: "seat-1",
      tenantId: "tenant-apex",
      seatCode: "A-01",
      floor: 1,
      type: "RESERVED",
      status: "OCCUPIED",
      balanceDue: 0,
    },
  ];

  it("ATT-02 / BR-03: allows GRACE check-in with warning and denies BLOCKED with 403", () => {
    const blockedStudent: Student = {
      id: "stu-blk",
      tenantId: "tenant-apex",
      branchId: "branch-main",
      studentCode: "APX-001",
      fullName: "Blocked Member",
      phone: "9876543210",
      email: "blocked@example.com",
      status: "BLOCKED",
      joinDate: "2026-01-01",
      activeMembership: {
        id: "mem-blk",
        planId: "plan-1",
        planName: "Monthly",
        shiftId: "shift-mrn",
        shiftName: "Morning",
        seatId: "seat-1",
        seatCode: "A-01",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
        fee: 1000,
        paidAmount: 1000,
        balanceDue: 0,
        status: "BLOCKED",
      },
    };

    const denied = validateAttendanceCheckIn({
      student: blockedStudent,
      checkInDate: "2026-12-09",
      branches: baseBranches,
      shifts: baseShifts,
      seats: baseSeats,
      nowMinutes: 9 * 60,
    });
    expect(denied.allowed).toBe(false);
    expect(denied.httpStatus).toBe(403);

    const graceStudent: Student = {
      ...blockedStudent,
      id: "stu-grace",
      status: "GRACE",
      activeMembership: {
        ...blockedStudent.activeMembership!,
        id: "mem-grace",
        endDate: "2026-12-08", // 1 day past expiry -> inside 3-day grace window
        status: "GRACE",
        balanceDue: 250,
        balanceDuePaise: 25000,
      },
    };

    const allowedGrace = validateAttendanceCheckIn({
      student: graceStudent,
      checkInDate: "2026-12-09",
      branches: baseBranches,
      shifts: baseShifts,
      seats: baseSeats,
      nowMinutes: 9 * 60,
    });
    expect(allowedGrace.allowed).toBe(true);
    expect(allowedGrace.graceDueWarning).toBe(true);
    expect(allowedGrace.graceDaysLeft).toBe(2);
    expect(allowedGrace.warningMessage).toContain("Grace period");
  });

  it("MEM-06: requires guardian details for under-18 applicants", () => {
    const missingGuardian = validateMinorGuardianConsent({
      dateOfBirth: "2012-05-10",
    });
    expect(missingGuardian.isMinor).toBe(true);
    expect(missingGuardian.valid).toBe(false);

    const validMinor = validateMinorGuardianConsent({
      dateOfBirth: "2012-05-10",
      guardianName: "Ramesh Kulkarni",
      guardianPhone: "9822001122",
      guardianConsentGiven: true,
    });
    expect(validMinor.isMinor).toBe(true);
    expect(validMinor.valid).toBe(true);
  });

  it("FEE-02 / FEE-04 / BR-11: computes calendar-month pro-rata and integer rounding", () => {
    expect(roundPaisePerPolicy(10049, "NEAREST_RUPEE")).toBe(10000);
    expect(roundPaisePerPolicy(10050, "NEAREST_RUPEE")).toBe(10100);
    expect(roundPaisePerPolicy(10001, "CEIL_RUPEE")).toBe(10100);
    expect(roundPaisePerPolicy(10099, "FLOOR_RUPEE")).toBe(10000);

    const proRata = computePlanAdmissionCharge({
      plan: {
        durationDays: 30,
        basePrice: 1500,
        basePricePaise: 150000,
        billingMode: "CALENDAR_MONTH",
        proRataFirstMonth: true,
        roundingRule: "NEAREST_RUPEE",
      },
      startDate: "2026-12-17", // 15 of 31 days left in Dec
    });
    expect(proRata.endDate).toBe("2026-12-31");
    expect(proRata.isProRated).toBe(true);
    expect(proRata.daysCovered).toBe(15);
    expect(proRata.feePaise % 100).toBe(0);
    expect(proRata.feePaise).toBeLessThan(150000);
  });

  it("BR-05 / BR-06: extends from old end date inside grace and resets to today when late rejoin", () => {
    const withinGrace = computeRenewalPeriod("2026-12-07", "2026-12-09", 30, 3);
    expect(withinGrace.isLateRejoin).toBe(false);
    expect(withinGrace.startDate).toBe("2026-12-08");

    const lateRejoin = computeRenewalPeriod("2026-12-01", "2026-12-09", 30, 3);
    expect(lateRejoin.isLateRejoin).toBe(true);
    expect(lateRejoin.startDate).toBe("2026-12-09");
  });

  it("PAY-10 / ACC-03: records deposit ledger entries and scopes branch cash closings", () => {
    const mockDb = {
      seats: [],
      students: [],
      memberships: [],
      attendances: [],
      attendance: [],
      payments: [],
      activeSessions: [],
      dailyClosings: [],
      shifts: [],
      plans: [],
      lastUpdated: "2026-12-09T00:00:00Z",
    } as StudySpaceDatabase;

    const dep = recordDepositLedgerEntry(mockDb, {
      tenantId: "tenant-apex",
      studentId: "stu-1",
      type: "COLLECTED",
      amountPaise: 50000,
      balanceAfterPaise: 50000,
      method: "CASH",
    });
    expect(dep.type).toBe("COLLECTED");
    expect(mockDb.depositLedger).toHaveLength(1);

    const payments: PaymentTransaction[] = [
      {
        id: "pay-b1",
        tenantId: "tenant-apex",
        receiptNo: "APX-1",
        studentId: "stu-b1",
        studentName: "B1",
        studentPhone: "9800000001",
        amount: 1000,
        amountPaise: 100000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: "2026-12-09T10:00:00Z",
        planName: "Monthly",
        seatCode: "A-01",
      },
      {
        id: "pay-b2",
        tenantId: "tenant-apex",
        receiptNo: "APX-2",
        studentId: "stu-b2",
        studentName: "B2",
        studentPhone: "9800000002",
        amount: 500,
        amountPaise: 50000,
        balanceRemaining: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: "2026-12-09T11:00:00Z",
        planName: "Monthly",
        seatCode: "B-01",
      },
    ];

    const branch1Closing = evaluateDailyClosing({
      payments,
      tenantId: "tenant-apex",
      date: "2026-12-09",
      denominations: { d500: 2, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
      allowedStudentIds: new Set(["stu-b1"]),
    });
    expect(branch1Closing.breakdown.systemCashPaise).toBe(100000);
    expect(branch1Closing.variancePaise).toBe(0);
    expect(branch1Closing.status).toBe("RECONCILED");
  });
});
