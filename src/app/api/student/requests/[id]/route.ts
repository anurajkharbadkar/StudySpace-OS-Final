import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { transitionStudentRequestInDb } from "@/lib/domain/student-requests";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const req = (db.studentRequests || []).find(
    (r) =>
      r.id === decodeURIComponent(id) &&
      r.tenantId === auth.cookiePayload!.tenantId &&
      r.studentId === auth.student!.id
  );
  if (!req) {
    return NextResponse.json({ success: false, error: "Request not found." }, { status: 404 });
  }
  return NextResponse.json({ success: true, request: req });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const requestId = decodeURIComponent(id);

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const existing = (db.studentRequests || []).find(
      (r) =>
        r.id === requestId &&
        r.tenantId === auth.cookiePayload!.tenantId &&
        r.studentId === auth.student!.id
    );
    if (!existing) {
      return NextResponse.json({ success: false, error: "Request not found." }, { status: 404 });
    }

    const body = (await request.json().catch(() => null)) as {
      action?: "WITHDRAW" | "COMMENT";
      reason?: string;
      commentText?: string;
    } | null;

    if (body?.action !== "WITHDRAW" && body?.action !== "COMMENT") {
      return NextResponse.json(
        { success: false, error: "Action must be WITHDRAW or COMMENT." },
        { status: 400 }
      );
    }

    const res = transitionStudentRequestInDb({
      db,
      tenantId: auth.cookiePayload.tenantId,
      requestId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorType: "STUDENT",
      action: body.action,
      reason: body.reason,
      commentText: body.commentText,
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: res.error }, { status: res.statusCode });
    }

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_REQUEST_UPDATE",
      entityType: "STUDENT",
      entityId: auth.student.id,
      details: `Student ${body.action === "WITHDRAW" ? "withdrew" : "commented on"} request ${existing.id}`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, request: res.request });
  });
}
