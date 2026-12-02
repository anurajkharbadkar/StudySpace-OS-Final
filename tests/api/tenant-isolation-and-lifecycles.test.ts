import { describe, it, expect, beforeEach } from "vitest";
import { resetDatabase, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { POST as pauseMembershipPost } from "@/app/api/memberships/pause/route";
import { POST as resumeMembershipPost } from "@/app/api/memberships/resume/route";
import { GET as getExpenses, POST as createExpense } from "@/app/api/expenses/route";
import { GET as getReports } from "@/app/api/reports/route";

describe("Sprint 4: Multi-Tenancy Isolation & Lifecycle Verification", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  describe("Multi-Tenant Isolation Engine", () => {
    it("strictly isolates database queries by tenantId", async () => {
      const db = await getDatabase();

      // Add a student belonging to Tenant B (Zenith)
      const zenithStudent = {
        id: "stu-zenith-1",
        tenantId: "tenant-zenith",
        studentCode: "ZNT-1001",
        fullName: "Rahul Zenith",
        phone: "+91 99999 11111",
        email: "rahul@zenith.com",
        status: "ACTIVE" as const,
        joinDate: "2026-10-01",
        activeMembership: {
          id: "mem-znt-1",
          planId: "plan-monthly",
          planName: "Monthly Pass",
          shiftId: "shift-morning",
          shiftName: "Morning Shift",
          seatId: "seat-1",
          seatCode: "S-001",
          startDate: "2026-10-01",
          endDate: "2026-10-31",
          fee: 1200,
          feePaise: 120000,
          paidAmount: 1200,
          paidAmountPaise: 120000,
          balanceDue: 0,
          balanceDuePaise: 0,
          status: "ACTIVE" as const,
        },
      };

      db.students.push(zenithStudent);
      await saveDatabase(db);

      // Query database scoped to Tenant A (Apex)
      const apexDb = await getTenantDatabase("tenant-apex");
      const foundInApex = apexDb.students.some((s) => s.id === "stu-zenith-1");
      expect(foundInApex).toBe(false);

      // Query database scoped to Tenant B (Zenith)
      const zenithDb = await getTenantDatabase("tenant-zenith");
      const foundInZenith = zenithDb.students.some((s) => s.id === "stu-zenith-1");
      expect(foundInZenith).toBe(true);
    });

    it("blocks cross-tenant operations with 403 Forbidden", async () => {
      const db = await getDatabase();
      const zenithStudent = {
        id: "stu-zenith-secure",
        tenantId: "tenant-zenith",
        studentCode: "ZNT-9999",
        fullName: "Target Student",
        phone: "+91 99999 22222",
        email: "target@zenith.com",
        status: "ACTIVE" as const,
        joinDate: "2026-10-01",
        activeMembership: {
          id: "mem-znt-secure",
          planId: "plan-monthly",
          planName: "Monthly Pass",
          shiftId: "shift-morning",
          shiftName: "Morning Shift",
          seatId: "seat-2",
          seatCode: "S-002",
          startDate: "2026-10-01",
          endDate: "2026-11-30",
          fee: 1200,
          paidAmount: 1200,
          balanceDue: 0,
          status: "ACTIVE" as const,
        },
      };

      db.students.push(zenithStudent);
      await saveDatabase(db);

      // Staff from Tenant A tries to pause student from Tenant B
      const unauthorizedRequest = new Request("http://localhost/api/memberships/pause", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex", // Actor is from Apex!
          "x-user-role": "RECEPTIONIST",
        },
        body: JSON.stringify({
          studentId: "stu-zenith-secure",
          reason: "Malicious attempt to pause competitor's student",
        }),
      });

      const response = await pauseMembershipPost(unauthorizedRequest);
      expect(response.status).toBe(403);
      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.error).toContain("Cross-tenant access is blocked");
    });
  });

  describe("Membership Pause & Resume Lifecycle", () => {
    it("successfully pauses an active membership and banks remaining validity", async () => {
      // Set student active membership endDate to future
      const dbInitial = await getDatabase();
      const s1 = dbInitial.students.find((s) => s.id === "stu-1");
      if (s1 && s1.activeMembership) {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 25);
        s1.activeMembership.endDate = futureDate.toISOString().split("T")[0];
        s1.activeMembership.status = "ACTIVE";
        await saveDatabase(dbInitial);
      }

      const req = new Request("http://localhost/api/memberships/pause", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          studentId: "stu-1",
          reason: "UPSC Prelims preparation study leave",
          expectedResumeDate: "2026-12-01",
        }),
      });

      const res = await pauseMembershipPost(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.remainingDays).toBeGreaterThan(0);

      // Verify DB state
      const db = await getDatabase();
      const student = db.students.find((s) => s.id === "stu-1");
      expect(student?.activeMembership?.status).toBe("PAUSED");

      // Verify audit trail logged
      const auditLog = db.auditLogs?.find((a) => a.action === "PAUSE" && a.entityId === student?.activeMembership?.id);
      expect(auditLog).toBeDefined();
    });

    it("resumes a paused membership and extends validity by banked days", async () => {
      // Set student active membership endDate to future
      const dbInitial = await getDatabase();
      const s1 = dbInitial.students.find((s) => s.id === "stu-1");
      if (s1 && s1.activeMembership) {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + 25);
        s1.activeMembership.endDate = futureDate.toISOString().split("T")[0];
        s1.activeMembership.status = "ACTIVE";
        await saveDatabase(dbInitial);
      }

      // First pause
      const pauseReq = new Request("http://localhost/api/memberships/pause", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
        },
        body: JSON.stringify({
          studentId: "stu-1",
          reason: "Leave",
        }),
      });
      await pauseMembershipPost(pauseReq);

      // Now resume
      const resumeReq = new Request("http://localhost/api/memberships/resume", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
        },
        body: JSON.stringify({
          studentId: "stu-1",
        }),
      });

      const res = await resumeMembershipPost(resumeReq);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.newEndDate).toBeDefined();

      const db = await getDatabase();
      const student = db.students.find((s) => s.id === "stu-1");
      expect(student?.activeMembership?.status).toBe("ACTIVE");
    });
  });

  describe("Operating Expenses API", () => {
    it("records operating expenses in integer minor units (paise)", async () => {
      const req = new Request("http://localhost/api/expenses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          category: "ELECTRICITY",
          amount: 5000.5,
          description: "October Power Bill",
          reference: "POW-1049",
        }),
      });

      const res = await createExpense(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.expense.amountPaise).toBe(500050); // Exact 500050 paise!

      // Fetch expenses list
      const getReq = new Request("http://localhost/api/expenses", {
        headers: { "x-tenant-id": "tenant-apex" },
      });
      const getRes = await getExpenses(getReq);
      const listData = await getRes.json();
      expect(listData.expenses.some((e: any) => e.reference === "POW-1049")).toBe(true);
    });
  });

  describe("Reports & CSV Data Export", () => {
    it("generates financial metrics and audit-ready CSV strings", async () => {
      const req = new Request("http://localhost/api/reports", {
        headers: { "x-tenant-id": "tenant-apex" },
      });

      const res = await getReports(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.success).toBe(true);
      expect(data.metrics.totalSeats).toBeGreaterThan(0);
      expect(data.metrics.totalCollectionsPaise).toBeGreaterThan(0);

      // Verify CSV export strings
      expect(data.csvExports.students).toContain("StudentCode,FullName,Phone");
      expect(data.csvExports.payments).toContain("ReceiptNo,Date,StudentName");
      expect(data.csvExports.attendance).toContain("Date,Time,StudentName");
    });
  });
});
