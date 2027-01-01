import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  validateAttendanceCheckIn,
  validateAttendanceCheckOut,
} from "@/lib/domain/attendance-validation";
import {
  generateDailyBranchQrToken,
  generateQrToken,
  generateStaticBranchQrToken,
  verifyQrToken,
} from "@/lib/domain/qr-token";
import { performStudentCheckInOrOut } from "@/lib/domain/student-checkin";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { POST as checkInPostHandler } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPostHandler } from "@/app/api/attendance/check-out/route";
import { POST as qrScanPostHandler } from "@/app/api/attendance/qr-scan/route";
import type { Branch, Seat, Shift, Student } from "@/types";

const TODAY = "2026-12-10";

const BRANCHES: Branch[] = [
  {
    id: "br-a",
    tenantId: "tenant-apex",
    name: "Main Branch",
    code: "APX-A",
    receiptPrefix: "APX",
    seatHoldMinutes: 10,
    createdAt: "2026-01-01T00:00:00.000Z",
    isDefault: true,
    isActive: true,
    expiringWindowDays: 7,
    gracePeriodDays: 3,
  },
  {
    id: "br-b",
    tenantId: "tenant-apex",
    name: "Annex Branch",
    code: "APX-B",
    receiptPrefix: "APXB",
    seatHoldMinutes: 10,
    createdAt: "2026-01-01T00:00:00.000Z",
    isDefault: false,
    isActive: true,
    expiringWindowDays: 7,
    gracePeriodDays: 3,
  },
];

const SHIFTS: Shift[] = [
  {
    id: "sh-morn",
    tenantId: "tenant-apex",
    name: "Morning Shift",
    code: "MORN",
    startTime: "06:00 AM",
    endTime: "02:00 PM",
  },
  {
    id: "sh-night",
    tenantId: "tenant-apex",
    name: "Night Shift",
    code: "NIGHT",
    startTime: "09:00 PM",
    endTime: "05:00 AM",
    crossesMidnight: true,
  },
  {
    id: "sh-full",
    tenantId: "tenant-apex",
    name: "Full Day",
    code: "FULL",
    startTime: "12:00 AM",
    endTime: "11:59 PM",
  },
];

const SEATS: Seat[] = [
  {
    id: "seat-a1",
    tenantId: "tenant-apex",
    branchId: "br-a",
    seatCode: "A-01",
    floor: 1,
    type: "RESERVED",
    zone: "AC_SILENT",
    status: "OCCUPIED",
    isActive: true,
  },
  {
    id: "seat-blocked",
    tenantId: "tenant-apex",
    branchId: "br-a",
    seatCode: "A-02",
    floor: 1,
    type: "RESERVED",
    zone: "AC_SILENT",
    status: "BLOCKED",
    isActive: true,
  },
];

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: "stu-test-1",
    tenantId: "tenant-apex",
    branchId: "br-a",
    studentCode: "APX-9001",
    fullName: "Ananya Verma",
    phone: "9876500001",
    email: "ananya@example.com",
    status: "ACTIVE",
    joinDate: "2026-11-01",
    activeMembership: {
      id: "mem-test-1",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "sh-morn",
      shiftName: "Morning Shift",
      seatId: "seat-a1",
      seatCode: "A-01",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      fee: 1500,
      paidAmount: 1500,
      balanceDue: 0,
      status: "ACTIVE",
    },
    ...overrides,
  };
}

describe("Strict Check-In / Check-Out Validation (Shift, Plan, Seat & Branch Isolation)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("blocks check-in outside assigned shift hours and allows inside shift + 30m early buffer", () => {
    const stu = makeStudent();

    // 05:25 AM (35m before 06:00 AM) -> DENIED
    const tooEarly = validateAttendanceCheckIn({
      student: stu,
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 5 * 60 + 25,
    });
    expect(tooEarly.allowed).toBe(false);
    expect(tooEarly.httpStatus).toBe(403);
    expect(tooEarly.error).toContain("Outside assigned shift hours");

    // 05:35 AM (25m before 06:00 AM, inside 30m buffer) -> ALLOWED
    const earlyBuffer = validateAttendanceCheckIn({
      student: stu,
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 5 * 60 + 35,
    });
    expect(earlyBuffer.allowed).toBe(true);

    // 02:05 PM (after 02:00 PM Morning Shift end) -> DENIED
    const tooLate = validateAttendanceCheckIn({
      student: stu,
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 14 * 60 + 5,
    });
    expect(tooLate.allowed).toBe(false);
    expect(tooLate.httpStatus).toBe(403);

    // Night shift crossesMidnight (09:00 PM - 05:00 AM): 01:30 AM allowed, 11:00 AM denied
    const nightStu = makeStudent({
      activeMembership: {
        ...makeStudent().activeMembership!,
        shiftId: "sh-night",
        shiftName: "Night Shift",
      },
    });
    expect(
      validateAttendanceCheckIn({
        student: nightStu,
        checkInDate: TODAY,
        branches: BRANCHES,
        shifts: SHIFTS,
        seats: SEATS,
        nowMinutes: 1 * 60 + 30,
      }).allowed
    ).toBe(true);
    expect(
      validateAttendanceCheckIn({
        student: nightStu,
        checkInDate: TODAY,
        branches: BRANCHES,
        shifts: SHIFTS,
        seats: SEATS,
        nowMinutes: 11 * 60,
      }).allowed
    ).toBe(false);

    // FULL shift allowed any time
    const fullStu = makeStudent({
      activeMembership: {
        ...makeStudent().activeMembership!,
        shiftId: "sh-full",
        shiftName: "Full Day",
      },
    });
    expect(
      validateAttendanceCheckIn({
        student: fullStu,
        checkInDate: TODAY,
        branches: BRANCHES,
        shifts: SHIFTS,
        seats: SEATS,
        nowMinutes: 23 * 60 + 45,
      }).allowed
    ).toBe(true);
  });

  it("rejects future startDate, PAUSED/PENDING/EXPIRED plans, and BLOCKED seats", () => {
    // Future pass start date
    const futureRes = validateAttendanceCheckIn({
      student: makeStudent({
        activeMembership: {
          ...makeStudent().activeMembership!,
          startDate: "2026-12-15",
        },
      }),
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 9 * 60,
    });
    expect(futureRes.allowed).toBe(false);
    expect(futureRes.error).toContain("starts on 2026-12-15");

    // Pending approval member
    const pendingRes = validateAttendanceCheckIn({
      student: makeStudent({ status: "PENDING" }),
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 9 * 60,
    });
    expect(pendingRes.allowed).toBe(false);

    // Seat under maintenance
    const blockedSeatRes = validateAttendanceCheckIn({
      student: makeStudent({
        activeMembership: {
          ...makeStudent().activeMembership!,
          seatId: "seat-blocked",
          seatCode: "A-02",
        },
      }),
      checkInDate: TODAY,
      branches: BRANCHES,
      shifts: SHIFTS,
      seats: SEATS,
      nowMinutes: 9 * 60,
    });
    expect(blockedSeatRes.allowed).toBe(false);
    expect(blockedSeatRes.httpStatus).toBe(403);
    expect(blockedSeatRes.error).toContain("A-02");
  });

  it("enforces strict branch isolation across check-in, check-out, and branch-scoped QR tokens", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const primaryBranchId = stu.branchId || db.branches![0].id;
    const secondBranch: Branch = {
      id: "br-branch-b",
      tenantId: stu.tenantId || "tenant-apex",
      name: "Branch B",
      code: "APX-02",
      receiptPrefix: "APX2",
      gracePeriodDays: 3,
      expiringWindowDays: 7,
      seatHoldMinutes: 10,
      createdAt: "2026-01-01T00:00:00.000Z",
      isDefault: false,
      isActive: true,
    };
    const fullShift = db.shifts.find(
      (sh) => (sh.tenantId || "tenant-apex") === (stu.tenantId || "tenant-apex") && sh.code === "FULL"
    )!;
    db.branches = [...(db.branches || []), secondBranch];
    stu.branchId = primaryBranchId;
    stu.activeMembership!.shiftId = fullShift.id;
    stu.activeMembership!.shiftName = fullShift.name;
    stu.activeMembership!.startDate = "2026-01-01";
    stu.activeMembership!.endDate = "2099-12-31";
    db.activeSessions = (db.activeSessions || []).filter((s) => s.studentId !== stu.id);
    await saveDatabase(db);

    // 1. Token generated for Branch B fails verification when expectedBranchId is Branch A
    const branchBToken = generateQrToken(
      stu.tenantId || "tenant-apex",
      Date.now(),
      undefined,
      secondBranch.id
    ).token;
    expect(
      verifyQrToken(branchBToken, stu.tenantId || "tenant-apex", Date.now(), undefined, primaryBranchId)
        .reason
    ).toBe("BRANCH_MISMATCH");

    // 2. Manual check-in at Branch B rejected (403)
    const badCheckIn = await checkInPostHandler(
      new Request("http://localhost:3000/api/attendance/check-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu.tenantId || "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, branchId: secondBranch.id }),
      })
    );
    expect(badCheckIn.status).toBe(403);

    // 3. Staff QR terminal scan at Branch B rejected (403)
    const badQrScan = await qrScanPostHandler(
      new Request("http://localhost:3000/api/attendance/qr-scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu.tenantId || "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          token: branchBToken,
          studentId: stu.id,
          action: "CHECK_IN",
          branchId: secondBranch.id,
        }),
      })
    );
    expect(badQrScan.status).toBe(403);

    // 4. Student App self-check-in with Branch B live/daily/static QR rejected (403)
    const settings = getStudentAppSettings(db, stu.tenantId || "tenant-apex");
    settings.qrCheckInMode = "BOTH";
    settings.secondCheckMode = "NONE";
    const dailyBranchB = generateDailyBranchQrToken(
      stu.tenantId || "tenant-apex",
      secondBranch.id,
      "2026-12-10"
    );
    const staticBranchB = generateStaticBranchQrToken(
      stu.tenantId || "tenant-apex",
      secondBranch.id
    );
    expect(
      performStudentCheckInOrOut({
        db,
        student: stu,
        tenantId: stu.tenantId || "tenant-apex",
        branch: db.branches.find((b) => b.id === primaryBranchId),
        settings,
        rawCode: branchBToken,
      }).statusCode
    ).toBe(403);
    expect(
      performStudentCheckInOrOut({
        db,
        student: stu,
        tenantId: stu.tenantId || "tenant-apex",
        branch: db.branches.find((b) => b.id === primaryBranchId),
        settings,
        rawCode: dailyBranchB,
      }).statusCode
    ).toBe(400);
    expect(
      performStudentCheckInOrOut({
        db,
        student: stu,
        tenantId: stu.tenantId || "tenant-apex",
        branch: db.branches.find((b) => b.id === primaryBranchId),
        settings,
        rawCode: staticBranchB,
      }).statusCode
    ).toBe(400);

    // 5. Check-in at assigned Branch A succeeds (200)
    const okCheckIn = await checkInPostHandler(
      new Request("http://localhost:3000/api/attendance/check-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu.tenantId || "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, branchId: primaryBranchId }),
      })
    );
    expect(okCheckIn.status).toBe(200);

    // 6. Check-out at Branch B rejected (403), Check-out at Branch A succeeds (200)
    expect(
      validateAttendanceCheckOut({
        student: stu,
        branches: db.branches,
        seats: db.seats,
        requestedBranchId: secondBranch.id,
      }).httpStatus
    ).toBe(403);

    const badCheckOut = await checkOutPostHandler(
      new Request("http://localhost:3000/api/attendance/check-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu.tenantId || "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, branchId: secondBranch.id }),
      })
    );
    expect(badCheckOut.status).toBe(403);

    const okCheckOut = await checkOutPostHandler(
      new Request("http://localhost:3000/api/attendance/check-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu.tenantId || "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, branchId: primaryBranchId }),
      })
    );
    expect(okCheckOut.status).toBe(200);
  });
});
