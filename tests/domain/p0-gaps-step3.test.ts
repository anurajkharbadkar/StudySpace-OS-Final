import { describe, it, expect } from "vitest";
import { POST as admissionsPostHandler } from "@/app/api/admissions/route";
import { POST as settingsPostHandler } from "@/app/api/settings/route";
import {
  GET as privacyGetHandler,
  PATCH as privacyPatchHandler,
  DELETE as privacyDeleteHandler,
} from "@/app/api/students/privacy/route";
import { computeDuesAgeing, buildDuesReminderWhatsAppUrl } from "@/lib/domain/dues-ageing";
import { TRANSLATIONS, formatInr } from "@/lib/i18n/translations";
import { getDatabase } from "@/lib/db";

describe("Step 3 P0 Gaps: DPDP Minor Consent, Custom Shifts, i18n, Dues Ageing, STU-10", () => {
  it("blocks minor admission without guardian consent and records ConsentRecord when provided (MEM-06, MEM-07)", async () => {
    const db = await getDatabase();
    const freeSeat = db.seats.find(
      (s) => s.tenantId === "tenant-apex" && s.status === "AVAILABLE"
    );
    expect(freeSeat).toBeDefined();
    if (!freeSeat) return;

    const minorWithoutGuardian = await admissionsPostHandler(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          fullName: "Minor Aspirant",
          phone: "9876500111",
          email: "minor1@example.com",
          dateOfBirth: "2012-05-10",
          planId: "plan-monthly",
          shiftId: "shift-morning",
          seatId: freeSeat.id,
          paymentMethod: "CASH",
        }),
      })
    );
    expect(minorWithoutGuardian.status).toBe(400);

    const minorWithGuardian = await admissionsPostHandler(
      new Request("http://localhost:3000/api/admissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({
          fullName: "Minor Aspirant",
          phone: "9876500111",
          email: "minor1@example.com",
          dateOfBirth: "2012-05-10",
          guardianName: "Suresh Parent",
          guardianPhone: "9876500222",
          guardianConsentGiven: true,
          planId: "plan-monthly",
          shiftId: "shift-morning",
          seatId: freeSeat.id,
          paymentMethod: "CASH",
        }),
      })
    );
    expect(minorWithGuardian.status).toBe(201);
    const created = (await minorWithGuardian.json()) as {
      student: { id: string; isMinor?: boolean };
    };
    expect(created.student.isMinor).toBe(true);

    const updatedDb = await getDatabase();
    const consents = (updatedDb.consentRecords ?? []).filter(
      (c) => c.studentId === created.student.id
    );
    expect(consents.some((c) => c.purpose === "GUARDIAN_CONSENT")).toBe(true);
    expect(consents.some((c) => c.purpose === "PRIVACY_NOTICE")).toBe(true);
  });

  it("supports custom shifts and configurable library rules via /api/settings (SET-03, SET-05)", async () => {
    const res = await settingsPostHandler(
      new Request("http://localhost:3000/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          gracePeriodDays: 5,
          seatHoldMinutes: 15,
          customShift: {
            name: "Early Bird",
            code: "EARLY",
            startTime: "05:00 AM",
            endTime: "10:00 AM",
            crossesMidnight: false,
          },
        }),
      })
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      branch: { gracePeriodDays: number; seatHoldMinutes: number };
      createdShift: { code: string; name: string };
    };
    expect(body.branch.gracePeriodDays).toBe(5);
    expect(body.branch.seatHoldMinutes).toBe(15);
    expect(body.createdShift.code).toBe("EARLY");
  });

  it("computes dues ageing buckets and generates Marathi/Hindi/English WhatsApp reminders (RPT-03, NFR-10)", async () => {
    const db = await getDatabase();
    const ageing = computeDuesAgeing(db.students, "2026-12-31");
    expect(ageing.buckets).toHaveProperty("0-7d");
    expect(ageing.buckets).toHaveProperty("30+d");

    const waMr = buildDuesReminderWhatsAppUrl(
      {
        studentName: "Rohan",
        phone: "9876543210",
        seatCode: "A1",
        balanceDuePaise: 150000,
      },
      "mr"
    );
    expect(waMr).toContain("https://wa.me/919876543210");
    expect(decodeURIComponent(waMr)).toContain("नमस्कार");
    expect(TRANSLATIONS.hi.nav.home).toBe("होम");
    expect(formatInr(150000)).toBe("₹1,50,000");
  });

  it("supports STU-10 DPDP personal data export, correction, and erasure while retaining receipts", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.tenantId === "tenant-apex");
    expect(stu).toBeDefined();
    if (!stu) return;

    const exportRes = await privacyGetHandler(
      new Request(`http://localhost:3000/api/students/privacy?studentId=${stu.id}`, {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    expect(exportRes.status).toBe(200);

    const patchRes = await privacyPatchHandler(
      new Request("http://localhost:3000/api/students/privacy", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, examTarget: "UPSC CSE" }),
      })
    );
    expect(patchRes.status).toBe(200);

    const deleteRes = await privacyDeleteHandler(
      new Request("http://localhost:3000/api/students/privacy", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ studentId: stu.id, reason: "Member DPDP request" }),
      })
    );
    expect(deleteRes.status).toBe(200);
    const delBody = (await deleteRes.json()) as { retainedFinancialReceipts: boolean };
    expect(delBody.retainedFinancialReceipts).toBe(true);
  });
});
