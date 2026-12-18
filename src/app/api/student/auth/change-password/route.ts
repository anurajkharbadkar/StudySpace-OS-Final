import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  hashStudentPassword,
  revokeAllStudentSessionsInDb,
  validateStudentPasswordStrength,
  validateStudentSessionInDb,
  verifyStudentPassword,
} from "@/lib/student-auth";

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

    if (auth.isGuardian) {
      return NextResponse.json(
        { success: false, error: "Password changes apply only to the student's own login." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      currentPassword?: string;
      newPassword?: string;
    } | null;

    const newPassword = body?.newPassword || "";
    const strength = validateStudentPasswordStrength(newPassword);
    if (!strength.ok) {
      return NextResponse.json({ success: false, error: strength.error }, { status: 400 });
    }

    const sIdx = db.students.findIndex((s) => s.id === auth.student!.id);
    if (sIdx === -1) {
      return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
    }

    const student = db.students[sIdx];
    if (student.passwordHash) {
      if (!body?.currentPassword || !verifyStudentPassword(body.currentPassword, student.passwordHash)) {
        return NextResponse.json(
          { success: false, error: "Current password is incorrect." },
          { status: 401 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    db.students[sIdx] = {
      ...student,
      passwordHash: hashStudentPassword(newPassword),
      passwordSetAt: nowIso,
    };

    // Keep current session active while signing out other devices on password change
    revokeAllStudentSessionsInDb(db, student.id, {
      revokedBy: student.id,
      reason: "PASSWORD_CHANGED",
      exceptSessionId: auth.cookiePayload.sessionId,
    });

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_PASSWORD_SET",
      entityType: "STUDENT",
      entityId: student.id,
      details: `Student updated portal password from Account settings`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, message: "Password updated." });
  });
}
