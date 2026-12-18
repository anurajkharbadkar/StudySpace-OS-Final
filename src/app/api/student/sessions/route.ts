import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  clearStudentSessionCookie,
  revokeSingleStudentSessionInDb,
  validateStudentSessionInDb,
} from "@/lib/student-auth";

export async function GET(request: Request) {
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db, { allowWhenAppDisabled: true });
  if (!auth.valid || !auth.student || !auth.cookiePayload) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const sessions = (db.studentSessions || [])
    .filter(
      (s) =>
        s.studentId === auth.student!.id &&
        s.tenantId === auth.cookiePayload!.tenantId &&
        !s.revokedAt &&
        Date.parse(s.expiresAt) > Date.now()
    )
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .map((s) => ({
      id: s.id,
      deviceId: s.deviceId,
      deviceLabel: s.deviceLabel,
      city: s.city || null,
      sharedDevice: Boolean(s.sharedDevice),
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(auth.cookiePayload?.sessionId && s.id === auth.cookiePayload.sessionId),
    }));

  return NextResponse.json({ success: true, sessions });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const body = (await request.json().catch(() => null)) as { sessionId?: string } | null;
  const targetSessionId = searchParams.get("sessionId") || body?.sessionId;

  if (!targetSessionId) {
    return NextResponse.json({ success: false, error: "sessionId is required." }, { status: 400 });
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db, { allowWhenAppDisabled: true });
    if (!auth.valid || !auth.student || !auth.cookiePayload) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const revoked = revokeSingleStudentSessionInDb(
      db,
      targetSessionId,
      auth.student.id,
      auth.student.id
    );
    if (!revoked) {
      return NextResponse.json({ success: false, error: "Session not found." }, { status: 404 });
    }

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_SESSION_REVOKED",
      entityType: "STUDENT",
      entityId: auth.student.id,
      details: `Student signed out device session ${targetSessionId}`,
    });
    await saveDatabase(db);

    const isCurrent = auth.cookiePayload.sessionId === targetSessionId;
    const res = NextResponse.json({ success: true, signedOutCurrent: isCurrent });
    if (isCurrent) clearStudentSessionCookie(res);
    return res;
  });
}
