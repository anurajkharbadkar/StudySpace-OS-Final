import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { validateAttendanceCheckIn } from "@/lib/domain/attendance-validation";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { extractClientIp, hashIpAddress } from "@/lib/student-auth";

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyDoorAccessWebhookAuth(
  request: Request,
  rawBody: string
): { ok: true } | { ok: false; status: number; error: string } {
  const configuredSecret = (process.env.DOOR_ACCESS_WEBHOOK_SECRET || "").trim();

  if (!configuredSecret) {
    // Allow unconfigured dev/test harness calls when running locally/Vitest, fail closed in production
    if (process.env.NODE_ENV === "production") {
      return {
        ok: false,
        status: 503,
        error: "DOOR_ACCESS_WEBHOOK_SECRET is not configured.",
      };
    }
    return { ok: true };
  }

  const providedSecret = request.headers.get("x-door-secret")?.trim() || "";
  if (providedSecret && timingSafeEqualStr(providedSecret, configuredSecret)) {
    return { ok: true };
  }

  const providedSig = request.headers.get("x-door-signature")?.trim() || "";
  if (providedSig) {
    const cleanSig = providedSig.replace(/^sha256=/i, "");
    const expectedHmac = crypto
      .createHmac("sha256", configuredSecret)
      .update(rawBody)
      .digest("hex");
    if (timingSafeEqualStr(cleanSig.toLowerCase(), expectedHmac.toLowerCase())) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    status: 401,
    error: "Invalid door access webhook signature or secret.",
  };
}

export async function POST(request: Request) {
  const ipHash = hashIpAddress(extractClientIp(request));
  const rate = await checkDistributedRateLimit(`door-webhook:${ipHash}`, 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { granted: false, reason: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const rawBody = await request.text();
  const authCheck = verifyDoorAccessWebhookAuth(request, rawBody);
  if (!authCheck.ok) {
    return NextResponse.json(
      { granted: false, reason: authCheck.error },
      { status: authCheck.status }
    );
  }

  interface DoorWebhookBody {
    tenantId?: string;
    studentCode?: string;
    studentId?: string;
  }
  let body: DoorWebhookBody | null = null;
  try {
    const parsed = JSON.parse(rawBody) as DoorWebhookBody | null;
    if (parsed && typeof parsed === "object") {
      body = parsed;
    }
  } catch {
    body = null;
  }

  if (!body || (!body.studentCode && !body.studentId)) {
    return NextResponse.json(
      { granted: false, reason: "studentCode or studentId required" },
      { status: 400 }
    );
  }

  const db = await getDatabase({ readonly: true });
  const scopedTenantId = body.tenantId?.trim();
  const requestedStudentId = body.studentId;
  const requestedStudentCode = body.studentCode?.trim().toUpperCase();
  const student = db.students.find((s) => {
    if (scopedTenantId && (s.tenantId || "tenant-apex") !== scopedTenantId) return false;
    return (
      (requestedStudentId && s.id === requestedStudentId) ||
      (requestedStudentCode && s.studentCode.toUpperCase() === requestedStudentCode)
    );
  });

  if (!student) {
    return NextResponse.json({ granted: false, reason: "Member not found" }, { status: 404 });
  }

  const today = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
  const gate = validateAttendanceCheckIn({
    student,
    checkInDate: today,
    branches: db.branches,
    shifts: db.shifts,
    seats: db.seats,
  });

  return NextResponse.json({
    granted: gate.allowed,
    reason: gate.error || gate.warningMessage || "Access granted",
    studentName: student.fullName,
    seatCode: student.activeMembership?.seatCode || null,
  });
}
