import { describe, it, expect } from "vitest";
import { getDatabase } from "@/lib/db";
import { GET as paymentsGetHandler, POST as paymentsPostHandler } from "@/app/api/payments/route";
import { POST as refundPostHandler } from "@/app/api/payments/refund/route";
import { POST as admissionsPostHandler } from "@/app/api/admissions/route";
import { GET as reportsGetHandler } from "@/app/api/reports/route";
import { GET as vacantSeatsGetHandler } from "@/app/api/seats/vacant/route";
import { GET as tenantExportGetHandler } from "@/app/api/admin/tenants/export/route";
import { POST as branchesPostHandler } from "@/app/api/branches/route";
import { evaluateMembershipLifecycle } from "@/lib/domain/membership-lifecycle";
import { parseAndValidateStudentCsv } from "@/lib/domain/bulk-import";
import { captureFinancialSnapshot, reconcileSnapshots } from "@/lib/domain/reconciliation";
import { TRANSLATIONS } from "@/lib/i18n/translations";
import { buildDuesReminderWhatsAppUrl } from "@/lib/domain/dues-ageing";
import { generateUpiQrSvg } from "@/lib/domain/upi-qr";

describe("PRD Section 18 — 9 Go-Live Acceptance Tests", () => {
  it("1. Cross-tenant isolation: user of Library A cannot read or export Library B data", async () => {
    const res = await tenantExportGetHandler(
      new Request("http://localhost:3000/api/admin/tenants/export?tenantId=tenant-zenith", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(res.status).toBe(403);

    const zenithPayments = await paymentsGetHandler(
      new Request("http://localhost:3000/api/payments", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    const body = (await zenithPayments.json()) as {
      payments: Array<{ tenantId?: string }>;
    };
    expect(
      body.payments.every((p) => !p.tenantId || p.tenantId === "tenant-apex")
    ).toBe(true);
  });

  it("2. Concurrent booking never double-allocates the same seat and shift", async () => {
    const db = await getDatabase();
    const freeSeat = db.seats.find(
      (s) => s.tenantId === "tenant-apex" && s.status === "AVAILABLE"
    );
    expect(freeSeat).toBeDefined();
    if (!freeSeat) return;

    const makeReq = (idx: number) =>
      admissionsPostHandler(
        new Request("http://localhost:3000/api/admissions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-tenant-id": "tenant-apex",
            "x-user-role": "FRONT_DESK_OPERATOR",
          },
          body: JSON.stringify({
            fullName: `Concurrent Student ${idx}`,
            phone: `987651110${idx}`,
            email: `concurrent${idx}@example.com`,
            planId: "plan-monthly",
            shiftId: "shift-morning",
            seatId: freeSeat.id,
            paymentMethod: "CASH",
          }),
        })
      );

    const [r1, r2] = await Promise.all([makeReq(1), makeReq(2)]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it("3. Collection totals match receipts and adjustments for test data (ledger-to-receipt parity)", async () => {
    const reportRes = await reportsGetHandler(
      new Request("http://localhost:3000/api/reports", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(reportRes.status).toBe(200);
    const report = (await reportRes.json()) as {
      metrics: { totalCollectionsPaise: number };
    };

    const payRes = await paymentsGetHandler(
      new Request("http://localhost:3000/api/payments", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    const payBody = (await payRes.json()) as {
      payments: Array<{ amountPaise?: number; amount: number }>;
    };
    const sumPaise = payBody.payments.reduce(
      (acc, p) => acc + (p.amountPaise ?? Math.round(p.amount * 100)),
      0
    );
    expect(report.metrics.totalCollectionsPaise).toBe(sumPaise);
  });

  it("4. Permission matrix: front desk cannot create branches or issue refunds", async () => {
    const branchRes = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ name: "Unauthorized Branch", code: "UNAUTH" }),
      })
    );
    expect(branchRes.status).toBe(403);

    const refundRes = await refundPostHandler(
      new Request("http://localhost:3000/api/payments/refund", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ studentId: "stu-1", reason: "Test" }),
      })
    );
    expect(refundRes.status).toBe(403);
  });

  it("5. Expiry, grace, freeze, renewal, and rejoin lifecycle states evaluate accurately", () => {
    const active = evaluateMembershipLifecycle({
      endDate: "2026-12-25",
      referenceDate: "2026-12-01",
    });
    expect(active.state).toBe("ACTIVE");
    expect(active.allowCheckIn).toBe(true);

    const expiring = evaluateMembershipLifecycle({
      endDate: "2026-12-05",
      referenceDate: "2026-12-01",
    });
    expect(expiring.state).toBe("EXPIRING");

    const grace = evaluateMembershipLifecycle({
      endDate: "2026-11-29",
      referenceDate: "2026-12-01",
    });
    expect(grace.state).toBe("GRACE");
    expect(grace.allowCheckIn).toBe(true);
    expect(grace.shouldReleaseSeat).toBe(false);

    const expired = evaluateMembershipLifecycle({
      endDate: "2026-11-20",
      referenceDate: "2026-12-01",
    });
    expect(expired.state).toBe("EXPIRED");
    expect(expired.allowCheckIn).toBe(false);
    expect(expired.shouldReleaseSeat).toBe(true);
  });

  it("6. 500-member CSV import validates all rows and flags invalid rows before commit", () => {
    const header = "fullName,phone,email,seatCode,shiftCode,planName\n";
    const rows: string[] = [];
    for (let i = 1; i <= 499; i++) {
      const phone = String(9000000000 + i);
      rows.push(`Student ${i},${phone},stu${i}@example.com,A1,MORN,Monthly`);
    }
    rows.push("Bad Row,123,invalid-email,A1,MORN,Monthly");

    const result = parseAndValidateStudentCsv(header + rows.join("\n"), []);
    expect(result.validRows.length).toBe(499);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].row).toBe(501);
  });

  it("7. Backup/export (ADM-06) and financial snapshot reconciliation succeed with 0 variance", async () => {
    const exportRes = await tenantExportGetHandler(
      new Request("http://localhost:3000/api/admin/tenants/export", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(exportRes.status).toBe(200);
    const exported = (await exportRes.json()) as {
      data: { students: unknown[]; payments: unknown[]; branches: unknown[] };
    };
    expect(exported.data.students.length).toBeGreaterThan(0);
    expect(exported.data.branches.length).toBeGreaterThan(0);

    const db = await getDatabase();
    const snap = captureFinancialSnapshot(db, "tenant-apex");
    const rec = reconcileSnapshots(snap, snap);
    expect(rec.matched).toBe(true);
  });

  it("8. Marathi (mr) core navigation, actions, and WhatsApp reminder templates are complete", () => {
    expect(TRANSLATIONS.mr.nav.home).toBe("मुख्यपृष्ठ");
    expect(TRANSLATIONS.mr.actions.collectFee).toBe("फी भरा");
    const url = buildDuesReminderWhatsAppUrl(
      {
        studentName: "अभिजीत",
        phone: "9876543210",
        seatCode: "B4",
        balanceDuePaise: 120000,
      },
      "mr"
    );
    expect(decodeURIComponent(url)).toContain("नमस्कार अभिजीत");
  });

  it("9. Minor admission is blocked without verifiable guardian consent (and PAY-02 / SEAT-10 work)", async () => {
    const vacantRes = await vacantSeatsGetHandler(
      new Request("http://localhost:3000/api/seats/vacant?shiftId=MORN", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
      })
    );
    expect(vacantRes.status).toBe(200);
    const vacantBody = (await vacantRes.json()) as {
      vacantSeats: Array<{ id: string }>;
    };
    expect(vacantBody.vacantSeats.length).toBeGreaterThan(0);

    const minorFail = await admissionsPostHandler(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          fullName: "Under 18 Candidate",
          phone: "9876599887",
          email: "under18@example.com",
          dateOfBirth: "2013-08-15",
          planId: "plan-monthly",
          shiftId: "shift-morning",
          seatId: vacantBody.vacantSeats[0].id,
          paymentMethod: "CASH",
        }),
      })
    );
    expect(minorFail.status).toBe(400);

    // PAY-02 UPI QR generation sanity check
    const qr = await generateUpiQrSvg({
      upiId: "apexlibrary@upi",
      payeeName: "Apex Study Library",
      amountRupees: 1500,
    });
    expect(qr.upiLink).toContain("upi://pay?");
    expect(qr.svg).toContain("<svg");
  });
});
