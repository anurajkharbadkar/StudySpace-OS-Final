import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { getStudentAppSettings, upsertStudentAppSettings, getTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import {
  generateDailyBranchQrToken,
  generateQrToken,
  generateReceptionCheckInCode,
} from "@/lib/domain/qr-token";
import { signGatewayWebhookPayload } from "@/lib/domain/payment-gateway";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { POST as requestOtpHandler } from "@/app/api/student/auth/request-otp/route";
import { POST as verifyOtpHandler } from "@/app/api/student/auth/verify-otp/route";
import { POST as chooseProfileHandler } from "@/app/api/student/auth/choose-profile/route";
import { GET as activateLinkGetHandler, POST as activateLinkHandler } from "@/app/api/student/auth/activate/route";
import { POST as passwordLoginHandler } from "@/app/api/student/auth/login/route";
import { POST as resetPasswordHandler } from "@/app/api/student/auth/reset-password/route";
import { POST as changePasswordHandler } from "@/app/api/student/auth/change-password/route";
import { POST as logoutAllHandler } from "@/app/api/student/auth/logout-all/route";
import { GET as studentMeHandler } from "@/app/api/student/me/route";
import { POST as qrScanHandler } from "@/app/api/student/attendance/qr-scan/route";
import { GET as requestsGetHandler, POST as requestsPostHandler } from "@/app/api/student/requests/route";
import { PATCH as staffRequestsPatchHandler } from "@/app/api/student-requests/route";
import { GET as staffAppAccessGetHandler, POST as staffAppAccessHandler } from "@/app/api/students/[id]/app-access/route";
import { GET as studentSessionsGetHandler, DELETE as studentSessionsDeleteHandler } from "@/app/api/student/sessions/route";
import { POST as paymentOrderHandler } from "@/app/api/student/payments/order/route";
import { GET as paymentOrderGetHandler, POST as paymentOrderConfirmHandler } from "@/app/api/student/payments/[id]/route";
import { POST as webhookPostHandler } from "@/app/api/payments/online/webhook/route";
import { POST as consentHandler } from "@/app/api/student/consent/route";
import { POST as pinHandler } from "@/app/api/student/pin/route";
import { POST as dataExportHandler } from "@/app/api/student/data-export/route";
import { POST as erasureRequestHandler } from "@/app/api/student/erasure-request/route";
import { POST as ownerErasureDecideHandler } from "@/app/api/students/erasure-requests/route";
import { GET as passesGetHandler } from "@/app/api/student/passes/route";
import { GET as paymentsGetHandler } from "@/app/api/student/payments/route";
import { GET as attendanceGetHandler } from "@/app/api/student/attendance/route";
import { GET as noticesGetHandler } from "@/app/api/student/notices/route";
import { GET as notificationsGetHandler } from "@/app/api/student/notifications/route";
import { GET as pinGetHandler } from "@/app/api/student/pin/route";
import { GET as referralsGetHandler } from "@/app/api/student/referrals/route";
import { GET as requestDetailGetHandler } from "@/app/api/student/requests/[id]/route";
import { GET as seatViewHandler } from "@/app/api/student/seat-view/route";
import { POST as joinPostHandler } from "@/app/api/join/[branchCode]/route";

function extractCookie(setCookie: string | null, name: string): string {
  if (!setCookie) return "";
  const m = setCookie.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

async function loginStudentViaOtp(phone: string, studentId?: string): Promise<string> {
  const reqOtp = await requestOtpHandler(
    new Request("http://localhost:3000/api/student/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 200) + 1}` },
      body: JSON.stringify({ phone }),
    })
  );
  expect(reqOtp.status).toBe(200);
  const otpJson = (await reqOtp.json()) as { devOtpHint?: string };
  const otpCookie = extractCookie(reqOtp.headers.get("set-cookie"), "studyspace_student_otp");

  const ver = await verifyOtpHandler(
    new Request("http://localhost:3000/api/student/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: otpCookie },
      body: JSON.stringify({ phone, otp: otpJson.devOtpHint, ...(studentId ? { studentId } : {}) }),
    })
  );
  expect(ver.status).toBe(200);
  const sessionCookie = extractCookie(ver.headers.get("set-cookie"), "studyspace_student_session");
  expect(sessionCookie).toContain("studyspace_student_session=");
  return sessionCookie;
}

describe("Student App Security, Check-in, Payments, Notifications & DPDP Acceptance Suite", () => {
  beforeEach(async () => {
    vi.unstubAllEnvs();
    clearRateLimit();
    await resetDatabase();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enforces uniform non-enumerating OTP responses and locks out after 5 wrong OTP attempts", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;

    const regRes = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.1.1" },
        body: JSON.stringify({ phone: stu.phone }),
      })
    );
    const unregRes = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.1.2" },
        body: JSON.stringify({ phone: "9000000001" }),
      })
    );

    expect(regRes.status).toBe(200);
    expect(unregRes.status).toBe(200);
    const regJson = (await regRes.json()) as { message: string; devOtpHint?: string };
    const unregJson = (await unregRes.json()) as { message: string };
    expect(regJson.message).toBe(unregJson.message);

    const otpCookie = extractCookie(regRes.headers.get("set-cookie"), "studyspace_student_otp");
    const wrongOtp = regJson.devOtpHint === "111111" ? "222222" : "111111";

    for (let i = 0; i < 4; i++) {
      const bad = await verifyOtpHandler(
        new Request("http://localhost:3000/api/student/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json", cookie: otpCookie },
          body: JSON.stringify({ phone: stu.phone, otp: wrongOtp }),
        })
      );
      expect(bad.status).toBe(401);
    }

    // 5th wrong try triggers LOCKOUT -> 429
    const fifth = await verifyOtpHandler(
      new Request("http://localhost:3000/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ phone: stu.phone, otp: wrongOtp }),
      })
    );
    expect(fifth.status).toBe(429);

    // Even the previously valid OTP cannot work after lockout (single-use / locked)
    const afterLock = await verifyOtpHandler(
      new Request("http://localhost:3000/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ phone: stu.phone, otp: regJson.devOtpHint }),
      })
    );
    expect([401, 429]).toContain(afterLock.status);
  });

  it("handles multi-profile chooser, single-use staff invite / join handoff, and instant revocation on block or signout-all", async () => {
    const db = await getDatabase();
    const stu1 = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const stu2 = db.students.find((s) => s.id !== stu1.id && s.tenantId === stu1.tenantId)!;
    // Put both siblings on shared parent mobile number
    stu2.phone = stu1.phone;
    stu2.status = "ACTIVE";
    await saveDatabase(db);

    const otpRes = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.2.1" },
        body: JSON.stringify({ phone: stu1.phone }),
      })
    );
    const otpJson = (await otpRes.json()) as { devOtpHint: string };
    const otpCookie = extractCookie(otpRes.headers.get("set-cookie"), "studyspace_student_otp");

    const ver = await verifyOtpHandler(
      new Request("http://localhost:3000/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ phone: stu1.phone, otp: otpJson.devOtpHint }),
      })
    );
    const verJson = (await ver.json()) as {
      requiresProfileChoice?: boolean;
      profiles?: Array<{ studentId: string }>;
    };
    expect(verJson.requiresProfileChoice).toBe(true);
    expect((verJson.profiles || []).length).toBeGreaterThanOrEqual(2);

    const chooserCookie = extractCookie(ver.headers.get("set-cookie"), "studyspace_student_chooser");
    const chooseRes = await chooseProfileHandler(
      new Request("http://localhost:3000/api/student/auth/choose-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: chooserCookie },
        body: JSON.stringify({ studentId: stu2.id }),
      })
    );
    expect(chooseRes.status).toBe(200);
    const sessionCookie = extractCookie(chooseRes.headers.get("set-cookie"), "studyspace_student_session");

    const meOk = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie: sessionCookie } })
    );
    expect(meOk.status).toBe(200);
    const meJson = (await meOk.json()) as { student: { id: string } };
    expect(meJson.student.id).toBe(stu2.id);

    // Block student -> existing session is rejected IMMEDIATELY
    const blockRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu2.id}/app-access`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": stu2.tenantId || "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ action: "BLOCK_APP", reason: "Policy check" }),
      }),
      { params: Promise.resolve({ id: stu2.id }) }
    );
    expect(blockRes.status).toBe(200);

    const meBlocked = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie: sessionCookie } })
    );
    expect(meBlocked.status).toBe(403);

    // Pending PAY_AT_DESK self-registration does NOT allocate Student App access prior to confirmation
    const latestDb = await getDatabase();
    const branch = latestDb.branches![0];
    const pendingJoinRes = await joinPostHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Pending Applicant",
          phone: "9812399977",
          privacyAccepted: true,
          paymentOption: "PAY_AT_DESK",
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(pendingJoinRes.status).toBe(201);
    const pendingJoinJson = (await pendingJoinRes.json()) as {
      status: string;
      activationToken?: string;
    };
    expect(pendingJoinJson.status).toBe("PENDING");
    expect(pendingJoinJson.activationToken).toBeUndefined();

    // Confirmed ONLINE_SANDBOX admission DOES issue a single-use handoff token and refuses replay
    upsertStudentAppSettings(latestDb, branch.tenantId, {
      paymentGateway: {
        enabled: true,
        provider: "SANDBOX",
        upiQrDirectEnabled: false,
        upiId: "",
        allowPartPayment: false,
        highValueStepUpPaise: 250000,
        allowCouponStacking: false,
      },
    });
    await saveDatabase(latestDb);

    const joinRes = await joinPostHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Handoff Student",
          phone: "9812399988",
          privacyAccepted: true,
          paymentOption: "ONLINE_SANDBOX",
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(joinRes.status).toBe(201);
    const joinJson = (await joinRes.json()) as { activationToken?: string };
    expect(joinJson.activationToken).toBeTruthy();

    const act1 = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: joinJson.activationToken }),
      })
    );
    expect(act1.status).toBe(200);

    const actReplay = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: joinJson.activationToken }),
      })
    );
    expect([400, 401, 410]).toContain(actReplay.status);

    // Logout all revokes remaining active sessions on stu1
    const s1Cookie = await loginStudentViaOtp(stu1.phone, stu1.id);
    await logoutAllHandler(
      new Request("http://localhost:3000/api/student/auth/logout-all", {
        method: "POST",
        headers: { cookie: s1Cookie },
      })
    );
    const afterAll = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie: s1Cookie } })
    );
    expect(afterAll.status).toBe(401);
  });

  it("enforces QR/manual check-in verification, Wi-Fi/Location second check, and 2-min check-in Undo", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stu.tenantId || "tenant-apex";
    const branch = (db.branches || []).find((b) => b.tenantId === tId) || db.branches![0];
    upsertStudentAppSettings(db, tId, {
      qrCheckInMode: "BOTH",
      secondCheckMode: "LOCATION",
      branchLatLng: { lat: 18.5204, lng: 73.8567 },
      geofenceRadiusMeters: 150,
    });
    await saveDatabase(db);

    const cookie = await loginStudentViaOtp(stu.phone, stu.id);

    // Wrong tenant QR rejected
    const foreignQr = generateQrToken("tenant-other").token;
    const badTenantRes = await qrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ qrCode: foreignQr, location: { lat: 18.5204, lng: 73.8567 } }),
      })
    );
    expect([400, 403]).toContain(badTenantRes.status);

    // Daily poster QR outside 150m geofence rejected
    const dailyQr = generateDailyBranchQrToken(tId, branch.id, getTodayIstDateString());
    const farRes = await qrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ qrCode: dailyQr, location: { lat: 19.0, lng: 73.8567 } }),
      })
    );
    expect(farRes.status).toBe(403);

    // 6-character manual reception code inside 150m radius accepted!
    const manual = generateReceptionCheckInCode(tId, branch.id).code;
    const okIn = await qrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ manualCode: manual, location: { lat: 18.5205, lng: 73.8567 } }),
      })
    );
    expect(okIn.status).toBe(200);
    const inJson = (await okIn.json()) as { record: { id: string } };

    // 2-min Undo reverses the scan cleanly
    const undoRes = await qrScanHandler(
      new Request("http://localhost:3000/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ undo: true, undoRecordId: inJson.record.id }),
      })
    );
    expect(undoRes.status).toBe(200);
  });

  it("handles student request lifecycle, complaint-to-Helpdesk bridge, online payments & webhook isolation", async () => {
    const db = await getDatabase();
    const stuA = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const stuB = db.students.find((s) => s.id !== stuA.id && s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stuA.tenantId || "tenant-apex";

    // Give stuA 50000 paise due and enable online payment + coupons
    stuA.activeMembership!.balanceDuePaise = 50000;
    stuA.activeMembership!.balanceDue = 500;
    const baseFeatures = getStudentAppSettings(db, tId).features;
    upsertStudentAppSettings(db, tId, {
      features: { ...baseFeatures, onlinePayment: true, seatView: true },
      paymentGateway: {
        enabled: true,
        provider: "SANDBOX",
        upiQrDirectEnabled: true,
        upiId: "apexstudy@okicici",
        allowPartPayment: false,
        highValueStepUpPaise: 250000,
        allowCouponStacking: false,
      },
    });
    await saveDatabase(db);

    const cookieA = await loginStudentViaOtp(stuA.phone, stuA.id);
    const cookieB = await loginStudentViaOtp(stuB.phone, stuB.id);

    // Complaint auto-creates Helpdesk ticket
    const compRes = await requestsPostHandler(
      new Request("http://localhost:3000/api/student/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          type: "COMPLAINT",
          payload: { category: "AC", message: "Hall A AC not cooling", anonymous: false },
        }),
      })
    );
    expect(compRes.status).toBe(201);
    const compJson = (await compRes.json()) as { request: { id: string; linkedTicketId?: string } };
    expect(compJson.request.linkedTicketId).toBeTruthy();

    // Decline without reason fails validation (400)
    const badDecline = await staffRequestsPatchHandler(
      new Request("http://localhost:3000/api/student-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "OWNER" },
        body: JSON.stringify({ requestId: compJson.request.id, action: "DECLINE", reason: "" }),
      })
    );
    expect(badDecline.status).toBe(400);

    // Create SANDBOX DUES order server-side -> ignores any client price tamper
    const ordRes = await paymentOrderHandler(
      new Request("http://localhost:3000/api/student/payments/order", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({ kind: "DUES", mode: "GATEWAY", amountPaise: 100 }),
      })
    );
    expect(ordRes.status).toBe(201);
    const ordJson = (await ordRes.json()) as { order: { id: string; gatewayOrderId: string; amountPaise: number } };
    expect(ordJson.order.amountPaise).toBe(50000);

    // Cross-student isolation: Student B cannot inspect or confirm Student A's order
    const bPeek = await paymentOrderGetHandler(
      new Request(`http://localhost:3000/api/student/payments/${ordJson.order.id}`, {
        headers: { cookie: cookieB },
      }),
      { params: Promise.resolve({ id: ordJson.order.id }) }
    );
    expect(bPeek.status).toBe(404);

    // Webhook with mismatched amount rejects (400)
    const badAmtBody = JSON.stringify({
      tenantId: tId,
      orderId: ordJson.order.id,
      paymentId: "pay_tamper_01",
      amountPaise: 100,
    });
    const badAmtRes = await webhookPostHandler(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": signGatewayWebhookPayload(badAmtBody),
        },
        body: badAmtBody,
      })
    );
    expect(badAmtRes.status).toBe(400);

    // Sandbox confirm settles order & zeroes dues idempotently
    const confirmRes = await paymentOrderConfirmHandler(
      new Request(`http://localhost:3000/api/student/payments/${ordJson.order.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: ordJson.order.id }) }
    );
    expect(confirmRes.status).toBe(200);
    const postDb = await getDatabase();
    const updatedA = postDb.students.find((s) => s.id === stuA.id)!;
    expect(updatedA.activeMembership?.balanceDuePaise).toBe(0);

    // Seat view returns grid without leaking Student B's name
    const seatView = await seatViewHandler(
      new Request("http://localhost:3000/api/student/seat-view", { headers: { cookie: cookieA } })
    );
    const seatViewText = await seatView.text();
    expect(seatView.status).toBe(200);
    expect(seatViewText).not.toContain(stuB.fullName);

    // Verify helpdesk ticket persisted
    const ext = getTenantExtensionMeta(postDb, tId);
    expect((ext.helpdeskTickets || []).some((t) => t.id === compJson.request.linkedTicketId)).toBe(true);
    expect((await requestsGetHandler(new Request("http://localhost:3000/api/student/requests", { headers: { cookie: cookieA } }))).status).toBe(200);
  });

  it("enforces IST quiet hours, weekly reminder cap, consent opt-out, App PIN, DPDP export & erasure dues block", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stu.tenantId || "tenant-apex";

    // Build deterministic 10:30 PM IST & 10:30 AM IST timestamps
    // 10:30 PM IST = 17:00 UTC
    const quietMs = Date.UTC(2026, 11, 18, 17, 0, 0);
    // 10:30 AM IST = 05:00 UTC
    const daytimeMs = Date.UTC(2026, 11, 18, 5, 0, 0);

    // Reminder during quiet hours -> SKIPPED_QUIET
    const qRes = await dispatchStudentNotification({
      db,
      tenantId: tId,
      student: stu,
      event: "PASS_EXPIRING_3D",
      template: "PASS_EXPIRING",
      title: "Expiring",
      fields: { daysLeft: "3", endDate: "2026-12-21" },
      isServiceEvent: false,
      nowMs: quietMs,
    });
    expect(qRes.status).toBe("SKIPPED_QUIET");
    expect(qRes.sentExternal).toBe(false);

    // Payment Receipt DURING quiet hours is exempt -> SENT
    const rRes = await dispatchStudentNotification({
      db,
      tenantId: tId,
      student: stu,
      event: "PAYMENT_RECEIPT",
      template: "PAYMENT_RECEIPT",
      title: "Receipt",
      fields: { amount: "₹500", receiptNo: "APX-1" },
      isServiceEvent: true,
      nowMs: quietMs,
    });
    expect(rRes.sentExternal).toBe(true);

    // Weekly cap (2/week non-service reminders during daytime): 3rd triggers SKIPPED_CAP
    await dispatchStudentNotification({
      db,
      tenantId: tId,
      student: stu,
      event: "REM_1",
      template: "PASS_EXPIRING",
      title: "R1",
      fields: { daysLeft: "3", endDate: "2026-12-21" },
      isServiceEvent: false,
      nowMs: daytimeMs,
    });
    await dispatchStudentNotification({
      db,
      tenantId: tId,
      student: stu,
      event: "REM_2",
      template: "PASS_EXPIRING",
      title: "R2",
      fields: { daysLeft: "2", endDate: "2026-12-21" },
      isServiceEvent: false,
      nowMs: daytimeMs + 60_000,
    });
    const cap3 = await dispatchStudentNotification({
      db,
      tenantId: tId,
      student: stu,
      event: "REM_3",
      template: "PASS_EXPIRING",
      title: "R3",
      fields: { daysLeft: "1", endDate: "2026-12-21" },
      isServiceEvent: false,
      nowMs: daytimeMs + 120_000,
    });
    expect(cap3.status).toBe("SKIPPED_CAP");

    // Set dues to test erasure block
    stu.activeMembership!.balanceDuePaise = 20000;
    await saveDatabase(db);

    const cookie = await loginStudentViaOtp(stu.phone, stu.id);

    // Consent opt-out blocks further non-service WhatsApp
    const cRes = await consentHandler(
      new Request("http://localhost:3000/api/student/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ purpose: "WHATSAPP_SERVICE", optIn: false }),
      })
    );
    expect(cRes.status).toBe(200);
    const dbAfterOptOut = await getDatabase();
    const afterOpt = await dispatchStudentNotification({
      db: dbAfterOptOut,
      tenantId: tId,
      student: stu,
      event: "AFTER_OPTOUT",
      template: "PASS_EXPIRING",
      title: "After",
      fields: { daysLeft: "1", endDate: "2026-12-21" },
      isServiceEvent: false,
      nowMs: daytimeMs,
    });
    expect(afterOpt.status).toBe("SKIPPED_CONSENT");

    // Set & verify 4-digit App PIN
    const setPin = await pinHandler(
      new Request("http://localhost:3000/api/student/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ action: "SET_PIN", pin: "2580" }),
      })
    );
    expect(setPin.status).toBe(200);
    const goodPin = await pinHandler(
      new Request("http://localhost:3000/api/student/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ action: "VERIFY_PIN", pin: "2580" }),
      })
    );
    expect(goodPin.status).toBe(200);
    const badPin = await pinHandler(
      new Request("http://localhost:3000/api/student/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ action: "VERIFY_PIN", pin: "9999" }),
      })
    );
    expect(badPin.status).toBe(401);

    // DPDP data export works with fresh OTP session & never returns password/pin hashes
    const expRes = await dataExportHandler(
      new Request("http://localhost:3000/api/student/data-export", {
        method: "POST",
        headers: { cookie },
      })
    );
    expect(expRes.status).toBe(200);
    const expText = await expRes.text();
    expect(expText).toContain(stu.studentCode);
    expect(expText).not.toContain("appPinHash");

    // DPDP erasure blocked while balanceDuePaise > 0 (409)
    const blockedErasure = await erasureRequestHandler(
      new Request("http://localhost:3000/api/student/erasure-request", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ reason: "Leaving" }),
      })
    );
    expect(blockedErasure.status).toBe(409);

    // Clear dues -> erasure succeeds -> owner approval anonymizes PII while preserving payment ledger
    const dbClear = await getDatabase();
    dbClear.students.find((s) => s.id === stu.id)!.activeMembership!.balanceDuePaise = 0;
    dbClear.students.find((s) => s.id === stu.id)!.activeMembership!.balanceDue = 0;
    await saveDatabase(dbClear);

    const okErasure = await erasureRequestHandler(
      new Request("http://localhost:3000/api/student/erasure-request", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify({ reason: "Course completed" }),
      })
    );
    expect(okErasure.status).toBe(201);
    const erJson = (await okErasure.json()) as { erasureRequest: { id: string } };

    const approveErasure = await ownerErasureDecideHandler(
      new Request("http://localhost:3000/api/students/erasure-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "OWNER" },
        body: JSON.stringify({ requestId: erJson.erasureRequest.id, action: "APPROVE" }),
      })
    );
    expect(approveErasure.status).toBe(200);

    const finalDb = await getDatabase();
    const erasedStudent = finalDb.students.find((s) => s.id === stu.id)!;
    expect(erasedStudent.phone).toBe("0000000000");
    expect(erasedStudent.fullName).toContain("Erased Member");
    // Session revoked immediately upon erasure
    const postEraseMe = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie } })
    );
    expect(postEraseMe.status).toBe(401);
  });

  it("supports hybrid onboarding: 24h staff invite link (phone confirmation, zero OTP) -> set password -> password login -> OTP forgot password reset", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stu.tenantId || "tenant-apex";

    // 1. Staff generates 24h Password Setup Link
    const invRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "OWNER" },
        body: JSON.stringify({ action: "GENERATE_INVITE" }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(invRes.status).toBe(200);
    const invJson = (await invRes.json()) as { activationPath: string };
    const token = decodeURIComponent(invJson.activationPath.split("activate=")[1]);

    // GET metadata returns masked phone only (never leaks full registered phone)
    const metaRes = await activateLinkGetHandler(
      new Request(`http://localhost:3000/api/student/auth/activate?token=${encodeURIComponent(token)}`)
    );
    expect(metaRes.status).toBe(200);
    const metaJson = (await metaRes.json()) as {
      maskedPhone: string;
      phone?: string;
      phoneConfirmationRequired: boolean;
      otpRequired: boolean;
    };
    expect(metaJson.phone).toBeUndefined();
    expect(metaJson.maskedPhone).toContain("******");
    expect(metaJson.phoneConfirmationRequired).toBe(true);
    expect(metaJson.otpRequired).toBe(false);

    // 2. Wrong phone confirmation refuses setup (403)
    const wrongConfirm = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, phoneConfirm: "9000000000", password: "studyPass123" }),
      })
    );
    expect(wrongConfirm.status).toBe(403);

    // 3. Correct phone confirmation + password sets password, logs straight in, and marks token used
    const okSetup = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, phoneConfirm: stu.phone, password: "studyPass123" }),
      })
    );
    expect(okSetup.status).toBe(200);
    const setupCookie = extractCookie(okSetup.headers.get("set-cookie"), "studyspace_student_session");
    const deviceCookie1 = extractCookie(okSetup.headers.get("set-cookie"), "studyspace_student_device");
    expect(setupCookie).toContain("studyspace_student_session=");
    expect(deviceCookie1).toContain("studyspace_student_device=");

    // Replay of single-use invite link fails (410)
    const replayInvite = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: deviceCookie1 },
        body: JSON.stringify({ token, phoneConfirm: stu.phone, password: "otherPass123" }),
      })
    );
    expect(replayInvite.status).toBe(410);

    // 4. Re-login on same device using Phone + Password OR Student Code + Password (zero OTP required)
    const badPwdLogin = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: deviceCookie1 },
        body: JSON.stringify({ identifier: stu.phone, password: "wrongPassword" }),
      })
    );
    expect(badPwdLogin.status).toBe(401);

    const codeLogin = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: deviceCookie1 },
        body: JSON.stringify({ identifier: stu.studentCode, password: "studyPass123" }),
      })
    );
    expect(codeLogin.status).toBe(200);
    const pwdSessionCookie = extractCookie(
      codeLogin.headers.get("set-cookie"),
      "studyspace_student_session"
    );

    // 5. Forgot Password via OTP on registered Phone 1: request OTP -> reset password -> revokes prior sessions -> new password signs in
    const otpReq = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.9.9" },
        body: JSON.stringify({ phone: stu.phone }),
      })
    );
    expect(otpReq.status).toBe(200);
    const otpHint = ((await otpReq.json()) as { devOtpHint: string }).devOtpHint;
    const otpCookie = extractCookie(otpReq.headers.get("set-cookie"), "studyspace_student_otp");

    const resetRes = await resetPasswordHandler(
      new Request("http://localhost:3000/api/student/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: `${otpCookie}; ${deviceCookie1}` },
        body: JSON.stringify({ phone: stu.phone, otp: otpHint, newPassword: "newResetPass99" }),
      })
    );
    expect(resetRes.status).toBe(200);
    const freshResetCookie = extractCookie(
      resetRes.headers.get("set-cookie"),
      "studyspace_student_session"
    );

    // Old password login fails & prior session was revoked immediately
    const oldSessionAfterReset = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie: pwdSessionCookie } })
    );
    expect(oldSessionAfterReset.status).toBe(401);

    const oldPwdAttempt = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: deviceCookie1 },
        body: JSON.stringify({ identifier: stu.phone, password: "studyPass123" }),
      })
    );
    expect(oldPwdAttempt.status).toBe(401);

    // Change Password inside Me tab works with fresh session
    const chgBad = await changePasswordHandler(
      new Request("http://localhost:3000/api/student/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: freshResetCookie },
        body: JSON.stringify({ currentPassword: "wrongCurrent", newPassword: "finalPass777" }),
      })
    );
    expect(chgBad.status).toBe(401);

    const chgOk = await changePasswordHandler(
      new Request("http://localhost:3000/api/student/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: freshResetCookie },
        body: JSON.stringify({ currentPassword: "newResetPass99", newPassword: "finalPass777" }),
      })
    );
    expect(chgOk.status).toBe(200);

    const finalLogin = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: deviceCookie1 },
        body: JSON.stringify({ identifier: stu.phone, password: "finalPass777" }),
      })
    );
    expect(finalLogin.status).toBe(200);
  });

  it("enforces Hard Cap (1 device by default) across all login/reset flows even with sharedDevice or after sign-out", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stu.tenantId || "tenant-apex";

    // Activate on Phone 1 -> takes hardware slot 1/1
    const inv1 = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "OWNER" },
        body: JSON.stringify({ action: "GENERATE_INVITE" }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    const tok1 = decodeURIComponent(((await inv1.json()) as { activationPath: string }).activationPath.split("activate=")[1]);

    const phone1Setup = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" },
        body: JSON.stringify({ token: tok1, phoneConfirm: stu.phone, password: "myPassword1" }),
      })
    );
    expect(phone1Setup.status).toBe(200);
    const session1 = extractCookie(phone1Setup.headers.get("set-cookie"), "studyspace_student_session");
    const device1 = extractCookie(phone1Setup.headers.get("set-cookie"), "studyspace_student_device");

    // Phone 2 (no device cookie) tries password login, INCLUDING sharedDevice: true -> blocked 403
    const phone2Login = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0 (Linux; Android 14)",
          "x-forwarded-for": "10.0.10.2",
        },
        body: JSON.stringify({ identifier: stu.phone, password: "myPassword1", sharedDevice: true }),
      })
    );
    expect(phone2Login.status).toBe(403);
    const blockedJson = (await phone2Login.json()) as {
      code?: string;
      deviceLimit?: number;
      registeredCount?: number;
    };
    expect(blockedJson.code).toBe("DEVICE_LIMIT_REACHED");
    expect(blockedJson.deviceLimit).toBe(1);
    expect(blockedJson.registeredCount).toBe(1);

    // Phone 2 also blocked from OTP sign-in and OTP password reset (and Phone 1 remains intact!)
    const otpReq = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.10.3" },
        body: JSON.stringify({ phone: stu.phone }),
      })
    );
    const otpJson = (await otpReq.json()) as { devOtpHint: string };
    const otpCookie = extractCookie(otpReq.headers.get("set-cookie"), "studyspace_student_otp");

    const phone2Otp = await verifyOtpHandler(
      new Request("http://localhost:3000/api/student/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ phone: stu.phone, otp: otpJson.devOtpHint, sharedDevice: true }),
      })
    );
    expect(phone2Otp.status).toBe(403);
    expect(((await phone2Otp.json()) as { code?: string }).code).toBe("DEVICE_LIMIT_REACHED");

    // Re-request OTP for reset check -> Phone 2 reset blocked before altering passwordHash
    const otpReq2 = await requestOtpHandler(
      new Request("http://localhost:3000/api/student/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.10.4" },
        body: JSON.stringify({ phone: stu.phone }),
      })
    );
    const otpJson2 = (await otpReq2.json()) as { devOtpHint: string };
    const otpCookie2 = extractCookie(otpReq2.headers.get("set-cookie"), "studyspace_student_otp");
    const phone2Reset = await resetPasswordHandler(
      new Request("http://localhost:3000/api/student/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie2 },
        body: JSON.stringify({ phone: stu.phone, otp: otpJson2.devOtpHint, newPassword: "hijackPass9" }),
      })
    );
    expect(phone2Reset.status).toBe(403);

    // Phone 1 signs out -> session is revoked, BUT hardware slot 1/1 stays locked (no relay sharing)
    const listRes = await studentSessionsGetHandler(
      new Request("http://localhost:3000/api/student/sessions", { headers: { cookie: session1 } })
    );
    const listJson = (await listRes.json()) as { sessions: Array<{ id: string }> };
    expect(listJson.sessions.length).toBe(1);

    const signOutRes = await studentSessionsDeleteHandler(
      new Request(`http://localhost:3000/api/student/sessions?sessionId=${encodeURIComponent(listJson.sessions[0].id)}`, {
        method: "DELETE",
        headers: { cookie: session1 },
      })
    );
    expect(signOutRes.status).toBe(200);

    // Relay check: Phone 2 STILL blocked (403), while Phone 1 (with device1 cookie) still works with myPassword1 (200)!
    const relayAttempt = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.10.5" },
        body: JSON.stringify({ identifier: stu.phone, password: "myPassword1" }),
      })
    );
    expect(relayAttempt.status).toBe(403);

    const phone1ReLogin = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: device1, "x-forwarded-for": "10.0.10.6" },
        body: JSON.stringify({ identifier: stu.phone, password: "myPassword1" }),
      })
    );
    expect(phone1ReLogin.status).toBe(200);

    const refreshedDb = await getDatabase();
    const secAudit = (refreshedDb.auditLogs || []).find(
      (a) => a.entityId === stu.id && a.action === "SECURITY_DEVICE_LIMIT_BLOCKED"
    );
    expect(secAudit).toBeDefined();
  });

  it("lets front-desk operators extend device limits, remove/reset registered devices, and exempts Guardians", async () => {
    const db = await getDatabase();
    const stu = db.students.find((s) => s.status === "ACTIVE" && s.activeMembership)!;
    const tId = stu.tenantId || "tenant-apex";

    // Bind Phone 1 on slot 1/1
    const inv1 = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "OWNER" },
        body: JSON.stringify({ action: "GENERATE_INVITE" }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    const tok1 = decodeURIComponent(((await inv1.json()) as { activationPath: string }).activationPath.split("activate=")[1]);
    const phone1Setup = await activateLinkHandler(
      new Request("http://localhost:3000/api/student/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" },
        body: JSON.stringify({ token: tok1, phoneConfirm: stu.phone, password: "passWord12" }),
      })
    );
    expect(phone1Setup.status).toBe(200);
    const session1 = extractCookie(phone1Setup.headers.get("set-cookie"), "studyspace_student_session");

    // Link Guardian and verify Guardian login still succeeds even when student's 1/1 slot is full
    const guardianPhone = "9888877777";
    const linkGRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
        body: JSON.stringify({
          action: "LINK_GUARDIAN",
          guardianName: "Parent Sharma",
          guardianPhone,
          guardianCanPay: true,
        }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(linkGRes.status).toBe(201);
    const guardianSession = await loginStudentViaOtp(guardianPhone, stu.id);
    expect(guardianSession).toContain("studyspace_student_session=");

    // Front-Desk Operator inspects registered devices & grants permission for a 2nd device
    const beforeGet = await staffAppAccessGetHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        headers: { "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(beforeGet.status).toBe(200);
    const beforeJson = (await beforeGet.json()) as {
      appAccess: { deviceLimit: number; registeredDevices: Array<{ id: string }> };
    };
    expect(beforeJson.appAccess.deviceLimit).toBe(1);
    expect(beforeJson.appAccess.registeredDevices.length).toBe(1);
    const phone1DeviceId = beforeJson.appAccess.registeredDevices[0].id;

    const bumpRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
        body: JSON.stringify({ action: "SET_DEVICE_LIMIT", maxDevicesAllowed: 2 }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(bumpRes.status).toBe(200);

    // Phone 2 succeeds now (takes slot 2/2), Phone 3 hits 403
    const phone2Login = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0 (iPad; CPU OS 17_0)",
          "x-forwarded-for": "10.0.11.2",
        },
        body: JSON.stringify({ identifier: stu.phone, password: "passWord12" }),
      })
    );
    expect(phone2Login.status).toBe(200);

    const phone3Blocked = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0)",
          "x-forwarded-for": "10.0.11.3",
        },
        body: JSON.stringify({ identifier: stu.phone, password: "passWord12" }),
      })
    );
    expect(phone3Blocked.status).toBe(403);

    // Operator removes Phone 1 -> revokes session1 AND frees 1 slot -> Phone 3 can now bind slot 2/2
    const rmRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
        body: JSON.stringify({ action: "REMOVE_DEVICE", deviceId: phone1DeviceId }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(rmRes.status).toBe(200);

    const s1AfterRemove = await studentMeHandler(
      new Request("http://localhost:3000/api/student/me", { headers: { cookie: session1 } })
    );
    expect(s1AfterRemove.status).toBe(401);

    const phone3Ok = await passwordLoginHandler(
      new Request("http://localhost:3000/api/student/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0)",
          "x-forwarded-for": "10.0.11.4",
        },
        body: JSON.stringify({ identifier: stu.phone, password: "passWord12" }),
      })
    );
    expect(phone3Ok.status).toBe(200);

    // Operator resets all devices -> registeredDevices clears to 0
    const resetRes = await staffAppAccessHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
        body: JSON.stringify({ action: "RESET_DEVICES" }),
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    expect(resetRes.status).toBe(200);

    const afterResetGet = await staffAppAccessGetHandler(
      new Request(`http://localhost:3000/api/students/${stu.id}/app-access`, {
        headers: { "x-tenant-id": tId, "x-user-role": "FRONT_DESK_OPERATOR" },
      }),
      { params: Promise.resolve({ id: stu.id }) }
    );
    const afterResetJson = (await afterResetGet.json()) as {
      appAccess: { registeredDevices: Array<{ id: string }> };
    };
    expect(afterResetJson.appAccess.registeredDevices.length).toBe(0);
  });

  it("rejects unauthenticated student GET routes before touching DB or secrets (Docker/Railway build safe)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VITEST", "");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("STUDENT_SESSION_SECRET", "");
    vi.stubEnv("SESSION_SECRET", "");

    const unauthHandlers: Array<() => Promise<Response>> = [
      () => studentMeHandler(new Request("http://localhost:3000/api/student/me")),
      () => passesGetHandler(new Request("http://localhost:3000/api/student/passes")),
      () => attendanceGetHandler(new Request("http://localhost:3000/api/student/attendance")),
      () => paymentsGetHandler(new Request("http://localhost:3000/api/student/payments")),
      () =>
        paymentOrderGetHandler(
          new Request("http://localhost:3000/api/student/payments/ord-1"),
          { params: Promise.resolve({ id: "ord-1" }) }
        ),
      () => pinGetHandler(new Request("http://localhost:3000/api/student/pin")),
      () => referralsGetHandler(new Request("http://localhost:3000/api/student/referrals")),
      () => seatViewHandler(new Request("http://localhost:3000/api/student/seat-view")),
      () => noticesGetHandler(new Request("http://localhost:3000/api/student/notices")),
      () => notificationsGetHandler(new Request("http://localhost:3000/api/student/notifications")),
      () => requestsGetHandler(new Request("http://localhost:3000/api/student/requests")),
      () =>
        requestDetailGetHandler(
          new Request("http://localhost:3000/api/student/requests/req-1"),
          { params: Promise.resolve({ id: "req-1" }) }
        ),
      () => studentSessionsGetHandler(new Request("http://localhost:3000/api/student/sessions")),
    ];

    for (const run of unauthHandlers) {
      const res = await run();
      expect(res.status).toBe(401);
    }
  });
});
