import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  STUDENT_CHOOSER_COOKIE_NAME,
  STUDENT_DEVICE_PREF_COOKIE_NAME,
  STUDENT_OTP_COOKIE_NAME,
  attachStudentDeviceCookie,
  attachStudentSessionCookie,
  createDbStudentSession,
  parseCookieFromRequest,
  verifyChooserToken,
} from "@/lib/student-auth";
import { enforceStudentDeviceAdmission } from "@/lib/student-device-guard";

export async function POST(request: Request) {
  const chooserRaw = parseCookieFromRequest(request, STUDENT_CHOOSER_COOKIE_NAME);
  if (!chooserRaw) {
    return NextResponse.json(
      { success: false, error: "Profile selection expired. Please verify your phone again." },
      { status: 401 }
    );
  }

  const chooser = verifyChooserToken(chooserRaw);
  if (!chooser) {
    return NextResponse.json(
      { success: false, error: "Profile selection expired. Please sign in again." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    studentId?: string;
    tenantId?: string;
    sharedDevice?: boolean;
    studentCodeChallenge?: string;
  } | null;

  const target = chooser.profiles.find(
    (p) =>
      p.studentId === body?.studentId &&
      (!body?.tenantId || p.tenantId === body.tenantId)
  );
  if (!target) {
    return NextResponse.json(
      { success: false, error: "Choose one of the verified profiles on your number." },
      { status: 400 }
    );
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const stuIdx = db.students.findIndex(
      (s) => s.id === target.studentId && (s.tenantId || "tenant-apex") === target.tenantId
    );
    if (stuIdx === -1) {
      return NextResponse.json({ success: false, error: "Student profile unavailable." }, { status: 404 });
    }
    const student = db.students[stuIdx];
    if (student.status === "BLOCKED" || student.studentAppBlocked) {
      return NextResponse.json(
        { success: false, error: "Access paused. Contact your library desk." },
        { status: 403 }
      );
    }

    const idleDays = student.lastSignedInAt
      ? Math.floor((Date.now() - Date.parse(student.lastSignedInAt)) / 86_400_000)
      : 0;
    if (idleDays > 90) {
      const codeInput = (body?.studentCodeChallenge || "").trim().toUpperCase();
      if (!codeInput) {
        return NextResponse.json({
          success: true,
          requiresStudentCode: true,
          message: "Confirm your student code because this account has been idle over 90 days.",
        });
      }
      if (codeInput !== student.studentCode.toUpperCase()) {
        return NextResponse.json(
          { success: false, error: "Student code did not match. Ask the library desk." },
          { status: 401 }
        );
      }
    }

    const deviceCheck = await enforceStudentDeviceAdmission({
      db,
      student,
      tenantId: target.tenantId,
      request,
      role: target.role,
      flowLabel: "profile sign-in",
    });
    if (!deviceCheck.allowed) return deviceCheck.response;

    const { session, token, deviceId } = createDbStudentSession(db, {
      studentId: student.id,
      tenantId: target.tenantId,
      phone: chooser.phone,
      request,
      sharedDevice: Boolean(body?.sharedDevice),
      role: target.role,
      guardianLinkId: target.guardianLinkId,
      existingDeviceId: deviceCheck.deviceId,
    });

    const nowIso = new Date().toISOString();
    db.students[stuIdx] = {
      ...student,
      lastSignedInAt: nowIso,
      lastActivatedAt: student.lastActivatedAt || nowIso,
    };

    appendAuditLog(db, {
      tenantId: target.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_OTP_VERIFY",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Profile selected from chooser (${target.role}) on ${session.deviceLabel}`,
    });

    await saveDatabase(db);

    const res = NextResponse.json({
      success: true,
      student: {
        id: student.id,
        fullName: student.fullName,
        studentCode: student.studentCode,
        status: student.status,
        role: target.role,
      },
    });
    attachStudentSessionCookie(res, token, body?.sharedDevice ? 60 * 60 * 12 : undefined);
    attachStudentDeviceCookie(res, deviceId);
    res.cookies.set(STUDENT_DEVICE_PREF_COOKIE_NAME, `${target.tenantId}:${student.id}`, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 90,
    });
    res.cookies.set(STUDENT_CHOOSER_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    res.cookies.set(STUDENT_OTP_COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  });
}
