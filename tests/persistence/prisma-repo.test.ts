import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialDatabase } from "@/lib/db";
import {
  loadDatabaseFromPrisma,
  resetPrismaRepoBaselineForTest,
  saveDatabaseToPrisma,
  setPrismaClientForTest,
} from "@/lib/db/prisma-repo";

const mockCalls: string[] = [];

function makeTableDelegate(name: string, rows: unknown[] = []) {
  return {
    findMany: vi.fn(async () => rows),
    createMany: vi.fn(async (args: { data: Array<{ id: string }> }) => {
      mockCalls.push(`${name}.createMany:${args.data.length}`);
      return { count: args.data.length };
    }),
    upsert: vi.fn(async (args: { where: { id: string } }) => {
      mockCalls.push(`${name}.upsert:${args.where.id}`);
      return args.where;
    }),
    deleteMany: vi.fn(async (args: { where: { id: { in: string[] } } }) => {
      mockCalls.push(`${name}.deleteMany:${args.where.id.in.join(",")}`);
      return { count: args.where.id.in.length };
    }),
  };
}

let currentTables: Record<string, ReturnType<typeof makeTableDelegate>> = {};

const mockPrismaClient = new Proxy(
  {
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<void>) => {
      await fn(currentTables);
    }),
  },
  {
    get(target, prop: string) {
      if (prop in target) {
        return target[prop as keyof typeof target];
      }
      return currentTables[prop];
    },
  }
);

function initEmptyTables(overrides: Record<string, unknown[]> = {}) {
  const names = [
    "tenant",
    "user",
    "branch",
    "shift",
    "plan",
    "seat",
    "roomLayout",
    "student",
    "membership",
    "payment",
    "attendance",
    "expense",
    "dailyClosing",
    "locker",
    "waitlistEntry",
    "consentRecord",
    "auditLog",
    "idempotencyRecord",
    "leadRequest",
    "tenantCounter",
    "seatAssignment",
    "pauseRecord",
    "activeSession",
  ];
  currentTables = {};
  for (const n of names) {
    currentTables[n] = makeTableDelegate(n, overrides[n] ?? []);
  }
}

describe("prisma-repo normalized PostgreSQL persistence", () => {
  beforeEach(() => {
    mockCalls.length = 0;
    resetPrismaRepoBaselineForTest();
    initEmptyTables();
    setPrismaClientForTest(mockPrismaClient as never);
  });

  afterEach(() => {
    setPrismaClientForTest(null);
  });

  it("returns null when both Tenant and User tables are empty", async () => {
    const loaded = await loadDatabaseFromPrisma();
    expect(loaded).toBeNull();
  });

  it("hydrates normalized domain objects including counters, layouts, memberships, and rupees", async () => {
    const now = new Date("2026-12-05T10:00:00.000Z");
    initEmptyTables({
      tenant: [
        {
          id: "tenant-apex",
          name: "Apex Study Library",
          slug: "tenant-apex",
          code: "APX",
          address: "Main Road",
          phone: "9876543210",
          email: "owner@apex.in",
          status: "ACTIVE",
          subscriptionPlan: "PRO",
          timezone: "Asia/Kolkata",
          receiptPrefix: "APX",
          ownerPinHash: null,
          trialEndsAt: null,
          activeSubscription: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      user: [
        {
          id: "user-admin",
          tenantId: "platform",
          defaultBranchId: null,
          email: "admin@studyspaceos.com",
          phone: "",
          name: "Platform Admin",
          passwordHash: "hash",
          role: "PLATFORM_ADMIN",
          branchAccessMode: "MULTI_BRANCH",
          permissionOverridesJson: "{}",
          isActive: true,
          tokenVersion: 0,
          createdAt: now,
          updatedAt: now,
        },
      ],
      plan: [
        {
          id: "plan-monthly",
          tenantId: "tenant-apex",
          branchId: null,
          name: "Monthly Pass",
          durationDays: 30,
          basePricePaise: 150000,
          savePercent: null,
          popular: true,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      shift: [
        {
          id: "shift-morn",
          tenantId: "tenant-apex",
          branchId: null,
          code: "MORN",
          name: "Morning",
          startTime: "06:00 AM",
          endTime: "02:00 PM",
          crossesMidnight: false,
          createdAt: now,
          updatedAt: now,
        },
      ],
      seat: [
        {
          id: "seat-1",
          tenantId: "tenant-apex",
          branchId: null,
          roomId: "room-1",
          seatCode: "S-001",
          floor: 1,
          zone: "AC_SILENT",
          rowIndex: 0,
          colIndex: 0,
          rowLabel: "A",
          type: "DEDICATED",
          status: "OCCUPIED",
          currentStudentId: "stu-1",
          currentStudentName: "Aarav",
          currentStudentPhone: "9999999999",
          currentShiftId: "shift-morn",
          expiryDate: "2026-12-30",
          balanceDuePaise: 50000,
          blockedReason: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      student: [
        {
          id: "stu-1",
          tenantId: "tenant-apex",
          branchId: null,
          studentCode: "APX-1001",
          fullName: "Aarav Sharma",
          phone: "9999999999",
          email: "aarav@example.com",
          avatarUrl: null,
          status: "OVERDUE",
          kycDocType: "Aadhaar Card",
          emergencyContact: "",
          dateOfBirth: null,
          gender: null,
          address: "",
          examTarget: "UPSC",
          guardianName: null,
          guardianPhone: null,
          isMinor: false,
          notes: "",
          depositPaise: 20000,
          activeMembershipJson: JSON.stringify({
            id: "mem-1",
            planId: "plan-monthly",
            planName: "Monthly Pass",
            shiftId: "shift-morn",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2026-11-01",
            endDate: "2026-11-30",
            fee: 1500,
            feePaise: 150000,
            paidAmount: 1000,
            paidAmountPaise: 100000,
            balanceDue: 500,
            balanceDuePaise: 50000,
            status: "OVERDUE",
            studentId: "stu-1",
            studentName: "Aarav Sharma",
          }),
          pastMembershipsJson: "[]",
          isActive: true,
          joinDate: "2026-11-01",
          createdAt: now,
          updatedAt: now,
        },
      ],
      membership: [
        {
          id: "mem-1",
          tenantId: "tenant-apex",
          branchId: null,
          studentId: "stu-1",
          planId: "plan-monthly",
          shiftId: "shift-morn",
          seatId: "seat-1",
          startDate: "2026-11-01",
          endDate: "2026-11-30",
          feePaise: 150000,
          depositPaise: 0,
          paidAmountPaise: 100000,
          balanceDuePaise: 50000,
          status: "EXPIRED",
          pauseReason: null,
          pausedAt: null,
          createdAt: now,
          updatedAt: now,
        },
      ],
      tenantCounter: [
        {
          id: "REC:tenant-apex:APX:2026",
          tenantId: "tenant-apex",
          counterType: "RECEIPT",
          counterKey: "APX:2026",
          value: 42,
        },
      ],
    });

    const db = await loadDatabaseFromPrisma();
    expect(db).not.toBeNull();
    expect(db!.tenants).toHaveLength(1);
    expect(db!.plans[0].basePrice).toBe(1500);
    expect(db!.seats[0].balanceDue).toBe(500);
    expect(db!.students[0].deposit).toBe(200);
    expect(db!.memberships[0]).toMatchObject({
      id: "mem-1",
      status: "OVERDUE",
      balanceDue: 500,
      seatCode: "S-001",
    });
    expect(db!.counters?.receipts["APX:2026"]).toBe(42);
  });

  it("writes only dirty rows and deletes children before parents inside $transaction", async () => {
    const initial = createInitialDatabase();
    await saveDatabaseToPrisma(initial);

    // Clear recorded mock calls, then reload/reuse baseline by saving identical state -> zero DB writes
    mockCalls.length = 0;
    await saveDatabaseToPrisma(initial);
    expect(mockCalls).toHaveLength(0);

    // Mutate only one student name and delete one membership/student
    const mutated = structuredClone(initial);
    const firstStudent = mutated.students[0];
    const removedStudent = mutated.students.pop()!;
    firstStudent.fullName = "Updated Student Name";
    mutated.payments = mutated.payments.filter(
      (p) => p.studentId !== removedStudent.id
    );
    mutated.memberships = mutated.memberships.filter(
      (m) => (m as { studentId?: string }).studentId !== removedStudent.id
    );
    mutated.attendance = mutated.attendance.filter(
      (a) => a.studentId !== removedStudent.id
    );
    mutated.attendances = mutated.attendance;

    mockCalls.length = 0;
    await saveDatabaseToPrisma(mutated);

    expect(mockCalls).toContain(`student.upsert:${firstStudent.id}`);
    expect(mockCalls).toContain(`student.deleteMany:${removedStudent.id}`);
    // Unchanged tables like plan/shift should not be rewritten
    expect(mockCalls.some((c) => c.startsWith("plan.upsert"))).toBe(false);

    // Verify child deletes come before parent deletes
    const studentDelIdx = mockCalls.findIndex((c) =>
      c.startsWith("student.deleteMany")
    );
    const membershipDelIdx = mockCalls.findIndex((c) =>
      c.startsWith("membership.deleteMany")
    );
    if (membershipDelIdx !== -1) {
      expect(membershipDelIdx).toBeLessThan(studentDelIdx);
    }
  });

  it("uses batch createMany for new rows when baseline is confirmed empty", async () => {
    const empty = await loadDatabaseFromPrisma();
    expect(empty).toBeNull();

    const initial = createInitialDatabase();
    mockCalls.length = 0;
    await saveDatabaseToPrisma(initial);

    expect(mockCalls.some((c) => c.startsWith("seat.createMany:"))).toBe(true);
    expect(mockCalls.some((c) => c.startsWith("seat.upsert:"))).toBe(false);
  });
});
