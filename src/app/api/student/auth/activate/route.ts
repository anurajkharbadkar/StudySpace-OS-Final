import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  attachStudentDeviceCookie,
  attachStudentSessionCookie,
  createDbStudentSession,
  extractClientIp,
  hashActivationToken,
  hashIpAddress,
  hashStudentPassword,
  normalizeIndianPhone,
  revokeAllStudentSessionsInDb,
  validateStudentPasswordStrength,
} from "@/lib/student-auth";
import { enforceStudentDeviceAdmission } from "@/lib/student-device-guard";

export async function GET(request: Request) {
  const ipHash = hashIpAddress(extractClientIp(request));
  const ipRate = await checkDistributedRateLimit(`activate-get:${ipHash}`, 30, 10 * 60_000);
  if (!ipRate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many activation link attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawToken = searchParams.get("token")?.trim() || "";
  if (!rawToken) {
    return NextResponse.json({ success: false, error: "Activation token required." }, { status: 400 });
  }

  const db = await getDatabase();
  const tokenHash = hashActivationToken(rawToken);
  const link = (db.activationLinks || []).find((al) => al.tokenHash === tokenHash);

  if (!link || link.usedAt || Date.parse(link.expiresAt) <= Date.now()) {
    return NextResponse.json(
      { success: false, error: "Activation link expired or already used. Ask the library desk to resend." },
      { status: 410 }
    );
  }

  const student = db.students.find((s) => s.id === link.studentId && (s.tenantId || "tenant-apex") === link.tenantId);
  if (!student || student.status === "BLOCKED" || student.status === "PENDING" || student.studentAppBlocked) {
    return NextResponse.json(
      {
        success: false,
        error:
          student?.status === "PENDING"
            ? "Student App access activates once your admission is confirmed at the desk."
            : "Student profile unavailable.",
      },
      { status: 403 }
    );
  }

  const tenant = (db.tenants || []).find((t) => t.id === link.tenantId);
  const branch = (db.branches || []).find((b) => b.tenantId === link.tenantId && (b.id === student.branchId || b.isDefault));
  const cleanPhone = normalizeIndianPhone(student.phone);
  const kind = link.kind ?? "STAFF_INVITE";

  return NextResponse.json({
    success: true,
    maskedPhone: `******${cleanPhone.slice(-4)}`,
    firstName: student.fullName.trim().split(/\s+/)[0] || student.fullName,
    libraryName: tenant?.name || "StudySpace Library",
    branchCode: branch?.code || "",
    tenantId: link.tenantId,
    studentId: link.studentId,
    kind,
    phoneConfirmationRequired: kind !== "JOIN_HANDOFF",
    otpRequired: false,
    alreadyHasPassword: Boolean(student.passwordHash),
  });
}

/**
 * Consumes an activation / password-setup or join handoff token to create a verified StudentSession.
 */
export async function POST(request: Request) {
  const ipHash = hashIpAddress(extractClientIp(request));
  const ipRate = await checkDistributedRateLimit(`activate-post:${ipHash}`, 20, 10 * 60_000);
  if (!ipRate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many activation attempts. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    token?: string;
    phoneConfirm?: string;
    password?: string;
    sharedDevice?: boolean;
  } | null;
  const rawToken = body?.token?.trim() || "";
  if (!rawToken) {
    return NextResponse.json({ success: false, error: "Activation token required." }, { status: 400 });
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const tokenHash = hashActivationToken(rawToken);
    const idx = (db.activationLinks || []).findIndex((al) => al.tokenHash === tokenHash);
    if (idx === -1) {
      return NextResponse.json(
        { success: false, error: "Invalid activation link. Sign in with your phone number." },
        { status: 404 }
      );
    }

    const link = db.activationLinks![idx];
    if (link.usedAt || Date.parse(link.expiresAt) <= Date.now()) {
      return NextResponse.json(
        { success: false, error: "Activation link expired or already used. Ask reception for a fresh link." },
        { status: 410 }
      );
    }

    const stuIdx = db.students.findIndex((s) => s.id === link.studentId && (s.tenantId || "tenant-apex") === link.tenantId);
    if (stuIdx === -1) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }
    const student = db.students[stuIdx];
    if (student.status === "BLOCKED" || student.status === "PENDING" || student.studentAppBlocked) {
      return NextResponse.json(
        {
          success: false,
          error:
            student.status === "PENDING"
              ? "Student App access unlocks after your admission is confirmed by reception."
              : "Student access paused.",
        },
        { status: 403 }
      );
    }

    const linkKind = link.kind ?? "STAFF_INVITE";
    const nowIso = new Date().toISOString();
    let passwordHash = student.passwordHash;
    let passwordSetAt = student.passwordSetAt;

    if (linkKind !== "JOIN_HANDOFF") {
      // STAFF_INVITE requires zero-OTP phone ownership confirmation + setting password
      const enteredPhone = normalizeIndianPhone(body?.phoneConfirm || "");
      const registeredPhone = normalizeIndianPhone(student.phone);
      if (enteredPhone.length !== 10 || enteredPhone !== registeredPhone) {
        return NextResponse.json(
          {
            success: false,
            error: "Enter your registered 10-digit mobile number to confirm this setup link.",
          },
          { status: 403 }
        );
      }

      const pwd = body?.password || "";
      const strength = validateStudentPasswordStrength(pwd);
      if (!strength.ok) {
        return NextResponse.json({ success: false, error: strength.error }, { status: 400 });
      }

      passwordHash = hashStudentPassword(pwd);
      passwordSetAt = nowIso;
    } else if (body?.password) {
      const strength = validateStudentPasswordStrength(body.password);
      if (strength.ok) {
        passwordHash = hashStudentPassword(body.password);
        passwordSetAt = nowIso;
      }
    }

    const deviceCheck = await enforceStudentDeviceAdmission({
      db,
      student,
      tenantId: link.tenantId,
      request,
      role: "STUDENT",
      flowLabel: linkKind === "JOIN_HANDOFF" ? "join handoff" : "password setup link",
    });
    if (!deviceCheck.allowed) return deviceCheck.response;

    if (linkKind !== "JOIN_HANDOFF") {
      revokeAllStudentSessionsInDb(db, student.id, {
        revokedBy: student.id,
        reason: "PASSWORD_SETUP_LINK",
      });
    }

    // Mark activation link used (single-use ST-A11)
    db.activationLinks![idx] = { ...link, usedAt: nowIso };
    db.students[stuIdx] = {
      ...student,
      ...(passwordHash ? { passwordHash, passwordSetAt } : {}),
      lastActivatedAt: student.lastActivatedAt || nowIso,
      lastSignedInAt: nowIso,
    };

    const { session, token, deviceId } = createDbStudentSession(db, {
      studentId: student.id,
      tenantId: link.tenantId,
      phone: student.phone,
      request,
      sharedDevice: Boolean(body?.sharedDevice),
      existingDeviceId: deviceCheck.deviceId,
    });

    appendAuditLog(db, {
      tenantId: link.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: linkKind === "JOIN_HANDOFF" ? "STUDENT_OTP_VERIFY" : "STUDENT_PASSWORD_SET",
      entityType: "STUDENT",
      entityId: student.id,
      details:
        linkKind === "JOIN_HANDOFF"
          ? `Activated student portal via join handoff on ${session.deviceLabel}`
          : `Set portal password via single-use 24h invite link on ${session.deviceLabel}`,
    });

    await saveDatabase(db);

    const maxAgeSeconds = Math.max(
      60,
      Math.round((Date.parse(session.expiresAt) - Date.now()) / 1000)
    );
    const res = NextResponse.json({
      success: true,
      student: {
        id: student.id,
        fullName: student.fullName,
        studentCode: student.studentCode,
      },
    });
    attachStudentSessionCookie(res, token, maxAgeSeconds);
    attachStudentDeviceCookie(res, deviceId);
    return res;
  });
}
