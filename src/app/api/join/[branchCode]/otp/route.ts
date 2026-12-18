import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import {
  findBranchAndRedirectBySlugOrCode,
  UNAVAILABLE_PUBLIC_PAGE_MESSAGE,
} from "@/lib/domain/public-branch";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import {
  dispatchOtpWithChannelFallback,
  isLiveOtpConfigured,
} from "@/lib/providers/messaging";
import {
  STUDENT_JOIN_VERIFIED_COOKIE_NAME,
  STUDENT_OTP_COOKIE_NAME,
  createDbOtpChallenge,
  createJoinVerifiedToken,
  createOtpChallengeToken,
  extractClientIp,
  hashIpAddress,
  hashPhone,
  normalizeIndianPhone,
  parseCookieFromRequest,
  parseOtpChallengeCookie,
  verifyDbOtpChallenge,
} from "@/lib/student-auth";
import type { OtpChannel } from "@/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode || "").trim().toUpperCase();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "SEND" | "VERIFY";
      phone?: string;
      otp?: string;
      channel?: OtpChannel;
    } | null;

    const action = body?.action === "VERIFY" ? "VERIFY" : "SEND";
    const phone = normalizeIndianPhone(body?.phone || "");
    if (phone.length !== 10) {
      return NextResponse.json(
        { success: false, error: "Enter a valid 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, code);
    const branch = lookup.branch;
    const tenant = branch ? (db.tenants || []).find((t) => t.id === branch.tenantId) : null;
    if (
      !branch ||
      (tenant && tenant.status === "SUSPENDED") ||
      (branch.publicStatus || "PUBLISHED") !== "PUBLISHED"
    ) {
      return NextResponse.json(
        { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
        { status: 404 }
      );
    }

    if (!isLiveOtpConfigured() || (branch.selfAdmissionMode || "ONLINE_PAYMENT") === "ENQUIRY_ONLY") {
      return NextResponse.json(
        {
          success: false,
          error: "Online self-admission is not active right now. Please submit an enquiry instead.",
        },
        { status: 403 }
      );
    }

    const ipHash = hashIpAddress(extractClientIp(request));
    const pHash = hashPhone(phone);

    if (action === "SEND") {
      const ipRate = await checkDistributedRateLimit(`join-otp-ip:${ipHash}`, 12, 10 * 60_000);
      const phoneRate = await checkDistributedRateLimit(`join-otp-ph:${pHash}`, 5, 60 * 60_000);
      if (!ipRate.allowed || !phoneRate.allowed) {
        return NextResponse.json(
          { success: false, error: "Too many verification codes requested. Wait a few minutes." },
          { status: 429 }
        );
      }

      const appSettings = getStudentAppSettings(db, branch.tenantId);
      const channel: OtpChannel =
        body?.channel && appSettings.allowedOtpChannels.includes(body.channel)
          ? body.channel
          : appSettings.allowedOtpChannels[0] || "WHATSAPP";

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));

      const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId);
      const delivery = await dispatchOtpWithChannelFallback({
        phone,
        code: otpCode,
        preferredChannel: channel,
        allowedChannels: appSettings.allowedOtpChannels,
        libraryName: tenant?.name || branch.name,
      });
      if (!delivery.ok) {
        return NextResponse.json(
          { success: false, error: "Could not deliver verification code right now." },
          { status: 503 }
        );
      }
      const challenge = createDbOtpChallenge(db, {
        phone,
        tenantId: branch.tenantId,
        code: otpCode,
        channel: delivery.channelUsed,
        ipHash,
        providerMessageId: delivery.providerId,
      });
      await saveDatabase(db);

      const cookieToken = createOtpChallengeToken(
        phone,
        branch.tenantId,
        undefined,
        challenge.id
      );

      const exposeHint = process.env.NODE_ENV !== "production";
      const res = NextResponse.json({
        success: true,
        channel: delivery.channelUsed,
        ...(exposeHint ? { devOtpHint: otpCode } : {}),
        message: "Verification code sent to your mobile.",
      });
      res.cookies.set(STUDENT_OTP_COOKIE_NAME, cookieToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 300,
      });
      return res;
    }

    // VERIFY
    const otp = (body?.otp || "").trim();
    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { success: false, error: "Enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const challengeCookieRaw = parseCookieFromRequest(request, STUDENT_OTP_COOKIE_NAME);
    const parsedCookie = challengeCookieRaw ? parseOtpChallengeCookie(challengeCookieRaw) : null;
    if (!parsedCookie || parsedCookie.phone !== phone || !parsedCookie.challengeId) {
      return NextResponse.json(
        { success: false, error: "Verification session expired. Request a new code." },
        { status: 401 }
      );
    }

    const verified = verifyDbOtpChallenge(db, {
      challengeId: parsedCookie.challengeId,
      phone,
      code: otp,
    });
    await saveDatabase(db);

    if (!verified.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            verified.reason === "LOCKED"
              ? "Too many wrong attempts. Request a new code."
              : "Incorrect code. Check and try again.",
        },
        { status: verified.reason === "LOCKED" ? 429 : 401 }
      );
    }

    const existingStudents = (db.students || []).filter(
      (s) =>
        (s.tenantId || "tenant-apex") === branch.tenantId &&
        normalizeIndianPhone(s.phone) === phone
    );
    const activePassMatches = existingStudents
      .filter((s) => s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE")
      .map((s) => ({
        studentCode: s.studentCode,
        fullName: s.fullName,
        status: s.status,
      }));
    const existingMatchesCount = existingStudents.length;

    const verifiedToken = createJoinVerifiedToken(phone, branch.code);
    const res = NextResponse.json({
      success: true,
      verifiedPhoneMasked: `******${phone.slice(-4)}`,
      existingMatchesCount,
      activePassMatches,
      message:
        activePassMatches.length > 0
          ? "You already have an active pass at this library. Sign in to the Student App or continue only for a family member."
          : "Mobile verified. You can now reserve a seat and finish admission.",
    });
    res.cookies.set(STUDENT_JOIN_VERIFIED_COOKIE_NAME, verifiedToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 30,
    });
    res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  });
}
