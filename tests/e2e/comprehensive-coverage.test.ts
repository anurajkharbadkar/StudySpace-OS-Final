import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "@/lib/db";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import { buildUpiDeepLink, generateUpiQrSvg } from "@/lib/domain/upi-qr";
import {
  calculateAgeYears,
  createConsentRecord,
  isMinorFromDob,
  validateMinorGuardianConsent,
} from "@/lib/domain/dpdp";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as expensesGet, POST as expensesPost } from "@/app/api/expenses/route";
import { GET as reportsGet } from "@/app/api/reports/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as authMeGet } from "@/app/api/auth/me/route";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import type { Student } from "@/types";

function makeSessionCookie(role: "LIBRARY_OWNER" | "FRONT_DESK_OPERATOR" = "LIBRARY_OWNER") {
  const token = signSessionToken({
    userId: role === "LIBRARY_OWNER" ? "usr-apex-owner" : "usr-apex-recp",
    tenantId: "tenant-apex",
    role,
    userName: role === "LIBRARY_OWNER" ? "Apex Owner" : "Front Desk",
    tokenVersion: 0,
    defaultBranchId: "branch-apex-main",
    branchAccessMode: "MULTI_BRANCH",
  });
  return `${SESSION_COOKIE_NAME}=${token}`;
}

describe("Comprehensive Domain & API Coverage Gaps", () => {
  beforeEach(async () => {
    await resetDatabase();
  });
  describe("Dues Ageing Engine (paise precision)", () => {
    it("classifies overdue balances into 0-7d, 8-15d, 16-30d, and 30+d buckets", () => {
      const students: Student[] = [
        {
          id: "s1",
          studentCode: "APX-1",
          fullName: "A1",
          phone: "9999999901",
          email: "",
          status: "OVERDUE",
          joinDate: "2026-10-01",
          activeMembership: {
            id: "m1",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "se1",
            seatCode: "S-001",
            startDate: "2026-11-01",
            endDate: "2026-12-03",
            fee: 1000,
            paidAmount: 500,
            balanceDue: 500,
            balanceDuePaise: 50000,
            status: "OVERDUE",
          },
        },
        {
          id: "s2",
          studentCode: "APX-2",
          fullName: "A2",
          phone: "9999999902",
          email: "",
          status: "OVERDUE",
          joinDate: "2026-10-01",
          activeMembership: {
            id: "m2",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "se2",
            seatCode: "S-002",
            startDate: "2026-10-20",
            endDate: "2026-11-25",
            fee: 1000,
            paidAmount: 200,
            balanceDue: 800,
            balanceDuePaise: 80000,
            status: "OVERDUE",
          },
        },
        {
          id: "s3",
          studentCode: "APX-3",
          fullName: "A3",
          phone: "9999999903",
          email: "",
          status: "OVERDUE",
          joinDate: "2026-10-01",
          activeMembership: {
            id: "m3",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "se3",
            seatCode: "S-003",
            startDate: "2026-10-10",
            endDate: "2026-11-15",
            fee: 1000,
            paidAmount: 0,
            balanceDue: 1000,
            balanceDuePaise: 100000,
            status: "OVERDUE",
          },
        },
        {
          id: "s4",
          studentCode: "APX-4",
          fullName: "A4",
          phone: "9999999904",
          email: "",
          status: "OVERDUE",
          joinDate: "2026-09-01",
          activeMembership: {
            id: "m4",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "se4",
            seatCode: "S-004",
            startDate: "2026-09-01",
            endDate: "2026-10-15",
            fee: 1200,
            paidAmount: 0,
            balanceDue: 1200,
            balanceDuePaise: 120000,
            status: "OVERDUE",
          },
        },
      ];

      const summary = computeDuesAgeing(students, "2026-12-06");
      expect(summary.totalDuesPaise).toBe(350000);
      expect(summary.buckets["0-7d"].count).toBe(1);
      expect(summary.buckets["8-15d"].count).toBe(1);
      expect(summary.buckets["16-30d"].count).toBe(1);
      expect(summary.buckets["30+d"].count).toBe(1);
    });
  });

  describe("UPI Payment Deep-Link & QR SVG", () => {
    it("generates valid upi://pay deep link and SVG markup", async () => {
      const link = buildUpiDeepLink({
        upiId: "apex@icici",
        payeeName: "Apex Study Library",
        amountRupees: 1500,
        receiptRef: "APX-2026-001",
      });
      expect(link).toContain("upi://pay?");
      expect(link).toContain("pa=apex%40icici");
      expect(link).toContain("am=1500.00");
      expect(link).toContain("cu=INR");
      expect(link).toContain("tr=APX-2026-001");

      const qr = await generateUpiQrSvg({
        upiId: "apex@icici",
        payeeName: "Apex Study Library",
        amountRupees: 1500,
      });
      expect(qr.svg).toContain("<svg");
    });
  });

  describe("DPDP Minor & Consent Compliance", () => {
    it("calculates age accurately and requires guardian consent for under-18 students", () => {
      expect(calculateAgeYears("2010-06-01", "2026-12-06")).toBe(16);
      expect(isMinorFromDob("2010-06-01", "2026-12-06")).toBe(true);
      expect(isMinorFromDob("2000-01-01", "2026-12-06")).toBe(false);

      const missingGuardian = validateMinorGuardianConsent({
        dateOfBirth: "2012-05-10",
      });
      expect(missingGuardian.valid).toBe(false);
      expect(missingGuardian.isMinor).toBe(true);

      const validMinor = validateMinorGuardianConsent({
        dateOfBirth: "2012-05-10",
        guardianName: "Rajesh Sharma",
        guardianPhone: "9876543210",
        guardianConsentGiven: true,
      });
      expect(validMinor.valid).toBe(true);

      const rec = createConsentRecord({
        tenantId: "tenant-apex",
        studentId: "stu-1",
        purpose: "GUARDIAN_CONSENT",
        givenBy: "Rajesh Sharma",
        isGuardian: true,
        guardianPhone: "9876543210",
      });
      expect(rec.purpose).toBe("GUARDIAN_CONSENT");
      expect(rec.isGuardian).toBe(true);
    });
  });

  describe("API Health, Auth Session, Expenses & Financial Reports", () => {
    it("GET /api/health returns database & memory diagnostics", async () => {
      const res = await healthGet();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("ok");
      expect(body.database.status).toBe("connected");
      expect(typeof body.memory.rssMb).toBe("number");
    });

    it("POST /api/auth/logout clears session cookie and GET /api/auth/me rejects tampered session", async () => {
      const unauthRes = await authMeGet(
        new Request("http://localhost/api/auth/me", {
          headers: { Cookie: `${SESSION_COOKIE_NAME}=invalid.token.signature` },
        })
      );
      expect(unauthRes.status).toBe(401);

      const logoutRes = await logoutPost();
      expect(logoutRes.status).toBe(200);
      const setCookie = logoutRes.headers.get("set-cookie") || "";
      expect(setCookie).toContain(SESSION_COOKIE_NAME);
    });

    it("GET & POST /api/expenses records tenant expense in integer paise and validates inputs", async () => {
      const cookie = makeSessionCookie("LIBRARY_OWNER");
      const badRes = await expensesPost(
        new Request("http://localhost/api/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookie },
          body: JSON.stringify({
            category: "INVALID_CAT",
            amount: -100,
            description: "Bad",
          }),
        })
      );
      expect(badRes.status).toBe(400);

      const createRes = await expensesPost(
        new Request("http://localhost/api/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookie },
          body: JSON.stringify({
            category: "ELECTRICITY",
            amount: 2450,
            description: "December electricity bill",
            date: "2026-12-06",
          }),
        })
      );
      expect(createRes.status).toBe(200);
      const created = await createRes.json();
      expect(created.expense.amountPaise).toBe(245000);

      const listRes = await expensesGet(
        new Request("http://localhost/api/expenses", {
          headers: { Cookie: cookie },
        })
      );
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();
      expect(listBody.expenses.length).toBeGreaterThan(0);
    });

    it("GET /api/reports enforces RBAC and returns collections, expenses, occupancy, and ageing", async () => {
      const unauth = await reportsGet(
        new Request("http://localhost/api/reports", {
          headers: { Cookie: `${SESSION_COOKIE_NAME}=invalid.token.signature` },
        })
      );
      expect(unauth.status).toBe(401);

      const forbidden = await reportsGet(
        new Request("http://localhost/api/reports", {
          headers: {
            "x-tenant-id": "tenant-apex",
            "x-user-role": "FRONT_DESK_OPERATOR",
            "x-user-id": "usr-apex-recp",
          },
        })
      );
      expect(forbidden.status).toBe(403);

      const okRes = await reportsGet(
        new Request("http://localhost/api/reports", {
          headers: {
            "x-tenant-id": "tenant-apex",
            "x-user-role": "LIBRARY_OWNER",
            "x-user-id": "usr-apex-owner",
          },
        })
      );
      expect(okRes.status).toBe(200);
      const body = await okRes.json();
      expect(body.success).toBe(true);
      expect(typeof body.metrics.totalCollectionsPaise).toBe("number");
      expect(typeof body.metrics.occupancyRate).toBe("number");
      expect(body.duesAgeing).toBeDefined();
    });
  });
});
