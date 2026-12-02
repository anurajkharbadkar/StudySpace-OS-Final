import { describe, it, expect, beforeEach } from "vitest";
import {
  getSecurityContext,
  assertTenantIsolation,
  isValidUserRole,
  normalizeCanonicalRole,
  requireRole,
  isBlindClosingRole,
  canViewExpectedCash,
  canViewFinancialReports,
  canIssueRefund,
} from "@/lib/auth";
import {
  resetDatabase,
  getDatabase,
  saveDatabase,
  getTenantDatabase,
  logAuditEvent,
  extractIdempotencyKey,
  findIdempotencyRecord,
  upsertIdempotencyRecord,
  normalizeDatabaseRecord,
} from "@/lib/db";

describe("Governance, RBAC & Persistence Contracts (auth.ts + db.ts)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe("RBAC Role Normalization & Fail-Closed Auth", () => {
    it("recognizes all canonical and legacy roles and maps aliases cleanly", () => {
      expect(isValidUserRole("PLATFORM_ADMIN")).toBe(true);
      expect(isValidUserRole("LIBRARY_OWNER")).toBe(true);
      expect(isValidUserRole("LIBRARY_MANAGER")).toBe(true);
      expect(isValidUserRole("FRONT_DESK_OPERATOR")).toBe(true);
      expect(isValidUserRole("OWNER")).toBe(true);
      expect(isValidUserRole("RECEPTIONIST")).toBe(true);
      expect(isValidUserRole("SUPERUSER")).toBe(false);
      expect(isValidUserRole("")).toBe(false);

      expect(normalizeCanonicalRole("OWNER")).toBe("LIBRARY_OWNER");
      expect(normalizeCanonicalRole("LIBRARY_OWNER")).toBe("LIBRARY_OWNER");
      expect(normalizeCanonicalRole("RECEPTIONIST")).toBe("FRONT_DESK_OPERATOR");
      expect(normalizeCanonicalRole("FRONT_DESK_OPERATOR")).toBe("FRONT_DESK_OPERATOR");
      expect(normalizeCanonicalRole("LIBRARY_MANAGER")).toBe("LIBRARY_MANAGER");
      expect(normalizeCanonicalRole("PLATFORM_ADMIN")).toBe("PLATFORM_ADMIN");
    });

    it("preserves absent/empty x-user-role default as OWNER for backward compatibility", () => {
      const noReqCtx = getSecurityContext();
      expect(noReqCtx.role).toBe("OWNER");
      expect(noReqCtx.canonicalRole).toBe("LIBRARY_OWNER");
      expect(noReqCtx.isAuthorized).toBe(true);
      expect(noReqCtx.isOwnerOrAdmin).toBe(true);

      const reqWithoutRole = new Request("http://localhost/api/test", {
        headers: { "x-tenant-id": "tenant-apex" },
      });
      const ctx = getSecurityContext(reqWithoutRole);
      expect(ctx.role).toBe("OWNER");
      expect(ctx.canonicalRole).toBe("LIBRARY_OWNER");
      expect(ctx.isAuthorized).toBe(true);

      const reqEmptyRole = new Request("http://localhost/api/test", {
        headers: { "x-user-role": "   " },
      });
      const ctxEmpty = getSecurityContext(reqEmptyRole);
      expect(ctxEmpty.role).toBe("OWNER");
      expect(ctxEmpty.isAuthorized).toBe(true);
    });

    it("fails closed when x-user-role is explicitly invalid", () => {
      const req = new Request("http://localhost/api/test", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "HACKER_ADMIN",
        },
      });
      const ctx = getSecurityContext(req);
      expect(ctx.isAuthorized).toBe(false);
      expect(ctx.isOwnerOrAdmin).toBe(false);
      expect(ctx.authError).toContain("HACKER_ADMIN");

      const iso = assertTenantIsolation(req, "tenant-apex");
      expect(iso.authorized).toBe(false);
      expect(iso.error).toContain("HACKER_ADMIN");

      const roleCheck = requireRole(ctx, ["OWNER", "RECEPTIONIST"]);
      expect(roleCheck.authorized).toBe(false);
      expect(roleCheck.status).toBe(403);
    });

    it("enforces requireRole across canonical and legacy equivalents", () => {
      const ownerReq = new Request("http://localhost/api/test", {
        headers: { "x-user-role": "LIBRARY_OWNER" },
      });
      const ownerCtx = getSecurityContext(ownerReq);
      expect(requireRole(ownerCtx, ["OWNER"]).authorized).toBe(true);

      const frontDeskReq = new Request("http://localhost/api/test", {
        headers: { "x-user-role": "FRONT_DESK_OPERATOR" },
      });
      const frontDeskCtx = getSecurityContext(frontDeskReq);
      expect(requireRole(frontDeskCtx, ["RECEPTIONIST"]).authorized).toBe(true);
      const denied = requireRole(frontDeskCtx, ["LIBRARY_OWNER", "LIBRARY_MANAGER"]);
      expect(denied.authorized).toBe(false);
      expect(denied.status).toBe(403);
    });

    it("evaluates blind-closing, expected cash, financial report, and refund permissions", () => {
      expect(isBlindClosingRole("RECEPTIONIST")).toBe(true);
      expect(isBlindClosingRole("FRONT_DESK_OPERATOR")).toBe(true);
      expect(isBlindClosingRole("LIBRARY_MANAGER")).toBe(false);
      expect(isBlindClosingRole("OWNER")).toBe(false);

      expect(canViewExpectedCash("RECEPTIONIST")).toBe(false);
      expect(canViewExpectedCash("FRONT_DESK_OPERATOR")).toBe(false);
      expect(canViewExpectedCash("LIBRARY_MANAGER")).toBe(true);
      expect(canViewExpectedCash("LIBRARY_OWNER")).toBe(true);

      expect(canViewFinancialReports("RECEPTIONIST")).toBe(false);
      expect(canViewFinancialReports("FRONT_DESK_OPERATOR")).toBe(false);
      expect(canViewFinancialReports("LIBRARY_MANAGER")).toBe(true);
      expect(canViewFinancialReports("OWNER")).toBe(true);
      expect(canViewFinancialReports("PLATFORM_ADMIN")).toBe(true);

      expect(canIssueRefund("RECEPTIONIST")).toBe(false);
      expect(canIssueRefund("FRONT_DESK_OPERATOR")).toBe(false);
      expect(canIssueRefund("LIBRARY_MANAGER")).toBe(true);
      expect(canIssueRefund("LIBRARY_OWNER")).toBe(true);
    });
  });

  describe("Tenant Orphan Filtering, Audit Diffs & Idempotency", () => {
    it("preserves INITIAL_STUDENTS memberships while excluding orphaned memberships and sessions", async () => {
      const db = await getDatabase();

      // Inject an orphaned membership and orphaned activeSession
      db.memberships.push({
        id: "mem-orphan-999",
        planId: "plan-monthly",
        planName: "Monthly Pass",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        seatId: "seat-1",
        seatCode: "S-001",
        startDate: "2026-10-01",
        endDate: "2026-10-31",
        fee: 1200,
        paidAmount: 1200,
        balanceDue: 0,
        status: "ACTIVE",
        studentId: "stu-nonexistent-tenant-b",
      });
      db.activeSessions.push({
        studentId: "stu-nonexistent-tenant-b",
        studentName: "Ghost Student",
        seatCode: "S-001",
        shiftName: "Morning Shift",
        checkInTime: "08:00 AM",
        date: "2026-10-13",
      });
      await saveDatabase(db);

      const apexDb = await getTenantDatabase("tenant-apex");
      // Initial seed memberships for tenant-apex students (even without studentId on activeMembership) stay intact
      expect(apexDb.students.length).toBeGreaterThanOrEqual(10);
      expect(apexDb.memberships.length).toBeGreaterThanOrEqual(10);
      // Orphans must NOT leak into tenant-apex or tenant-zenith
      expect(apexDb.memberships.some((m) => m.id === "mem-orphan-999")).toBe(false);
      expect(
        apexDb.activeSessions.some((s) => s.studentId === "stu-nonexistent-tenant-b")
      ).toBe(false);

      const zenithDb = await getTenantDatabase("tenant-zenith");
      expect(zenithDb.memberships.some((m) => m.id === "mem-orphan-999")).toBe(false);
      expect(
        zenithDb.activeSessions.some((s) => s.studentId === "stu-nonexistent-tenant-b")
      ).toBe(false);
    });

    it("persists AuditLog beforeState, afterState, and reason cleanly", async () => {
      const created = await logAuditEvent({
        tenantId: "tenant-apex",
        actorId: "usr-apex-owner",
        actorName: "Anuraj (Owner)",
        actorRole: "LIBRARY_OWNER",
        action: "DAILY_CLOSING_COMMITTED",
        entityType: "DAILY_CLOSING",
        entityId: "dc-2026-10-13",
        details: "End-of-day cash drawer closed with variance",
        beforeState: { status: "OPEN" },
        afterState: { status: "VARIANCE_FLAGGED", variancePaise: -5000 },
        reason: "Short by Rs 50 due to coin change error",
      });

      expect(created.id).toMatch(/^aud-/);
      const db = await getDatabase();
      const persisted = db.auditLogs?.find((a) => a.id === created.id);
      expect(persisted).toBeDefined();
      expect(persisted?.beforeState).toEqual({ status: "OPEN" });
      expect(persisted?.afterState).toEqual({
        status: "VARIANCE_FLAGGED",
        variancePaise: -5000,
      });
      expect(persisted?.reason).toBe("Short by Rs 50 due to coin change error");
    });

    it("extracts, stores, retrieves, and expires idempotency records per tenant and scope", async () => {
      const reqHeader = new Request("http://localhost/api/daily-closing", {
        method: "POST",
        headers: { "idempotency-key": "  key-header-1  " },
      });
      expect(extractIdempotencyKey(reqHeader)).toBe("key-header-1");

      const reqBodyFallback = new Request("http://localhost/api/daily-closing", {
        method: "POST",
      });
      expect(
        extractIdempotencyKey(reqBodyFallback, { idempotencyKey: "key-body-2" })
      ).toBe("key-body-2");
      expect(extractIdempotencyKey(reqBodyFallback, {})).toBeNull();

      const db = await getDatabase();
      const t0 = Date.UTC(2026, 9, 13, 10, 0, 0);
      upsertIdempotencyRecord(db, {
        key: "idem-close-1",
        tenantId: "tenant-apex",
        scope: "DAILY_CLOSING",
        statusCode: 201,
        responseBody: { success: true, id: "dc-1" },
        nowMs: t0,
        ttlMs: 60_000,
      });

      await saveDatabase(db);
      const reloaded = await getDatabase();

      // Found within TTL for same tenant + scope
      const hit = findIdempotencyRecord(
        reloaded,
        "tenant-apex",
        "DAILY_CLOSING",
        "idem-close-1",
        t0 + 30_000
      );
      expect(hit?.statusCode).toBe(201);
      expect(hit?.responseBody).toEqual({ success: true, id: "dc-1" });

      // Tenant isolation & scope isolation
      expect(
        findIdempotencyRecord(
          reloaded,
          "tenant-zenith",
          "DAILY_CLOSING",
          "idem-close-1",
          t0 + 30_000
        )
      ).toBeUndefined();
      expect(
        findIdempotencyRecord(
          reloaded,
          "tenant-apex",
          "QR_SCAN",
          "idem-close-1",
          t0 + 30_000
        )
      ).toBeUndefined();

      // Expired after TTL
      expect(
        findIdempotencyRecord(
          reloaded,
          "tenant-apex",
          "DAILY_CLOSING",
          "idem-close-1",
          t0 + 60_001
        )
      ).toBeUndefined();
    });

    it("preserves Sprint 2 DailyClosing and PaymentTransaction fields through normalizeDatabaseRecord", () => {
      const normalized = normalizeDatabaseRecord({
        dailyClosings: [
          {
            id: "dc-s2",
            tenantId: "tenant-apex",
            date: "2026-10-13",
            systemCash: 1000,
            systemCashPaise: 100000,
            countedCash: 1000,
            countedCashPaise: 100000,
            variance: 0,
            variancePaise: 0,
            denominations: { d500: 2, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
            cashAdmissionsPaise: 100000,
            cashDuesPaise: 0,
            cashRefundsPaise: 0,
            closedBy: "Anuraj",
            closedByUserId: "usr-1",
            closedByRole: "LIBRARY_OWNER",
            timestamp: "09:00 PM",
            idempotencyKey: "idem-dc-s2",
            status: "RECONCILED",
          },
        ],
      });

      expect(normalized.dailyClosings[0].denominations?.d500).toBe(2);
      expect(normalized.dailyClosings[0].cashAdmissionsPaise).toBe(100000);
      expect(normalized.dailyClosings[0].closedByRole).toBe("LIBRARY_OWNER");
      expect(normalized.dailyClosings[0].idempotencyKey).toBe("idem-dc-s2");
    });
  });
});
