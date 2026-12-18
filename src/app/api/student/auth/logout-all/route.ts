import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  clearStudentSessionCookie,
  revokeAllStudentSessionsInDb,
  validateStudentSessionInDb,
} from "@/lib/student-auth";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db, { allowWhenAppDisabled: true });
    if (!auth.valid || !auth.student || !auth.cookiePayload) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const revokedCount = revokeAllStudentSessionsInDb(db, auth.student.id, {
      revokedBy: auth.student.id,
      reason: "STUDENT_SIGN_OUT_EVERYWHERE",
    });

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_SESSION_REVOKED",
      entityType: "STUDENT",
      entityId: auth.student.id,
      details: `Student signed out of all ${revokedCount} active device session(s)`,
    });

    await saveDatabase(db);

    const res = NextResponse.json({ success: true, revokedCount });
    clearStudentSessionCookie(res);
    return res;
  });
}
