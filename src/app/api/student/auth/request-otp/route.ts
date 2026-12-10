import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDatabase } from "@/lib/db";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  STUDENT_OTP_COOKIE_NAME,
  createOtpChallengeToken,
  normalizeIndianPhone,
} from "@/lib/student-auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { phone?: string; tenantId?: string } | null;
    const phone = normalizeIndianPhone(body?.phone || "");
    if (phone.length !== 10) {
      return NextResponse.json(
        { success: false, error: "Valid 10-digit mobile number is required." },
        { status: 400 }
      );
    }

    const rate = await checkDistributedRateLimit(`student-otp:${phone}`, 5, 5 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many OTP requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const db = await getDatabase();
    const matches = db.students.filter((s) => {
      if (body?.tenantId && (s.tenantId || "tenant-apex") !== body.tenantId) return false;
      return normalizeIndianPhone(s.phone) === phone && s.status !== "BLOCKED";
    });

    if (matches.length === 0) {
      return NextResponse.json(
        { success: false, error: "No active student profile found for this phone number." },
        { status: 404 }
      );
    }

    const primary = matches.find((s) => s.status === "ACTIVE" || s.status === "EXPIRING") || matches[0];
    const tenantId = primary.tenantId || "tenant-apex";
    const code = String(crypto.randomInt(100000, 999999));
    const challengeToken = createOtpChallengeToken(phone, tenantId, code);

    const res = NextResponse.json({
      success: true,
      message: "OTP sent to your registered mobile number.",
      ...(process.env.NODE_ENV !== "production" ? { devOtpHint: code } : {}),
    });

    res.cookies.set(STUDENT_OTP_COOKIE_NAME, challengeToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 300,
    });

    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to send OTP." },
      { status: 500 }
    );
  }
}
