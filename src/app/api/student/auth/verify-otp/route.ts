import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  STUDENT_OTP_COOKIE_NAME,
  attachStudentSessionCookie,
  createStudentSessionToken,
  normalizeIndianPhone,
  parseCookieFromRequest,
  verifyOtpChallengeToken,
} from "@/lib/student-auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      phone?: string;
      otp?: string;
      studentId?: string;
    } | null;

    const phone = normalizeIndianPhone(body?.phone || "");
    const otp = (body?.otp || "").trim();

    if (phone.length !== 10 || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { success: false, error: "Valid 10-digit phone and 6-digit OTP are required." },
        { status: 400 }
      );
    }

    const rate = await checkDistributedRateLimit(`student-verify:${phone}`, 8, 5 * 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many invalid attempts. Request a new OTP." },
        { status: 429 }
      );
    }

    const challengeToken = parseCookieFromRequest(request, STUDENT_OTP_COOKIE_NAME);
    if (!challengeToken) {
      return NextResponse.json(
        { success: false, error: "OTP session expired. Please request a new OTP." },
        { status: 401 }
      );
    }

    const verified = verifyOtpChallengeToken(challengeToken, phone, otp);
    if (!verified.valid || !verified.tenantId) {
      return NextResponse.json(
        { success: false, error: "Invalid or expired OTP code." },
        { status: 401 }
      );
    }

    const db = await getDatabase();
    const candidates = db.students.filter(
      (s) =>
        (s.tenantId || "tenant-apex") === verified.tenantId &&
        normalizeIndianPhone(s.phone) === phone &&
        s.status !== "BLOCKED"
    );

    const chosen =
      (body?.studentId ? candidates.find((s) => s.id === body.studentId) : undefined) ||
      candidates.find((s) => s.status === "ACTIVE" || s.status === "EXPIRING") ||
      candidates[0];

    if (!chosen) {
      return NextResponse.json(
        { success: false, error: "Student profile unavailable." },
        { status: 404 }
      );
    }

    const sessionToken = createStudentSessionToken({
      studentId: chosen.id,
      tenantId: verified.tenantId,
      phone,
    });

    const res = NextResponse.json({
      success: true,
      student: {
        id: chosen.id,
        fullName: chosen.fullName,
        studentCode: chosen.studentCode,
        status: chosen.status,
      },
    });
    attachStudentSessionCookie(res, sessionToken);
    res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Failed to verify OTP." },
      { status: 500 }
    );
  }
}
