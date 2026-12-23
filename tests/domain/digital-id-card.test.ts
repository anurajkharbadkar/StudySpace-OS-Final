import { describe, it, expect } from "vitest";
import {
  buildDigitalIdQrPayload,
  buildDigitalIdWhatsAppLink,
  formatDigitalIdCardNumber,
  issueDigitalIdCard,
  resolveStudentDigitalIdCard,
} from "@/lib/domain/digital-id-card";
import { POST as admitPost } from "@/app/api/admissions/route";
import { getDatabase } from "@/lib/db";

describe("Digital Student ID Card", () => {
  it("formats canonical ID card numbers and issues deterministic verification codes", () => {
    expect(formatDigitalIdCardNumber("apx-1042")).toBe("ID-APX-1042");
    expect(formatDigitalIdCardNumber("ID-ZEN-009")).toBe("ID-ZEN-009");

    const issued = issueDigitalIdCard({
      tenantId: "tenant-apex",
      studentId: "stu-100",
      studentCode: "APX-1042",
      issuedAt: "2026-12-23T00:00:00.000Z",
    });

    expect(issued.cardNumber).toBe("ID-APX-1042");
    expect(issued.issuedAt).toBe("2026-12-23T00:00:00.000Z");
    expect(issued.verificationCode).toMatch(/^SS-[A-F0-9]{4}-[A-F0-9]{4}$/);

    // Same identity produces the exact same verification signature
    const reIssued = issueDigitalIdCard({
      tenantId: "tenant-apex",
      studentId: "stu-100",
      studentCode: "APX-1042",
      issuedAt: "2026-12-23T00:00:00.000Z",
    });
    expect(reIssued.verificationCode).toBe(issued.verificationCode);
  });

  it("builds structured QR payload and formal WhatsApp message link", () => {
    const qrPayload = buildDigitalIdQrPayload({
      cardNumber: "ID-APX-1042",
      studentCode: "APX-1042",
      verificationCode: "SS-1A2B-3C4D",
      seatCode: "A-04",
      validUntil: "2027-01-23",
    });
    expect(qrPayload).toBe(
      "IDCARD:ID-APX-1042|MEMBER:APX-1042|VERIFY:SS-1A2B-3C4D|SEAT:A-04|VALID:2027-01-23"
    );

    const card = resolveStudentDigitalIdCard({
      student: {
        id: "stu-100",
        tenantId: "tenant-apex",
        studentCode: "APX-1042",
        fullName: "Riya Sharma",
        joinDate: "2026-12-23",
        status: "ACTIVE",
        activeMembership: {
          id: "mem-1",
          planId: "plan-1",
          planName: "Monthly Pass",
          shiftId: "sh-1",
          shiftName: "Morning Shift",
          seatId: "seat-1",
          seatCode: "A-04",
          startDate: "2026-12-23",
          endDate: "2027-01-23",
          fee: 1500,
          paidAmount: 1500,
          balanceDue: 0,
          status: "ACTIVE",
        },
      },
      libraryName: "Apex Study Library",
      branchName: "Main Branch",
      deskPhone: "9876543210",
    });

    const waUrl = buildDigitalIdWhatsAppLink({
      phone: "9876543210",
      card,
    });
    expect(waUrl).toContain("https://wa.me/919876543210?text=");
    expect(decodeURIComponent(waUrl || "")).toContain("ID-APX-1042");
    expect(decodeURIComponent(waUrl || "")).toContain("A-04");
  });

  it("automatically generates and persists digitalIdCard on POST /api/admissions", async () => {
    const db = await getDatabase();
    const tenantId = "tenant-apex";
    const plan = db.plans.find((p) => (p.tenantId || tenantId) === tenantId);
    const shift = db.shifts.find((s) => (s.tenantId || tenantId) === tenantId);
    const seat = db.seats.find(
      (s) => (s.tenantId || tenantId) === tenantId && s.status === "AVAILABLE"
    );

    expect(plan).toBeTruthy();
    expect(shift).toBeTruthy();
    expect(seat).toBeTruthy();

    const uniquePhone = `98${String(Date.now()).slice(-8)}`;
    const req = new Request("http://localhost:3000/api/admissions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-role": "OWNER",
        "x-tenant-id": tenantId,
      },
      body: JSON.stringify({
        fullName: "Neha Kulkarni",
        phone: uniquePhone,
        email: `neha.${uniquePhone}@example.com`,
        planId: plan!.id,
        shiftId: shift!.id,
        seatId: seat!.id,
        paidAmount: plan!.basePrice,
        paymentMethod: "UPI",
      }),
    });

    const res = await admitPost(req);
    const json = (await res.json()) as {
      success: boolean;
      student?: {
        id: string;
        studentCode: string;
        digitalIdCard?: {
          cardNumber: string;
          issuedAt: string;
          verificationCode: string;
        };
      };
    };

    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.student?.digitalIdCard).toBeTruthy();
    expect(json.student?.digitalIdCard?.cardNumber).toBe(
      `ID-${json.student?.studentCode}`
    );
    expect(json.student?.digitalIdCard?.verificationCode).toMatch(
      /^SS-[A-F0-9]{4}-[A-F0-9]{4}$/
    );
  });
});
