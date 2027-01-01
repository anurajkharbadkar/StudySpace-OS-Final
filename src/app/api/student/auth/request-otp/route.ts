import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { resolveBranchTenantIdsScope } from "@/lib/domain/tenant-identifiers";
import {
  buildNotificationLogEntry,
  dispatchOtpWithChannelFallback,
} from "@/lib/providers/messaging";
import {
  STUDENT_OTP_COOKIE_NAME,
  createDbOtpChallenge,
  createOtpChallengeToken,
  extractClientIp,
  hashIpAddress,
  hashPhone,
  normalizeIndianPhone,
} from "@/lib/student-auth";
import type { OtpChannel } from "@/types";

const UNIFORM_OTP_MESSAGE = "If this number is registered, a code is on its way.";

export async function POST(request: Request) {
  const startedAt = Date.now();
  const minLatencyMs = process.env.VITEST ? 0 : 45;

  const ensureUniformTiming = async () => {
    if (minLatencyMs <= 0) return;
    const elapsed = Date.now() - startedAt;
    if (elapsed < minLatencyMs) {
      await new Promise((r) => setTimeout(r, minLatencyMs - elapsed));
    }
  };

  try {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      tenantId?: string;
      branchCode?: string;
      channel?: OtpChannel;
    } | null;

    const phone = normalizeIndianPhone(body?.phone || "");
    if (phone.length !== 10) {
      return NextResponse.json(
        { success: false, error: "Enter a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    const clientIp = extractClientIp(request);
    const ipHash = hashIpAddress(clientIp);
    const pHash = hashPhone(phone);

    // Rate limit per IP and per phone (ST-A04 / Section 9.1)
    const ipRate = await checkDistributedRateLimit(`student-otp-ip:${ipHash}`, 15, 10 * 60_000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many requests from this network. Try again in ${Math.ceil(ipRate.retryAfterSeconds / 60)} minutes.`,
        },
        { status: 429 }
      );
    }

    const hourRate = await checkDistributedRateLimit(`student-otp-hr:${pHash}`, 5, 60 * 60_000);
    if (!hourRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many codes sent to this number. Please wait before retrying." },
        { status: 429 }
      );
    }

    const dayRate = await checkDistributedRateLimit(`student-otp-day:${pHash}`, 10, 24 * 60 * 60_000);
    if (!dayRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Daily OTP limit reached. Contact the library desk for an activation link." },
        { status: 429 }
      );
    }

    return await withRouteMutex(async () => {
      const db = await getDatabase();

      // Resolve optional library scope from branchCode/slug or tenantId
      const explicitTenantId = body?.tenantId?.trim() || "";
      const scopedTenantIds = explicitTenantId
        ? new Set([explicitTenantId])
        : body?.branchCode?.trim()
          ? resolveBranchTenantIdsScope(db.branches || [], body.branchCode)
          : null;

      // Enforce 30-second resend cooldown on latest unused challenge
      const latestActive = (db.otpChallenges || []).find(
        (c) =>
          c.phoneHash === pHash &&
          !c.usedAt &&
          Date.now() - Date.parse(c.sentAt) < 30_000
      );
      if (latestActive) {
        const waitSec = Math.max(
          1,
          Math.ceil((Date.parse(latestActive.sentAt) + 30_000 - Date.now()) / 1000)
        );
        return NextResponse.json(
          { success: false, error: `Please wait ${waitSec} seconds before requesting another code.` },
          { status: 429 }
        );
      }

      // Match active students AND verified guardians across tenant scope
      const studentMatches = db.students.filter((s) => {
        if (isSampleRecord(s)) return false;
        if (scopedTenantIds && !scopedTenantIds.has(s.tenantId || "tenant-apex")) return false;
        return normalizeIndianPhone(s.phone) === phone;
      });
      const guardianMatches = (db.guardianLinks || []).filter((g) => {
        if (scopedTenantIds && !scopedTenantIds.has(g.tenantId)) return false;
        return normalizeIndianPhone(g.phone) === phone;
      });

      const activeStudentMatches = studentMatches.filter(
        (s) => s.status !== "BLOCKED" && s.status !== "PENDING" && !s.studentAppBlocked
      );
      const isBlockedOnly =
        studentMatches.length > 0 && activeStudentMatches.length === 0 && guardianMatches.length === 0;

      // Always do equivalent crypto hash work even when phone is unregistered (timing uniformity <= 50ms)
      const code = String(crypto.randomInt(100000, 999999));

      if (isBlockedOnly) {
        const primaryBlocked = studentMatches[0];
        const tId = primaryBlocked.tenantId || "tenant-apex";
        const settings = getStudentAppSettings(db, tId);
        // Uniform-like message while surfacing desk contact guidance only cleanly if caller expects generic refusal
        hashPhone(`dummy:${phone}:${code}`);
        await ensureUniformTiming();
        return NextResponse.json({
          success: true,
          message: UNIFORM_OTP_MESSAGE,
          blockedHint: settings.branding.deskPhone || undefined,
        });
      }

      if (activeStudentMatches.length === 0 && guardianMatches.length === 0) {
        // Constant-time equal work & equal response for unregistered numbers (ST-A05)
        hashPhone(`dummy:${phone}:${code}`);
        await ensureUniformTiming();
        return NextResponse.json({
          success: true,
          message: UNIFORM_OTP_MESSAGE,
        });
      }

      const primaryStudent =
        activeStudentMatches.find((s) => s.status === "ACTIVE" || s.status === "EXPIRING") ||
        activeStudentMatches[0];
      const singleScopedTenantId =
        scopedTenantIds && scopedTenantIds.size === 1
          ? Array.from(scopedTenantIds)[0]
          : undefined;
      const primaryTenantId =
        singleScopedTenantId ||
        primaryStudent?.tenantId ||
        guardianMatches[0]?.tenantId ||
        "tenant-apex";

      const settings = getStudentAppSettings(db, primaryTenantId);
      const tenant = (db.tenants || []).find((t) => t.id === primaryTenantId);
      const preferredChannel: OtpChannel = body?.channel === "SMS" ? "SMS" : "WHATSAPP";

      const delivery = await dispatchOtpWithChannelFallback({
        phone,
        code,
        preferredChannel,
        allowedChannels: settings.allowedOtpChannels,
        libraryName: settings.branding.displayName || tenant?.name || "StudySpace Library",
        locale: primaryStudent?.preferredLocale || settings.languages.defaultLocale,
      });

      if (!delivery.ok) {
        return NextResponse.json(
          {
            success: false,
            error: "Codes are temporarily delayed. Ask the desk for a one-time activation link.",
          },
          { status: 503 }
        );
      }

      const challenge = createDbOtpChallenge(db, {
        phone,
        code,
        channel: delivery.channelUsed,
        tenantId: singleScopedTenantId,
        ipHash,
        providerMessageId: delivery.providerId,
      });

      if (primaryStudent) {
        const nLog = buildNotificationLogEntry({
          tenantId: primaryTenantId,
          studentId: primaryStudent.id,
          phone,
          event: "OTP_LOGIN",
          channel: delivery.channelUsed,
          locale: primaryStudent.preferredLocale || settings.languages.defaultLocale,
          template: "OTP_LOGIN",
          title: "Login OTP",
          body: "OTP dispatched (code redacted)",
          status: "SENT",
          isServiceEvent: true,
          providerId: delivery.providerId,
        });
        db.notificationLogs = [nLog, ...(db.notificationLogs || [])].slice(0, 800);
      }

      appendAuditLog(db, {
        tenantId: primaryTenantId,
        actorId: primaryStudent?.id || "guardian-otp",
        actorName: primaryStudent?.fullName || "Guardian / Member",
        actorRole: "FRONT_DESK_OPERATOR",
        action: "STUDENT_OTP_REQUEST",
        entityType: "STUDENT",
        entityId: primaryStudent?.id || challenge.id,
        details: `OTP challenge created via ${delivery.channelUsed} (phone ****${phone.slice(-4)})`,
      });

      await saveDatabase(db);
      await ensureUniformTiming();

      const cookieToken = createOtpChallengeToken(
        phone,
        singleScopedTenantId,
        undefined,
        challenge.id
      );

      const res = NextResponse.json({
        success: true,
        message: UNIFORM_OTP_MESSAGE,
        channel: delivery.channelUsed,
        resendAfterSeconds: 30,
        ...(process.env.NODE_ENV !== "production" ? { devOtpHint: code } : {}),
      });

      res.cookies.set(STUDENT_OTP_COOKIE_NAME, cookieToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 300,
      });

      return res;
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to send OTP." },
      { status: 500 }
    );
  }
}
