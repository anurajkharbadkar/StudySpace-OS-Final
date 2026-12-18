import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { checkRateLimit } from "@/lib/domain/rate-limit";
import {
  requiresFreshOtpStepUp,
  validateStudentSessionInDb,
} from "@/lib/student-auth";

function hashAppPin(pin: string, salt?: string): string {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const dk = crypto.scryptSync(pin, s, 32).toString("hex");
  return `${s}:${dk}`;
}

function verifyAppPinHash(pin: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  const computed = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(hex, "hex");
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export async function GET(request: Request) {
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const settings = getStudentAppSettings(db, auth.cookiePayload.tenantId);
  const passkeys = (db.webAuthnCredentials || [])
    .filter(
      (c) =>
        c.tenantId === auth.cookiePayload!.tenantId &&
        c.studentId === auth.student!.id
    )
    .map((c) => ({ id: c.id, label: c.label, createdAt: c.createdAt }));

  return NextResponse.json({
    success: true,
    hasPin: Boolean(auth.student.appPinHash),
    requirePinOrPasskey: settings.requirePinOrPasskey,
    passkeys,
  });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      action?: "SET_PIN" | "VERIFY_PIN" | "CLEAR_PIN";
      pin?: string;
    } | null;

    const student = db.students.find(
      (s) =>
        s.id === auth.student!.id &&
        (s.tenantId || "tenant-apex") === auth.cookiePayload!.tenantId
    );
    if (!student) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }

    const action = body?.action || "VERIFY_PIN";

    if (action === "CLEAR_PIN") {
      const settings = getStudentAppSettings(db, auth.cookiePayload.tenantId);
      if (settings.requirePinOrPasskey) {
        return NextResponse.json(
          { success: false, error: "Your library requires an App PIN." },
          { status: 400 }
        );
      }
      student.appPinHash = undefined;
      await saveDatabase(db);
      return NextResponse.json({ success: true, hasPin: false });
    }

    const pin = String(body?.pin || "").trim();
    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json(
        { success: false, error: "App PIN must be exactly 4 digits." },
        { status: 400 }
      );
    }

    if (action === "SET_PIN") {
      // Changing an existing PIN requires recent OTP within 10 minutes
      if (
        student.appPinHash &&
        (!auth.dbSession?.lastOtpAt || requiresFreshOtpStepUp(auth.dbSession, 600))
      ) {
        return NextResponse.json(
          {
            success: false,
            code: "STEP_UP_OTP_REQUIRED",
            error: "Sign in with OTP again before changing your existing App PIN.",
          },
          { status: 403 }
        );
      }

      student.appPinHash = hashAppPin(pin);
      await saveDatabase(db);
      return NextResponse.json({ success: true, hasPin: true, message: "App PIN saved." });
    }

    // VERIFY_PIN
    if (!student.appPinHash) {
      return NextResponse.json({ success: false, error: "No App PIN configured." }, { status: 400 });
    }

    const rl = checkRateLimit(`student-pin:${student.id}`, 5, 5 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many wrong PIN attempts. Sign out and sign in with OTP to unlock.",
        },
        { status: 429 }
      );
    }

    if (!verifyAppPinHash(pin, student.appPinHash)) {
      return NextResponse.json(
        { success: false, error: "Incorrect 4-digit App PIN." },
        { status: 401 }
      );
    }

    return NextResponse.json({ success: true, verified: true });
  });
}
