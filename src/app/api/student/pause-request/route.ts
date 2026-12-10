import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentSession } from "@/lib/student-auth";

export async function POST(request: Request) {
  const session = getStudentSession(request);
  if (!session) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      fromDate?: string;
      toDate?: string;
      reason?: string;
    } | null;

    const fromDate = typeof body?.fromDate === "string" ? body.fromDate.trim() : "";
    const toDate = typeof body?.toDate === "string" ? body.toDate.trim() : "";
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate) || toDate < fromDate) {
      return NextResponse.json(
        { success: false, error: "Valid pause start and end dates (YYYY-MM-DD) are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.id === session.studentId && (s.tenantId || "tenant-apex") === session.tenantId
    );
    if (!student || !student.activeMembership) {
      return NextResponse.json(
        { success: false, error: "No active membership available to pause." },
        { status: 404 }
      );
    }

    const plan = db.plans.find((p) => p.id === student.activeMembership?.planId);
    const maxPause = plan?.maxPauseDays ?? 30;
    const requestedDays =
      Math.round((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000) + 1;
    if (requestedDays > maxPause) {
      return NextResponse.json(
        {
          success: false,
          error: `Requested ${requestedDays} pause day(s) exceeds plan limit of ${maxPause} day(s).`,
        },
        { status: 400 }
      );
    }

    appendAuditLog(db, {
      tenantId: session.tenantId,
      actorId: student.id,
      actorName: student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "PAUSE_REQUEST",
      entityType: "MEMBERSHIP",
      entityId: student.activeMembership.id,
      details: `Student pause request (${fromDate} to ${toDate}, ${requestedDays}d): ${reason || "Personal reason"}`,
      afterState: { fromDate, toDate, requestedDays, reason },
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      message: `Pause request submitted for ${requestedDays} day(s). Desk approval pending.`,
      requestedDays,
    });
  });
}
