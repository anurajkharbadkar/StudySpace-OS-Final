import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import type { ReminderLog } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getTenantDatabase(auth.context.tenantId);
  return NextResponse.json({
    success: true,
    reminderLogs: (db.reminderLogs || []).slice(0, 100),
  });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as {
      entries?: Array<{
        studentId: string;
        studentName: string;
        membershipId?: string;
        kind?: ReminderLog["kind"];
        locale?: ReminderLog["locale"];
      }>;
    } | null;

    const entries = Array.isArray(body?.entries) ? body!.entries : [];
    if (entries.length === 0) {
      return NextResponse.json(
        { success: false, error: "At least one reminder entry is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const nowIso = new Date().toISOString();
    const created: ReminderLog[] = [];
    const skippedStudentIds: string[] = [];

    const optedOutStudentIds = new Set(
      (db.consentRecords || [])
        .filter(
          (c) =>
            (c.tenantId || "tenant-apex") === sec.tenantId &&
            (c.purpose === "WHATSAPP_SERVICE" || c.purpose === "WHATSAPP_MARKETING") &&
            Boolean(c.withdrawnAt)
        )
        .map((c) => c.studentId)
    );

    for (const item of entries.slice(0, 100)) {
      if (!item.studentId || !item.studentName) continue;
      if (optedOutStudentIds.has(item.studentId)) {
        skippedStudentIds.push(item.studentId);
        continue;
      }
      const log: ReminderLog = {
        id: `rem-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: sec.tenantId,
        studentId: item.studentId,
        studentName: item.studentName,
        membershipId: item.membershipId,
        kind: item.kind || "DUES",
        locale: item.locale || "en",
        channel: "WHATSAPP",
        sentBy: sec.userName,
        sentAt: nowIso,
      };
      created.push(log);
    }

    if (created.length === 0 && skippedStudentIds.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "All selected students have withdrawn WhatsApp consent.",
          skippedOptOutCount: skippedStudentIds.length,
          skippedStudentIds,
        },
        { status: 400 }
      );
    }

    db.reminderLogs = [...created, ...(db.reminderLogs || [])].slice(0, 500);
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "WHATSAPP_REMINDER",
      entityType: "MEMBERSHIP",
      entityId: created[0]?.studentId || sec.tenantId,
      details:
        created.length === 1
          ? `Sent ${created[0].kind} WhatsApp reminder to ${created[0].studentName} (${created[0].locale})`
          : `Sent bulk WhatsApp reminders to ${created.length} students`,
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      count: created.length,
      skippedOptOutCount: skippedStudentIds.length,
      skippedStudentIds,
      logs: created,
    });
  });
}
