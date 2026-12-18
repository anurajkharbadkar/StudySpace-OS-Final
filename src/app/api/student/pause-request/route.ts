import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import { createStudentRequestInDb } from "@/lib/domain/student-requests";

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
      fromDate?: string;
      toDate?: string;
      reason?: string;
    } | null;

    const fromDate = typeof body?.fromDate === "string" ? body.fromDate.trim() : "";
    const toDate = typeof body?.toDate === "string" ? body.toDate.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    const created = createStudentRequestInDb({
      db,
      tenantId: auth.cookiePayload.tenantId,
      student: auth.student,
      type: "PAUSE_PASS",
      payload: { fromDate, toDate, reason },
    });

    if (!created.ok || !created.request) {
      return NextResponse.json(
        { success: false, error: created.error || "Failed to submit pause request." },
        { status: created.statusCode }
      );
    }

    const requestedDays = Number(created.request.payload.requestedDays || 1);

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "PAUSE_REQUEST",
      entityType: "MEMBERSHIP",
      entityId: auth.student.activeMembership?.id || auth.student.id,
      details: `Student pause request (${fromDate} to ${toDate}, ${requestedDays}d): ${reason || "Personal reason"}`,
      afterState: { fromDate, toDate, requestedDays, reason, requestId: created.request.id },
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      request: created.request,
      message: `Pause request sent (${requestedDays} day(s)). Desk approval pending.`,
      requestedDays,
    });
  });
}
