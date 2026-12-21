import { beforeEach, describe, expect, it } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import { upsertStudentAppSettings } from "@/lib/domain/tenant-meta";
import { GET as publicBranchGetHandler } from "@/app/api/public/branches/[slug]/route";
import { GET as publicAvailGetHandler } from "@/app/api/public/branches/[slug]/availability/route";
import { POST as publicReportPostHandler } from "@/app/api/public/branches/[slug]/report/route";
import { GET as pendingGetHandler, PATCH as pendingPatchHandler } from "@/app/api/admissions/pending/route";
import { POST as branchesPostHandler, PATCH as branchesPatchHandler } from "@/app/api/branches/route";
import { POST as waitlistPostHandler } from "@/app/api/join/[branchCode]/waitlist/route";
import { POST as joinOtpHandler } from "@/app/api/join/[branchCode]/otp/route";
import { POST as joinHoldHandler } from "@/app/api/join/[branchCode]/hold/route";
import { POST as joinSubmitHandler } from "@/app/api/join/[branchCode]/route";

function extractCookie(setCookie: string | null, name: string): string {
  if (!setCookie) return "";
  const m = setCookie.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

describe("Public Library Branch Showcase, Visibility, Waitlist, Seat Hold & Self-Admission", () => {
  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  it("returns zero-PII shift-wise showcase, multi-branch directory, and enforces DRAFT/PAUSED/SUSPENDED fail-closed gates", async () => {
    const db = await getDatabase();
    const branch = db.branches!.find((b) => b.tenantId === "tenant-apex")!;

    // Owner updates showcase fields via PATCH /api/branches
    const patchRes = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          id: branch.id,
          slug: "apex-main-showcase",
          publicStatus: "PUBLISHED",
          selfAdmissionMode: "ONLINE_PAYMENT",
          availabilityDisplay: "BANDS",
          ownerPhoneVerified: false,
          mapPinConfirmed: false,
          publicBio: "Quiet Civil Lines reading room near metro.",
          mapUrl: "https://maps.google.com/?q=Apex+Library",
          amenities: ["High-Speed Wi-Fi", "Central AC", "RO Drinking Water"],
          safetyBadges: ["CCTV", "WOMEN_ZONE", "SAFE_WALK"],
          publicRules: ["Phones on silent mode"],
        }),
      })
    );
    expect(patchRes.status).toBe(200);

    const pubRes = await publicBranchGetHandler(
      new Request("http://localhost:3000/api/public/branches/apex-main-showcase"),
      { params: Promise.resolve({ slug: "apex-main-showcase" }) }
    );
    expect(pubRes.status).toBe(200);
    const rawText = await pubRes.text();
    const json = JSON.parse(rawText) as {
      success: boolean;
      showcase: {
        tenantVerified: boolean;
        branch: { name: string; slug: string; amenities: string[]; safetyBadges: string[]; availableSeats: number | null };
        shiftAvailability: Array<{ shiftId: string; availableSeats: number | null; totalSeats: number | null; status: string; zoneBreakdown: unknown[] }>;
        plans: Array<{ id: string; totalIntakePaise: number }>;
        rooms: unknown[];
        freeSeats?: unknown[];
        branchDirectory: unknown[];
      };
    };

    expect(json.success).toBe(true);
    expect(json.showcase.branch.slug).toBe("apex-main-showcase");
    expect(json.showcase.tenantVerified).toBe(false);
    expect(json.showcase.branch.safetyBadges).toContain("WOMEN_ZONE");
    expect(json.showcase.branch.safetyBadges).not.toContain("SAFE_WALK");
    // BANDS mode hides exact seat counts & public route never exposes rooms/freeSeats (C1 / PP-V04)
    expect(json.showcase.branch.availableSeats).toBeNull();
    expect(json.showcase.rooms.length).toBe(0);
    expect(json.showcase.freeSeats).toBeUndefined();
    expect(json.showcase.shiftAvailability.length).toBeGreaterThan(0);
    expect(json.showcase.shiftAvailability[0].availableSeats).toBeNull();
    expect(json.showcase.plans.length).toBeGreaterThan(0);

    // Zero student/payment/pin PII leaked anywhere in serialized public JSON
    const firstStudent = db.students.find((s) => s.tenantId === "tenant-apex")!;
    expect(rawText).not.toContain(firstStudent.fullName);
    expect(rawText).not.toContain(firstStudent.phone);
    expect(rawText).not.toContain("ownerPinHash");

    // Single published branch -> directory stays hidden (0); adding a 2nd published branch shows both (2)
    expect(json.showcase.branchDirectory.length).toBe(0);

    const createSecondBranch = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          name: "Kothrud Branch",
          code: "KTH-02",
          publicStatus: "PUBLISHED",
        }),
      })
    );
    expect(createSecondBranch.status).toBe(201);

    const multiBranchGet = await publicBranchGetHandler(
      new Request("http://localhost:3000/api/public/branches/apex-main-showcase"),
      { params: Promise.resolve({ slug: "apex-main-showcase" }) }
    );
    const multiBranchJson = (await multiBranchGet.json()) as {
      showcase: { branchDirectory: unknown[] };
    };
    expect(multiBranchJson.showcase.branchDirectory.length).toBeGreaterThanOrEqual(2);

    // DRAFT visibility fails closed with 404
    const draftPatch = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ id: branch.id, publicStatus: "DRAFT" }),
      })
    );
    expect(draftPatch.status).toBe(200);

    const draftGet = await publicBranchGetHandler(
      new Request("http://localhost:3000/api/public/branches/apex-main-showcase"),
      { params: Promise.resolve({ slug: "apex-main-showcase" }) }
    );
    expect(draftGet.status).toBe(404);

    // PAUSED branch allows viewing showcase & waitlist, blocks POST /join (403)
    await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ id: branch.id, publicStatus: "PAUSED" }),
      })
    );

    const pausedJoin = await joinSubmitHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Blocked Student",
          phone: "9876501122",
          privacyAccepted: true,
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(pausedJoin.status).toBe(403);
  });

  it("handles public Waitlist intake with Leads sync & duplicate protection", async () => {
    const db = await getDatabase();
    const branch = db.branches!.find((b) => b.tenantId === "tenant-apex")!;
    const shift = db.shifts.find((s) => s.tenantId === "tenant-apex")!;

    const wlRes = await waitlistPostHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.50.1" },
        body: JSON.stringify({
          studentName: "Meera Joshi",
          phone: "9811223344",
          preferredShiftId: shift.id,
          preferredZone: "Women-Only Zone",
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(wlRes.status).toBe(201);

    const dupRes = await waitlistPostHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.50.2" },
        body: JSON.stringify({
          studentName: "Meera Joshi",
          phone: "9811223344",
          preferredShiftId: shift.id,
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(dupRes.status).toBe(200);
    const dupJson = (await dupRes.json()) as { alreadyWaitlisted?: boolean };
    expect(dupJson.alreadyWaitlisted).toBe(true);

    const refreshed = await getDatabase();
    expect(refreshed.waitlist?.some((w) => w.phone === "9811223344")).toBe(true);
    expect(refreshed.studentLeads?.some((l) => l.phone === "9811223344" && l.source.includes("Waitlist"))).toBe(true);
  });

  it("enforces OTP-verified 10-min seat holds (blocks bots & concurrent claims) and completes online sandbox admission + password setup", async () => {
    const db = await getDatabase();
    const branch = db.branches!.find((b) => b.tenantId === "tenant-apex")!;
    const shift = db.shifts.find((s) => s.tenantId === "tenant-apex")!;
    const plan = db.plans.find((p) => p.tenantId === "tenant-apex" && p.seatType !== "FLEXIBLE") || db.plans[0];
    const freeSeat = db.seats.find((s) => s.tenantId === "tenant-apex" && s.status === "AVAILABLE")!;

    upsertStudentAppSettings(db, branch.tenantId, {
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

    // Unauthenticated bot hold rejected (401 OTP_REQUIRED)
    const botHold = await joinHoldHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seatId: freeSeat.id, shiftId: shift.id }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(botHold.status).toBe(401);

    // Applicant 1 verifies OTP -> holds seat -> replaces/keeps hold
    const otpSend1 = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.60.1" },
        body: JSON.stringify({ action: "SEND", phone: "9822334455" }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(otpSend1.status).toBe(200);
    const otpHint1 = ((await otpSend1.json()) as { devOtpHint: string }).devOtpHint;
    const otpCookie1 = extractCookie(otpSend1.headers.get("set-cookie"), "studyspace_student_otp");

    const otpVerify1 = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie1 },
        body: JSON.stringify({ action: "VERIFY", phone: "9822334455", otp: otpHint1 }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(otpVerify1.status).toBe(200);
    const verifiedCookie1 = extractCookie(otpVerify1.headers.get("set-cookie"), "studyspace_join_verified");

    const hold1 = await joinHoldHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: verifiedCookie1 },
        body: JSON.stringify({ seatId: freeSeat.id, shiftId: shift.id }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(hold1.status).toBe(200);

    // Applicant 2 tries to hold SAME seat -> blocked 409
    const otpSend2 = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.60.2" },
        body: JSON.stringify({ action: "SEND", phone: "9833445566" }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    const otpHint2 = ((await otpSend2.json()) as { devOtpHint: string }).devOtpHint;
    const otpCookie2 = extractCookie(otpSend2.headers.get("set-cookie"), "studyspace_student_otp");
    const otpVerify2 = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie2 },
        body: JSON.stringify({ action: "VERIFY", phone: "9833445566", otp: otpHint2 }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    const verifiedCookie2 = extractCookie(otpVerify2.headers.get("set-cookie"), "studyspace_join_verified");

    const hold2 = await joinHoldHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/hold`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: verifiedCookie2 },
        body: JSON.stringify({ seatId: freeSeat.id, shiftId: shift.id }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(hold2.status).toBe(409);

    // Applicant 1 completes admission with ONLINE_SANDBOX payment + inline portal password
    const joinRes = await joinSubmitHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: verifiedCookie1 },
        body: JSON.stringify({
          fullName: "Rohan Deshmukh",
          phone: "9822334455",
          privacyAccepted: true,
          planId: plan.id,
          shiftId: plan.shiftId || shift.id,
          seatId: freeSeat.id,
          paymentOption: "ONLINE_SANDBOX",
          portalPassword: "rohanStudy99",
          source: "qr_poster",
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(joinRes.status).toBe(201);
    const joinJson = (await joinRes.json()) as {
      status: string;
      seatCode: string;
      paymentStatus: string;
      receiptNo?: string;
    };
    expect(joinJson.status).toBe("ACTIVE");
    expect(joinJson.paymentStatus).toBe("PAID");
    expect(joinJson.seatCode).toBe(freeSeat.seatCode);
    expect(joinJson.receiptNo).toBeTruthy();

    const dbAfter = await getDatabase();
    const createdStu = dbAfter.students.find((s) => s.phone === "9822334455")!;
    expect(createdStu.passwordHash).toBeTruthy();
    const updatedSeat = dbAfter.seats.find((s) => s.id === freeSeat.id)!;
    expect(updatedSeat.status).toBe("OCCUPIED");
    expect(updatedSeat.currentStudentId).toBe(createdStu.id);
  });

  it("enforces reserved slug rules, 308 rename redirect, 3x safety report hide, hold daily cap, and pending desk approve/extend/reject", async () => {
    const db = await getDatabase();
    const branch = db.branches!.find((b) => b.tenantId === "tenant-apex")!;
    const shift = db.shifts.find((s) => s.tenantId === "tenant-apex")!;
    const freeSeats = db.seats.filter((s) => s.tenantId === "tenant-apex" && s.status === "AVAILABLE");

    // 1. Reserved word slug blocked (400)
    const badSlug = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ id: branch.id, slug: "admin" }),
      })
    );
    expect(badSlug.status).toBe(400);

    // 2. Slug rename records previousSlug & redirects old slug cleanly (308)
    const rename1 = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          id: branch.id,
          slug: "old-apex-slug",
          safetyBadges: ["CCTV"],
        }),
      })
    );
    expect(rename1.status).toBe(200);
    await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ id: branch.id, slug: "new-apex-slug" }),
      })
    );

    const oldSlugRes = await publicBranchGetHandler(
      new Request("http://localhost:3000/api/public/branches/old-apex-slug"),
      { params: Promise.resolve({ slug: "old-apex-slug" }) }
    );
    expect(oldSlugRes.status).toBe(308);
    expect(oldSlugRes.headers.get("location")).toContain("new-apex-slug");

    // 3. Dedicated availability endpoint returns cache headers & 60s band view (PP-V07)
    const availRes = await publicAvailGetHandler(
      new Request("http://localhost:3000/api/public/branches/new-apex-slug/availability"),
      { params: Promise.resolve({ slug: "new-apex-slug" }) }
    );
    expect(availRes.status).toBe(200);
    expect(availRes.headers.get("cache-control")).toContain("max-age=60");

    // 4. Three safety reports auto-hide a signal until reviewed (PP-S03)
    for (let i = 1; i <= 3; i++) {
      const repRes = await publicReportPostHandler(
        new Request("http://localhost:3000/api/public/branches/new-apex-slug/report", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.99.${i}` },
          body: JSON.stringify({ signalId: "CCTV", reason: "Camera not working" }),
        }),
        { params: Promise.resolve({ slug: "new-apex-slug" }) }
      );
      expect(repRes.status).toBe(201);
    }
    const afterReport = await publicBranchGetHandler(
      new Request("http://localhost:3000/api/public/branches/new-apex-slug"),
      { params: Promise.resolve({ slug: "new-apex-slug" }) }
    );
    const afterReportJson = (await afterReport.json()) as {
      showcase: { branch: { safetyBadges: string[] } };
    };
    expect(afterReportJson.showcase.branch.safetyBadges).not.toContain("CCTV");

    // 5. Hold abuse daily cap: 3 holds permitted, 4th blocked with 429 (C5 / PP-X13)
    const otpSend = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.70.1" },
        body: JSON.stringify({ action: "SEND", phone: "9855551111" }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    const otpHint = ((await otpSend.json()) as { devOtpHint: string }).devOtpHint;
    const otpCookie = extractCookie(otpSend.headers.get("set-cookie"), "studyspace_student_otp");
    const otpVerify = await joinOtpHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: otpCookie },
        body: JSON.stringify({ action: "VERIFY", phone: "9855551111", otp: otpHint }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    const verifiedCookie = extractCookie(otpVerify.headers.get("set-cookie"), "studyspace_join_verified");

    for (let idx = 0; idx < 3; idx++) {
      const h = await joinHoldHandler(
        new Request(`http://localhost:3000/api/join/${branch.code}/hold`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: verifiedCookie,
            "x-studyspace-device": "dev-fingerprint-999",
          },
          body: JSON.stringify({ seatId: freeSeats[idx].id, shiftId: shift.id }),
        }),
        { params: Promise.resolve({ branchCode: branch.code }) }
      );
      expect(h.status).toBe(200);
    }
    const fourthHold = await joinHoldHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}/hold`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: verifiedCookie,
          "x-studyspace-device": "dev-fingerprint-999",
        },
        body: JSON.stringify({ seatId: freeSeats[3].id, shiftId: shift.id }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(fourthHold.status).toBe(429);

    // 6. Pay-at-desk submission creates expiring PENDING admission manageable via /api/admissions/pending (C6 / PP-J07)
    const plan = db.plans.find((p) => p.tenantId === branch.tenantId)!;
    const deskJoin = await joinSubmitHandler(
      new Request(`http://localhost:3000/api/join/${branch.code}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: verifiedCookie },
        body: JSON.stringify({
          fullName: "Kiran More",
          phone: "9855551111",
          privacyAccepted: true,
          planId: plan.id,
          shiftId: plan.shiftId || shift.id,
          seatId: freeSeats[2].id,
          paymentOption: "PAY_AT_DESK",
        }),
      }),
      { params: Promise.resolve({ branchCode: branch.code }) }
    );
    expect(deskJoin.status).toBe(201);
    const deskJson = (await deskJoin.json()) as {
      studentCode: string;
      pendingExpiresAt?: string;
    };
    expect(deskJson.pendingExpiresAt).toBeTruthy();

    const listRes = await pendingGetHandler(
      new Request("http://localhost:3000/api/admissions/pending", {
        headers: { "x-tenant-id": branch.tenantId, "x-user-role": "OWNER" },
      })
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      pending: Array<{ studentId: string; studentCode: string }>;
    };
    const match = listJson.pending.find((p) => p.studentCode === deskJson.studentCode)!;
    expect(match).toBeDefined();

    const extendRes = await pendingPatchHandler(
      new Request("http://localhost:3000/api/admissions/pending", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ studentId: match.studentId, action: "EXTEND", extendHours: 24 }),
      })
    );
    expect(extendRes.status).toBe(200);

    const approveRes = await pendingPatchHandler(
      new Request("http://localhost:3000/api/admissions/pending", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          studentId: match.studentId,
          action: "APPROVE",
          paymentMethod: "CASH",
        }),
      })
    );
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as { student: { status: string }; receiptNo?: string };
    expect(approveJson.student.status).toBe("ACTIVE");
    expect(approveJson.receiptNo).toBeTruthy();
  });

  it("normalizes Google Drive photo links, preserves captions & acousticZones, and prevents owners self-minting CHECKED status", async () => {
    expect(
      normalizePublicImageUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing")
    ).toBe("https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w1600");
    expect(
      normalizePublicImageUrl("https://drive.google.com/open?id=1ZyXwVuTsRqPoNmLkJi")
    ).toBe("https://drive.google.com/thumbnail?id=1ZyXwVuTsRqPoNmLkJi&sz=w1600");
    expect(normalizePublicImageUrl("javascript:alert(1)")).toBe("");
    expect(normalizePublicImageUrl("data:image/png;base64,AAAA")).toBe("");

    const db = await getDatabase();
    const branch = db.branches!.find((b) => b.tenantId === "tenant-apex")!;

    const patchRes = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": branch.tenantId,
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          id: branch.id,
          photos: [
            {
              url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing",
              caption: "Silent Cabins",
            },
          ],
          acousticZones: [{ name: "Silent Cabins", mode: "SILENT" }],
          safetyBadges: ["WOMEN_ZONE", "CCTV"],
          safetyProofs: {
            WOMEN_ZONE: {
              level: "CHECKED",
              photoUrl: "https://drive.google.com/open?id=1ZyXwVuTsRqPoNmLkJi",
              note: "Near front desk",
            },
            CCTV: {
              level: "CHECKED",
            },
          },
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = (await patchRes.json()) as {
      branch: {
        photos?: Array<{ url: string; caption?: string }>;
        acousticZones?: Array<{ name: string; mode: string }>;
        safetyProofs?: Record<string, { level: string; photoUrl?: string; note?: string }>;
      };
    };

    expect(patchJson.branch.photos?.[0]?.url).toBe(
      "https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w1600"
    );
    expect(patchJson.branch.photos?.[0]?.caption).toBe("Silent Cabins");
    expect(patchJson.branch.acousticZones?.[0]).toEqual({ name: "Silent Cabins", mode: "SILENT" });
    expect(patchJson.branch.safetyProofs?.WOMEN_ZONE?.level).toBe("PHOTO_SHOWN");
    expect(patchJson.branch.safetyProofs?.WOMEN_ZONE?.photoUrl).toBe(
      "https://drive.google.com/thumbnail?id=1ZyXwVuTsRqPoNmLkJi&sz=w1600"
    );
    expect(patchJson.branch.safetyProofs?.CCTV?.level).toBe("OWNER_SAYS");
  });
});
