import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateStudentSessionInDb } from "@/lib/student-auth";

export async function GET(request: Request) {
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const ninetyDaysAgoMs = Date.now() - 90 * 86_400_000;
  const items = (db.notificationLogs || [])
    .filter(
      (n) =>
        n.tenantId === auth.cookiePayload!.tenantId &&
        n.studentId === auth.student!.id &&
        n.channel === "IN_APP" &&
        Date.parse(n.sentAt) >= ninetyDaysAgoMs
    )
    .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));

  return NextResponse.json({ success: true, notifications: items });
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

    const body = (await request.json().catch(() => null)) as { notificationId?: string } | null;
    const nowIso = new Date().toISOString();
    let updated = 0;

    for (const item of db.notificationLogs || []) {
      if (
        item.tenantId === auth.cookiePayload.tenantId &&
        item.studentId === auth.student.id &&
        item.channel === "IN_APP" &&
        !item.readAt &&
        (!body?.notificationId || item.id === body.notificationId)
      ) {
        item.readAt = nowIso;
        updated++;
      }
    }

    if (updated > 0) {
      await saveDatabase(db);
    }

    return NextResponse.json({ success: true, markedCount: updated });
  });
}
