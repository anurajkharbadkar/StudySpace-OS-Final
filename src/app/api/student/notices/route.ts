import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings, isModuleEnabled } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { authenticateStudentRequest, validateStudentSessionInDb } from "@/lib/student-auth";
import { getTodayIstDateString } from "@/lib/domain/formatters";

export async function GET(request: Request) {
  const sessionCheck = await authenticateStudentRequest(request);
  if (!sessionCheck.authorized) return sessionCheck.response;
  const { db, auth } = sessionCheck;

  const tenantId = auth.cookiePayload.tenantId;
  const settings = getStudentAppSettings(db, tenantId);
  if (
    !isModuleEnabled(db, tenantId, "studentApp") ||
    !isModuleEnabled(db, tenantId, "notices") ||
    !settings.features.notices
  ) {
    return NextResponse.json({ success: true, notices: [] });
  }

  const nowIso = new Date().toISOString();
  const todayIso = getTodayIstDateString();
  const student = auth.student;
  const studentShiftId = student.activeMembership?.shiftId;

  const notices = (db.notices || [])
    .filter((n) => {
      if (n.tenantId !== tenantId) return false;
      if (n.publishAt > nowIso) return false;
      if (n.expiresAt && n.expiresAt.slice(0, 10) < todayIso) return false;
      if (n.audienceBranchId && student.branchId && n.audienceBranchId !== student.branchId) {
        return false;
      }
      if (n.audienceShiftId && studentShiftId && n.audienceShiftId !== studentShiftId) {
        return false;
      }
      return true;
    })
    .sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt));

  return NextResponse.json({ success: true, notices });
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
    const noticeBlocked = requireModuleEnabled(db, auth.cookiePayload.tenantId, "notices");
    if (noticeBlocked) return noticeBlocked;

    const body = (await request.json().catch(() => null)) as { noticeId?: string } | null;
    if (!body?.noticeId) {
      return NextResponse.json({ success: false, error: "noticeId is required." }, { status: 400 });
    }

    const notice = (db.notices || []).find(
      (n) => n.id === body.noticeId && n.tenantId === auth.cookiePayload!.tenantId
    );
    if (!notice) {
      return NextResponse.json({ success: false, error: "Notice not found." }, { status: 404 });
    }

    if (!notice.readByStudentIds.includes(auth.student.id)) {
      notice.readByStudentIds.push(auth.student.id);
      await saveDatabase(db);
    }

    return NextResponse.json({ success: true, noticeId: notice.id });
  });
}
