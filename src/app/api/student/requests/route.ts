import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { isModuleEnabled } from "@/lib/domain/tenant-meta";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authenticateStudentRequest, validateStudentSessionInDb } from "@/lib/student-auth";
import { createStudentRequestInDb } from "@/lib/domain/student-requests";
import type { StudentRequestType } from "@/types";

const VALID_TYPES = new Set<StudentRequestType>([
  "PAUSE_PASS",
  "RESUME_EARLY",
  "SEAT_CHANGE",
  "SHIFT_CHANGE",
  "RENEW",
  "LOCKER",
  "UPDATE_DETAILS",
  "ATTENDANCE_CORRECTION",
  "REFUND",
  "COMPLAINT",
  "LEAVE_LIBRARY",
]);

export async function GET(request: Request) {
  const sessionCheck = await authenticateStudentRequest(request);
  if (!sessionCheck.authorized) return sessionCheck.response;
  const { auth } = sessionCheck;

  const db = await getTenantDatabase(auth.cookiePayload.tenantId);
  if (!isModuleEnabled(db, auth.cookiePayload.tenantId, "studentApp")) {
    return NextResponse.json({ success: true, requests: [] });
  }
  const requests = (db.studentRequests || [])
    .filter((r) => r.studentId === auth.student!.id)
    .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));

  return NextResponse.json({ success: true, requests });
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
    const appBlocked = requireModuleEnabled(db, auth.cookiePayload.tenantId, "studentApp");
    if (appBlocked) return appBlocked;

    const body = (await request.json().catch(() => null)) as {
      type?: StudentRequestType;
      title?: string;
      payload?: Record<string, unknown>;
    } | null;

    if (!body?.type || !VALID_TYPES.has(body.type)) {
      return NextResponse.json(
        { success: false, error: "Valid request type is required." },
        { status: 400 }
      );
    }

    const created = createStudentRequestInDb({
      db,
      tenantId: auth.cookiePayload.tenantId,
      student: auth.student,
      type: body.type,
      title: body.title,
      payload: body.payload && typeof body.payload === "object" ? body.payload : {},
    });

    if (!created.ok || !created.request) {
      return NextResponse.json(
        { success: false, error: created.error || "Unable to create request." },
        { status: created.statusCode }
      );
    }

    appendAuditLog(db, {
      tenantId: auth.cookiePayload.tenantId,
      actorId: auth.student.id,
      actorName: auth.student.fullName,
      actorRole: "FRONT_DESK_OPERATOR",
      action: "STUDENT_REQUEST_CREATE",
      entityType: "STUDENT",
      entityId: auth.student.id,
      details: `Student submitted ${created.request.type}: ${created.request.title}`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, request: created.request }, { status: 201 });
  });
}
