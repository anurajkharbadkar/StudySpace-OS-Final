import { describe, it, expect, beforeEach } from "vitest";
import { checkRateLimit, clearRateLimit } from "@/lib/domain/rate-limit";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { signSessionToken } from "@/lib/auth/session";
import { getSecurityContext, verifyActiveSession } from "@/lib/auth";
import { GET as staffGetHandler, PATCH as staffPatchHandler } from "@/app/api/staff/route";
import { POST as lifecycleCronHandler } from "@/app/api/cron/lifecycle/route";
import { getDatabase, saveDatabase, upsertIdempotencyRecord, findIdempotencyRecord } from "@/lib/db";
import { createTenantPrismaClient } from "@/lib/db/prisma-tenant";

describe("Foundation Hardening (F1, F6, F7, F8)", () => {
  beforeEach(() => {
    clearRateLimit();
  });

  it("enforces login rate limiting after 10 attempts in a 15-minute window", () => {
    const key = "login:127.0.0.1:owner@apexstudy.com";
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit(key, 10, 900_000, 1_000_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, 10, 900_000, 1_000_001);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("derives seat occupancy per shift from memberships rather than static seat.status", () => {
    const seat = { id: "seat-1", status: "AVAILABLE" as const, type: "RESERVED" as const };
    const farEnd = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    const soonEnd = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const students = [
      {
        id: "stu-1",
        fullName: "Aarav",
        activeMembership: {
          id: "mem-1",
          studentId: "stu-1",
          planId: "plan-1",
          planName: "Monthly",
          shiftId: "MORN",
          shiftName: "Morning",
          seatId: "seat-1",
          seatCode: "A1",
          startDate: "2026-12-01",
          endDate: farEnd,
          fee: 1000,
          paidAmount: 1000,
          balanceDue: 0,
          status: "ACTIVE" as const,
        },
      },
    ];

    expect(deriveSeatStatusForShift(seat, students, "MORN").status).toBe("OCCUPIED");
    expect(deriveSeatStatusForShift(seat, students, "EVEN").status).toBe("AVAILABLE");

    // Passes ending within 7 days (even while status is ACTIVE/PENDING) surface as EXPIRING on map
    const expiringStudents = [
      {
        ...students[0],
        activeMembership: {
          ...students[0].activeMembership,
          endDate: soonEnd,
          status: "PENDING" as const,
        },
      },
    ];
    expect(deriveSeatStatusForShift(seat, expiringStudents, "MORN").status).toBe("EXPIRING");

    const blockedSeat = { ...seat, status: "BLOCKED" as const };
    expect(deriveSeatStatusForShift(blockedSeat, students, "MORN").status).toBe("BLOCKED");
  });

  it("immediately invalidates existing signed session cookies when staff is revoked", async () => {
    const db = await getDatabase();
    const staffUser = (db.users ?? []).find((u) => u.tenantId === "tenant-apex" && u.role !== "OWNER");
    expect(staffUser).toBeDefined();
    if (!staffUser) return;

    const token = signSessionToken({
      userId: staffUser.id,
      tenantId: staffUser.tenantId,
      role: "FRONT_DESK_OPERATOR",
      userName: staffUser.fullName,
      tokenVersion: staffUser.tokenVersion ?? 0,
    });

    const cookieReq = new Request("http://localhost:3000/api/staff", {
      headers: { cookie: `studyspace_session=${encodeURIComponent(token)}` },
    });
    const ctxBefore = getSecurityContext(cookieReq);
    expect((await verifyActiveSession(ctxBefore)).active).toBe(true);

    // Owner revokes staff sessions
    const revokeReq = new Request("http://localhost:3000/api/staff", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": "tenant-apex",
        "x-user-role": "LIBRARY_OWNER",
      },
      body: JSON.stringify({ userId: staffUser.id, revokeSessions: true }),
    });
    const revokeRes = await staffPatchHandler(revokeReq);
    expect(revokeRes.status).toBe(200);

    const checkAfter = await verifyActiveSession(getSecurityContext(cookieReq));
    expect(checkAfter.active).toBe(false);
  });

  it("runs daily lifecycle cron to transition expiring/expired memberships and release seats", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.tenantId === "tenant-apex" && s.activeMembership);
    expect(stu).toBeDefined();
    if (!stu || !stu.activeMembership) return;

    stu.activeMembership.endDate = "2020-01-01";
    stu.activeMembership.status = "ACTIVE";
    await saveDatabase(db);

    const res = await lifecycleCronHandler(
      new Request("http://localhost:3000/api/cron/lifecycle", {
        method: "POST",
        headers: { "x-user-role": "PLATFORM_ADMIN" },
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { transitioned: number; seatsReleased: number };
    expect(body.transitioned).toBeGreaterThanOrEqual(1);
    expect(body.seatsReleased).toBeGreaterThanOrEqual(1);
  });

  it("reads per-branch gracePeriodDays in cron/lifecycle and preserves GRACE status before expiry release", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.tenantId === "tenant-apex" && s.activeMembership);
    expect(stu).toBeDefined();
    if (!stu || !stu.activeMembership) return;

    const branch = db.branches?.find(
      (b) => b.tenantId === "tenant-apex" && (b.id === stu.branchId || b.isDefault)
    );
    expect(branch).toBeDefined();
    if (!branch) return;

    const nowIst = new Date(Date.now() + 330 * 60_000);
    nowIst.setUTCDate(nowIst.getUTCDate() - 2);
    const twoDaysAgo = nowIst.toISOString().slice(0, 10);

    branch.gracePeriodDays = 5;
    stu.activeMembership.endDate = twoDaysAgo;
    stu.activeMembership.status = "ACTIVE";
    await saveDatabase(db);

    const res = await lifecycleCronHandler(
      new Request("http://localhost:3000/api/cron/lifecycle", {
        method: "POST",
        headers: { "x-user-role": "PLATFORM_ADMIN" },
      })
    );
    expect(res.status).toBe(200);

    const dbAfter = await getDatabase();
    const updatedStu = dbAfter.students.find((s) => s.id === stu.id);
    expect(updatedStu?.activeMembership?.status).toBe("GRACE");
  });

  it("prunes idempotency records per tenant so one busy tenant never evicts another tenant's keys", async () => {
    const db = await getDatabase();
    db.idempotencyRecords = [];
    upsertIdempotencyRecord(db, {
      tenantId: "tenant-zenith",
      scope: "PAYMENT",
      key: "zenith-keep-me",
      statusCode: 201,
      responseBody: { ok: true },
    });
    for (let i = 0; i < 505; i++) {
      upsertIdempotencyRecord(db, {
        tenantId: "tenant-apex",
        scope: "PAYMENT",
        key: `apex-${i}`,
        statusCode: 201,
        responseBody: { idx: i },
      });
    }
    const zenithHit = findIdempotencyRecord(db, "tenant-zenith", "PAYMENT", "zenith-keep-me");
    expect(zenithHit).toBeDefined();
  });

  it("exposes extended createTenantPrismaClient delegate models for newly scoped tenant entities", () => {
    const client = createTenantPrismaClient("tenant-apex");
    expect(typeof client.dailyBranchSummary.findMany).toBe("function");
    expect(typeof client.focusEvent.findMany).toBe("function");
    expect(typeof client.roomLayout.findMany).toBe("function");
    expect(typeof client.seatAssignment.findMany).toBe("function");
    expect(typeof client.pauseRecord.findMany).toBe("function");
    expect(typeof client.activeSession.findMany).toBe("function");
    expect(typeof client.tenantCounter.findMany).toBe("function");
  });
});
