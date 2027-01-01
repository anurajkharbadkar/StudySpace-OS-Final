import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import {
  getStudentAppSettings,
  getTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import { isModuleIncludedInSubscription } from "@/lib/domain/subscription-plans";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import {
  dispatchStudentNotification,
  hasActiveConsentForPurpose,
  isInIstQuietHours,
} from "@/lib/domain/notifications";
import { rupeesToPaise } from "@/lib/money";

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "STUDENT_BROADCAST");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;

    const body = (await request.json().catch(() => null)) as {
      filter?: "ALL" | "EXPIRING" | "OVERDUE" | "DUES" | "SHIFT" | "SINGLE";
      shiftId?: string;
      studentId?: string;
      title?: string;
      message?: string;
      channel?: "WHATSAPP" | "SMS" | "IN_APP";
      isMarketing?: boolean;
      previewOnly?: boolean;
    } | null;

    const filter = body?.filter || "ALL";
    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "notices");
    if (modBlocked) return modBlocked;
    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const subState = getTenantSubscriptionState(db, sec.tenantId);
    const addons = subState?.addons ?? [];
    const hasStudentAppAccess = isModuleIncludedInSubscription({
      key: "studentApp",
      tier: tenant?.subscriptionPlan,
      addons,
    }).included;
    const hasWhatsAppPack = addons.includes("WHATSAPP_PACK");
    const requestedChannel = body?.channel || "WHATSAPP";
    if (!body?.previewOnly) {
      if (
        (requestedChannel === "WHATSAPP" || requestedChannel === "SMS") &&
        !hasWhatsAppPack
      ) {
        return NextResponse.json(
          {
            success: false,
            code: "PLAN_UPGRADE_REQUIRED",
            error:
              "WhatsApp and SMS broadcasts require the WhatsApp Automation Pack add-on.",
          },
          { status: 403 }
        );
      }
      if (requestedChannel === "IN_APP" && !hasStudentAppAccess) {
        return NextResponse.json(
          {
            success: false,
            code: "PLAN_UPGRADE_REQUIRED",
            error:
              "In-App Student Portal notices require the Scale plan or Public Student Portal add-on.",
          },
          { status: 403 }
        );
      }
    }
    const settings = getStudentAppSettings(db, sec.tenantId);
    const isMarketing = Boolean(body?.isMarketing);
    const purpose = isMarketing ? "WHATSAPP_MARKETING" : "WHATSAPP_SERVICE";

    const matchingStudents = db.students.filter((st) => {
      if ((st.tenantId || "tenant-apex") !== sec.tenantId) return false;
      if (st.status === "EXITED" || st.status === "INACTIVE" || st.status === "BLOCKED") return false;
      if (filter === "SINGLE") return st.id === body?.studentId;
      if (filter === "EXPIRING") return st.status === "EXPIRING";
      if (filter === "OVERDUE") return st.status === "OVERDUE";
      if (filter === "DUES") {
        const due = st.activeMembership?.balanceDuePaise ?? rupeesToPaise(st.activeMembership?.balanceDue || 0);
        return due > 0;
      }
      if (filter === "SHIFT") {
        return Boolean(body?.shiftId) && st.activeMembership?.shiftId === body?.shiftId;
      }
      return true;
    });

    let eligibleCount = 0;
    let skippedNoConsentCount = 0;

    for (const st of matchingStudents) {
      if (body?.channel === "IN_APP" || hasActiveConsentForPurpose(db, sec.tenantId, st.id, purpose)) {
        eligibleCount++;
      } else {
        skippedNoConsentCount++;
      }
    }

    const inQuietHoursNow = isInIstQuietHours(
      Date.now(),
      settings.quietHours.startHourIst,
      settings.quietHours.endHourIst
    );

    if (body?.previewOnly) {
      return NextResponse.json({
        success: true,
        preview: {
          totalMatched: matchingStudents.length,
          eligibleCount,
          skippedNoConsentCount,
          inQuietHoursNow,
        },
      });
    }

    const title = body?.title?.trim();
    const message = body?.message?.trim();
    if (!title || !message) {
      return NextResponse.json(
        { success: false, error: "Title and message are required." },
        { status: 400 }
      );
    }

    let sentCount = 0;
    let skippedCount = 0;
    const CONCURRENCY = 10;

    for (let i = 0; i < matchingStudents.length; i += CONCURRENCY) {
      const batch = matchingStudents.slice(i, i + CONCURRENCY);
      const settled = await Promise.allSettled(
        batch.map((st) =>
          dispatchStudentNotification({
            db,
            tenantId: sec.tenantId,
            student: st,
            event: "STAFF_BROADCAST",
            template: "STAFF_BROADCAST",
            title,
            fields: { body: message },
            isServiceEvent: !isMarketing && filter === "DUES",
            allowMarketing: isMarketing,
            preferredChannel: body?.channel || "WHATSAPP",
          })
        )
      );
      for (const item of settled) {
        if (item.status === "fulfilled" && (item.value.sentExternal || item.value.sentInApp)) {
          sentCount++;
        } else {
          skippedCount++;
        }
      }
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "WHATSAPP_REMINDER",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Staff broadcast (${filter}): sent=${sentCount}, skipped=${skippedCount}`,
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      sentCount,
      skippedCount,
      skippedNoConsentCount,
    });
  });
}
