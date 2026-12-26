import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { getTenantSubscriptionState } from "@/lib/domain/tenant-meta";
import { isModuleIncludedInSubscription } from "@/lib/domain/subscription-plans";
import type { Notice } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  if (
    !contextHasPermission(sec, "STUDENT_APP_VIEW") &&
    !contextHasPermission(sec, "STUDENT_BROADCAST") &&
    !contextHasPermission(sec, "SETTINGS_MODIFY")
  ) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const db = await getTenantDatabase(sec.tenantId);
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "notices");
  if (modBlocked) return modBlocked;
  const notices = (db.notices || []).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  return NextResponse.json({ success: true, notices });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    if (
      !contextHasPermission(sec, "STUDENT_BROADCAST") &&
      !contextHasPermission(sec, "STUDENT_APP_SETTINGS")
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as {
      title?: string;
      body?: string;
      category?: Notice["category"];
      audienceBranchId?: string;
      audienceShiftId?: string;
      expiresAt?: string;
      notifyStudents?: boolean;
    } | null;

    const title = body?.title?.trim();
    const content = body?.body?.trim();
    if (!title || !content) {
      return NextResponse.json(
        { success: false, error: "Notice title and body are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "notices");
    if (modBlocked) return modBlocked;
    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const addons = getTenantSubscriptionState(db, sec.tenantId)?.addons ?? [];
    const hasStudentAppAccess = isModuleIncludedInSubscription({
      key: "studentApp",
      tier: tenant?.subscriptionPlan,
      addons,
    }).included;
    if (!hasStudentAppAccess) {
      return NextResponse.json(
        {
          success: false,
          code: "PLAN_UPGRADE_REQUIRED",
          error:
            "In-App Student Noticeboard requires the Scale plan or Public Student Portal add-on.",
        },
        { status: 403 }
      );
    }
    const nowIso = new Date().toISOString();
    const notice: Notice = {
      id: `not-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      tenantId: sec.tenantId,
      branchId: body?.audienceBranchId || undefined,
      title: title.slice(0, 120),
      body: content.slice(0, 1200),
      category: body?.category || "GENERAL",
      audienceBranchId: body?.audienceBranchId || undefined,
      audienceShiftId: body?.audienceShiftId || undefined,
      publishAt: nowIso,
      expiresAt: body?.expiresAt || undefined,
      createdBy: sec.userName,
      readByStudentIds: [],
      createdAt: nowIso,
    };

    db.notices = [notice, ...(db.notices || [])].slice(0, 300);

    let notifiedCount = 0;
    if (body?.notifyStudents) {
      const recipients = db.students.filter(
        (s) =>
          (s.tenantId || "tenant-apex") === sec.tenantId &&
          s.status !== "EXITED" &&
          s.status !== "INACTIVE" &&
          s.status !== "BLOCKED" &&
          (!notice.audienceBranchId || s.branchId === notice.audienceBranchId) &&
          (!notice.audienceShiftId || s.activeMembership?.shiftId === notice.audienceShiftId)
      );
      for (const st of recipients) {
        const res = await dispatchStudentNotification({
          db,
          tenantId: sec.tenantId,
          student: st,
          event: "NOTICE_PUBLISHED",
          template: "NOTICE_PUBLISHED",
          title: notice.title,
          fields: { body: `${notice.title}: ${notice.body}` },
          isServiceEvent: notice.category === "HOLIDAY" || notice.category === "MAINTENANCE",
          preferredChannel: "IN_APP",
        });
        if (res.sentInApp) notifiedCount++;
      }
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "STUDENT_NOTICE_PUBLISH",
      entityType: "TENANT",
      entityId: notice.id,
      details: `Published notice "${notice.title}" (${notice.category})`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, notice, notifiedCount }, { status: 201 });
  });
}
