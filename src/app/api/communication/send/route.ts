import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import {
  WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA,
  buildStudentTemplateContext,
  getCommunicationTemplates,
  getMonthlyWhatsAppApiUsageCount,
  interpolateCommunicationTemplate,
} from "@/lib/domain/communication";
import {
  dispatchStudentNotification,
  getIstDateIso,
  hasActiveConsentForPurpose,
} from "@/lib/domain/notifications";
import { isModuleIncludedInSubscription } from "@/lib/domain/subscription-plans";
import {
  getStudentAppSettings,
  getTenantExtensionMeta,
  getTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import { buildNotificationLogEntry } from "@/lib/providers/messaging";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import type { ReminderLog } from "@/types";

function mapTemplateKeyToReminderKind(key: string): ReminderLog["kind"] {
  const upper = key.toUpperCase();
  if (upper.includes("OVERSTAY")) return "OVERSTAY";
  if (upper.includes("EXPIR")) return "EXPIRY";
  if (upper.includes("DUE")) return "DUES";
  return "GENERAL";
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const sec = auth.context;
    if (
      sec.canonicalRole === "PLATFORM_ADMIN" ||
      (!contextHasPermission(sec, "STUDENT_BROADCAST") &&
        !contextHasPermission(sec, "PAYMENT_COLLECT") &&
        !contextHasPermission(sec, "ADMISSION_CREATE") &&
        !contextHasPermission(sec, "SETTINGS_MODIFY"))
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as {
      studentIds?: string[];
      channel?: "WA_ME" | "WHATSAPP_API" | "IN_APP";
      templateId?: string;
      locale?: "en" | "hi" | "mr";
      customText?: string;
      title?: string;
    } | null;

    const studentIds = Array.isArray(body?.studentIds)
      ? Array.from(new Set(body.studentIds.filter((id) => typeof id === "string" && id.trim())))
          .slice(0, 100)
      : [];
    if (studentIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Select at least one member." },
        { status: 400 }
      );
    }

    const channel =
      body?.channel === "WHATSAPP_API" || body?.channel === "IN_APP"
        ? body.channel
        : "WA_ME";

    const db = await getDatabase();
    if (!db.notificationLogs) db.notificationLogs = [];
    if (!db.reminderLogs) db.reminderLogs = [];

    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const subState = getTenantSubscriptionState(db, sec.tenantId);
    const addons = subState?.addons ?? [];
    const hasWhatsAppPack = addons.includes("WHATSAPP_PACK");
    const hasStudentAppAccess = isModuleIncludedInSubscription({
      key: "studentApp",
      tier: tenant?.subscriptionPlan,
      addons,
    }).included;

    if (channel === "WHATSAPP_API" && !hasWhatsAppPack) {
      return NextResponse.json(
        {
          success: false,
          code: "PLAN_UPGRADE_REQUIRED",
          error:
            "Official WhatsApp API dispatch requires the WhatsApp Automation Pack add-on. Use Open WhatsApp (wa.me) instead.",
        },
        { status: 403 }
      );
    }
    if (channel === "IN_APP" && !hasStudentAppAccess) {
      return NextResponse.json(
        {
          success: false,
          code: "PLAN_UPGRADE_REQUIRED",
          error: "In-App notices require the Scale plan or Student Portal add-on.",
        },
        { status: 403 }
      );
    }

    const appSettings = getStudentAppSettings(db, sec.tenantId);
    const libraryName =
      appSettings.branding.displayName || tenant?.name || "StudySpace Library";
    const upiId = appSettings.paymentGateway.upiId || "";
    const wifiDetails =
      appSettings.allowedWifiSsids?.filter(Boolean).join(" / ") || "";
    const todayIso = getIstDateIso();
    const templates = getCommunicationTemplates(db, sec.tenantId);
    const matchedTemplate =
      templates.find((t) => t.id === body?.templateId) ||
      templates.find((t) => t.id === "tpl-general-checkin") ||
      templates[0];

    const customOverrideText = body?.customText?.trim();
    const purpose = matchedTemplate?.purpose || "WHATSAPP_SERVICE";

    const meta = getTenantExtensionMeta(db, sec.tenantId);
    const creditWalletPaise = meta.creditWalletPaise ?? 50000;
    const monthlyApiSentCount = getMonthlyWhatsAppApiUsageCount(
      db,
      sec.tenantId,
      todayIso.slice(0, 7)
    );

    if (
      channel === "WHATSAPP_API" &&
      monthlyApiSentCount >= WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA
    ) {
      return NextResponse.json(
        {
          success: false,
          error: `Monthly WhatsApp Automation Pack quota (${WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA} messages) reached. Use Open WhatsApp (wa.me) for manual sends.`,
        },
        { status: 402 }
      );
    }

    let sentCount = 0;
    let skippedConsentCount = 0;
    let skippedQuietOrCapCount = 0;
    let failedCount = 0;
    let primaryWaUrl: string | null = null;
    const nowIso = new Date().toISOString();

    for (const sid of studentIds) {
      const student = (db.students ?? []).find(
        (s) => (s.tenantId || "tenant-apex") === sec.tenantId && s.id === sid
      );
      if (!student) continue;
      if (
        sec.branchAccessMode === "LOCKED" &&
        sec.defaultBranchId &&
        student.branchId !== sec.defaultBranchId
      ) {
        continue;
      }

      const locale =
        body?.locale ||
        student.preferredLocale ||
        appSettings.languages.defaultLocale ||
        "en";

      const ctx = buildStudentTemplateContext({
        student,
        libraryName,
        upiId,
        wifiDetails,
        portalLink: "/student/login",
        todayIso,
      });

      const templateBody =
        matchedTemplate?.bodies[locale] ||
        matchedTemplate?.bodies.en ||
        "Hello {{memberName}}, message from {{libraryName}}.";

      const resolvedText = (
        customOverrideText
          ? interpolateCommunicationTemplate(customOverrideText, ctx)
          : interpolateCommunicationTemplate(templateBody, ctx)
      ).slice(0, 1500);

      const hasConsent = hasActiveConsentForPurpose(
        db,
        sec.tenantId,
        student.id,
        purpose
      );

      if (channel !== "IN_APP" && !hasConsent) {
        skippedConsentCount++;
        continue;
      }

      if (channel === "WA_ME") {
        const waUrl = buildWhatsAppUrl(student.phone, resolvedText);
        if (!waUrl) {
          failedCount++;
          continue;
        }
        if (!primaryWaUrl) primaryWaUrl = waUrl;
        sentCount++;

        const kind = mapTemplateKeyToReminderKind(matchedTemplate?.key || "GENERAL");
        const reminderEntry: ReminderLog = {
          id: `rem-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          tenantId: sec.tenantId,
          studentId: student.id,
          studentName: student.fullName,
          membershipId: student.activeMembership?.id,
          kind,
          channel: "WHATSAPP",
          locale,
          providerId: "wa-me-manual",
          sentBy: sec.userName,
          sentAt: nowIso,
        };
        db.reminderLogs.unshift(reminderEntry);
        db.notificationLogs.unshift(
          buildNotificationLogEntry({
            tenantId: sec.tenantId,
            studentId: student.id,
            phone: student.phone,
            event: matchedTemplate?.key || "GENERAL_REMINDER",
            channel: "WHATSAPP",
            locale,
            template: matchedTemplate?.name || "QUICK_WA_ME",
            title: body?.title?.trim() || matchedTemplate?.name || "WhatsApp Quick Send",
            body: resolvedText,
            status: "SENT",
            isServiceEvent: purpose === "WHATSAPP_SERVICE",
            providerId: "wa-me-manual",
          })
        );
      } else {
        const templateKey = matchedTemplate?.key || "GENERAL_REMINDER";
        const res = await dispatchStudentNotification({
          db,
          tenantId: sec.tenantId,
          student,
          event: templateKey,
          template: templateKey,
          title: body?.title?.trim() || matchedTemplate?.name || "Library Update",
          fields: {
            library: libraryName,
            amount: ctx.dueAmount || "₹0",
            seat: ctx.seatCode || "desk",
            shiftName: ctx.shiftName || "Shift",
            endDate: ctx.expiryDate || todayIso,
            daysLeft: ctx.daysRemaining || "0",
            body: resolvedText,
          },
          isServiceEvent: purpose === "WHATSAPP_SERVICE",
          allowMarketing: purpose === "WHATSAPP_MARKETING",
          preferredChannel: channel === "IN_APP" ? "IN_APP" : "WHATSAPP",
        });

        if (res.sentExternal || (channel === "IN_APP" && res.sentInApp)) {
          sentCount++;
        } else if (res.status === "SKIPPED_CONSENT") {
          skippedConsentCount++;
        } else if (res.status === "SKIPPED_QUIET" || res.status === "SKIPPED_CAP") {
          skippedQuietOrCapCount++;
        } else {
          failedCount++;
        }
      }
    }

    const remainingCredits = creditWalletPaise;
    const nextMonthlyApiSentCount =
      channel === "WHATSAPP_API" ? monthlyApiSentCount + sentCount : monthlyApiSentCount;

    db.reminderLogs = db.reminderLogs.slice(0, 500);
    db.notificationLogs = db.notificationLogs.slice(0, 500);

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "WHATSAPP_REMINDER",
      entityType: "TENANT",
      entityId: matchedTemplate?.id || "communication-send",
      details: `Dispatched ${channel} message (${matchedTemplate?.name || "Custom"}) to ${sentCount} member(s)`,
      afterState: {
        channel,
        sentCount,
        skippedConsentCount,
        skippedQuietOrCapCount,
        failedCount,
      },
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      channel,
      sentCount,
      skippedConsentCount,
      skippedQuietOrCapCount,
      failedCount,
      waUrl: primaryWaUrl,
      creditWalletPaise: remainingCredits,
      monthlyApiSentCount: nextMonthlyApiSentCount,
      monthlyUtilityQuota: WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA,
    });
  });
}
