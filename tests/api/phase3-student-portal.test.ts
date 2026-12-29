import { describe, expect, it, beforeEach } from "vitest";
import { getDatabase, resetDatabase } from "@/lib/db";
import { POST as requestOtpHandler } from "@/app/api/student/auth/request-otp/route";
import { POST as verifyOtpHandler } from "@/app/api/student/auth/verify-otp/route";
import { GET as studentMeHandler } from "@/app/api/student/me/route";
import { POST as studentQrScanHandler } from "@/app/api/student/attendance/qr-scan/route";
import { POST as studentPauseHandler } from "@/app/api/student/pause-request/route";
import { POST as studentConsentHandler } from "@/app/api/student/consent/route";
import { GET as joinGetHandler, POST as joinPostHandler } from "@/app/api/join/[branchCode]/route";
import { generateQrToken } from "@/lib/domain/qr-token";

function extractCookieValue(setCookieHeader: string | null, name: string): string {
  if (!setCookieHeader) return "";
  const regex = new RegExp(`${name}=([^;]+)`);
  const match = setCookieHeader.match(regex);
  return match ? `${name}=${match[1]}` : "";
}

describe("Phase 3: Student Self-Service PWA & Public Branch Self-Registration", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("blocks unauthenticated GET /api/student/me and completes OTP login + QR check-in + pause + consent", async () => {
    const unauth = await studentMeHandler(new Request("http://localhost:3000/api/student/me"));
    expect(unauth.status).toBe(401);

    const db = await getDatabase();
    const targetStudent = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership);
    expect(targetStudent).toBeDefined();

    const otpRes = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: targetStudent!.phone }),
      })
    );
    expect(otpRes.status).toBe(200);
    const otpJson = (await otpRes.json()) as { success: boolean; devOtpHint?: string };
    expect(otpJson.success).toBe(true);
    expect(otpJson.devOtpHint).toMatch(/^\d{6}$/);

    const otpCookie = extractCookieValue(otpRes.headers.get("set-cookie"), "studyspace_student_otp");

    const verifyRes = await verifyOtpHandler(
      new Request("http://localhost:3000/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ phone: targetStudent!.phone, otp: otpJson.devOtpHint }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const sessionCookie = extractCookieValue(
      verifyRes.headers.get("set-cookie"),
      "studyspace_student_session"
    );
    expect(sessionCookie).toContain("studyspace_student_session=");

    const meRes = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", {
        headers: { cookie: sessionCookie },
      })
    );
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as {
      success: boolean;
      student: { maskedPhone: string };
      dailyQrToken: string;
    };
    expect(meJson.success).toBe(true);
    expect(meJson.student.maskedPhone).toContain("******");
    expect(meJson.dailyQrToken.length).toBeGreaterThan(10);

    // Reject empty QR / manual check-in code
    const badQr = await studentQrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: sessionCookie },
        body: JSON.stringify({ qrCode: "" }),
      })
    );
    expect(badQr.status).toBe(400);

    // Valid signed Reception QR Check-In / Check-Out toggle
    const validQrToken = generateQrToken(targetStudent!.tenantId || "tenant-apex").token;
    const qrIn = await studentQrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: sessionCookie },
        body: JSON.stringify({ qrCode: validQrToken }),
      })
    );
    expect(qrIn.status).toBe(200);
    const qrInJson = (await qrIn.json()) as { action: string };
    expect(["CHECK_IN", "CHECK_OUT"]).toContain(qrInJson.action);

    // Pause request
    const pauseRes = await studentPauseHandler(
      new Request("http://localhost:3000/api/student/pause-request", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: sessionCookie },
        body: JSON.stringify({ fromDate: "2026-12-15", toDate: "2026-12-18", reason: "Family trip" }),
      })
    );
    expect(pauseRes.status).toBe(200);

    // Consent opt-out
    const consentRes = await studentConsentHandler(
      new Request("http://localhost:3000/api/student/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: sessionCookie },
        body: JSON.stringify({ purpose: "WHATSAPP_SERVICE", optIn: false }),
      })
    );
    expect(consentRes.status).toBe(200);
  });

  it("MEM-05: supports public branch discovery and self-registration into PENDING", async () => {
    const db = await getDatabase();
    const branch = db.branches?.[0];
    expect(branch).toBeDefined();

    const getRes = await joinGetHandler(
      new Request(`http://localhost:3000/api/join/${branch!.code}`),
      { params: Promise.resolve({ branchCode: branch!.code }) }
    );
    expect(getRes.status).toBe(200);

    const postRes = await joinPostHandler(
      new Request(`http://localhost:3000/api/join/${branch!.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Self Registered Student",
          phone: "9899887766",
          privacyAccepted: true,
        }),
      }),
      { params: Promise.resolve({ branchCode: branch!.code }) }
    );
    expect(postRes.status).toBe(201);
    const postJson = (await postRes.json()) as { success: boolean; status: string; studentCode: string };
    expect(postJson.success).toBe(true);
    expect(postJson.status).toBe("PENDING");
  });

  it("allows self-join without selecting a seat and lets desk assign a seat during pending approval", async () => {
    const db = await getDatabase();
    const branch = db.branches?.[0];
    expect(branch).toBeDefined();
    const tenantId = branch!.tenantId;
    const dedicatedPlan = (db.plans || []).find(
      (p) => (!p.tenantId || p.tenantId === tenantId) && p.seatType !== "ROTATIONAL"
    );
    const freeSeat = (db.seats || []).find(
      (s) =>
        (!s.tenantId || s.tenantId === tenantId) &&
        (!s.branchId || s.branchId === branch!.id) &&
        s.isActive !== false &&
        s.status === "AVAILABLE" &&
        s.type === (dedicatedPlan?.seatType || "RESERVED")
    );
    expect(dedicatedPlan).toBeDefined();
    expect(freeSeat).toBeDefined();

    const postRes = await joinPostHandler(
      new Request(`http://localhost:3000/api/join/${branch!.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Skipped Seat Applicant",
          phone: "9899776655",
          planId: dedicatedPlan!.id,
          privacyAccepted: true,
        }),
      }),
      { params: Promise.resolve({ branchCode: branch!.code }) }
    );
    expect(postRes.status).toBe(201);
    const postJson = (await postRes.json()) as {
      success: boolean;
      status: string;
      seatCode: string;
      studentCode: string;
    };
    expect(postJson.success).toBe(true);
    expect(postJson.status).toBe("PENDING");
    expect(postJson.seatCode).toBe("TBD");

    const updatedDb = await getDatabase();
    const pendingStudent = updatedDb.students.find((s) => s.studentCode === postJson.studentCode);
    expect(pendingStudent).toBeDefined();

    const { PATCH: pendingPatchHandler } = await import("@/app/api/admissions/pending/route");
    const approveRes = await pendingPatchHandler(
      new Request("http://localhost:3000/api/admissions/pending", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": tenantId,
          "x-user-role": "OWNER",
          "x-user-id": "usr-owner-1",
          "x-user-name": "Owner",
        },
        body: JSON.stringify({
          studentId: pendingStudent!.id,
          action: "APPROVE",
          paymentMethod: "CASH",
          seatId: freeSeat!.id,
        }),
      })
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as {
      success: boolean;
      student?: { activeMembership?: { seatId?: string; seatCode?: string } };
    };
    expect(approveJson.success).toBe(true);
    expect(approveJson.student?.activeMembership?.seatId).toBe(freeSeat!.id);
    expect(approveJson.student?.activeMembership?.seatCode).toBe(freeSeat!.seatCode);
  });
});
