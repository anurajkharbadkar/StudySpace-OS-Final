import type {
  ConsentRecord,
  NotificationLog,
  Student,
  StudySpaceDatabase,
} from "@/types";
import { getCommunicationAutomationConfig } from "./communication";
import { getStudentAppSettings } from "./tenant-meta";
import {
  buildNotificationLogEntry,
  renderNotificationTemplateText,
  resolveMessageProvider,
} from "../providers/messaging";

const IST_OFFSET_MS = 330 * 60_000;

export function getCurrentIstHour(nowMs = Date.now()): number {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  return ist.getUTCHours();
}

export function getIstDateIso(nowMs = Date.now()): string {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10);
}

export function isInIstQuietHours(
  nowMs: number,
  startHourIst = 21,
  endHourIst = 7
): boolean {
  const hr = getCurrentIstHour(nowMs);
  if (startHourIst > endHourIst) {
    // Overnight window e.g. 21 -> 07
    return hr >= startHourIst || hr < endHourIst;
  }
  if (startHourIst < endHourIst) {
    return hr >= startHourIst && hr < endHourIst;
  }
  return false;
}

export function hasActiveConsentForPurpose(
  db: StudySpaceDatabase,
  tenantId: string,
  studentId: string,
  purpose: ConsentRecord["purpose"]
): boolean {
  const records = (db.consentRecords || [])
    .filter((c) => c.tenantId === tenantId && c.studentId === studentId && c.purpose === purpose)
    .sort((a, b) => Date.parse(b.givenAt) - Date.parse(a.givenAt));

  if (records.length === 0) {
    // Operational service reminders default-allow unless explicitly withdrawn; marketing requires explicit consent
    return purpose === "WHATSAPP_SERVICE";
  }

  const latest = records[0];
  return !latest.withdrawnAt;
}

export interface DispatchStudentNotificationInput {
  db: StudySpaceDatabase;
  tenantId: string;
  student: Student;
  event: string;
  template: string;
  title: string;
  fields: Record<string, string>;
  isServiceEvent: boolean;
  allowMarketing?: boolean;
  bypassQuietHours?: boolean;
  preferredChannel?: "WHATSAPP" | "SMS" | "IN_APP";
  nowMs?: number;
}

export interface DispatchStudentNotificationResult {
  sentExternal: boolean;
  sentInApp: boolean;
  status: NotificationLog["status"];
  logsAdded: NotificationLog[];
}

/**
 * Unified student notification dispatcher enforcing:
 * - DPDP consent opt-out (`WHATSAPP_SERVICE` / `WHATSAPP_MARKETING`)
 * - IST Quiet Hours (default 9 PM - 7 AM; receipts & OTP exempt)
 * - Weekly non-service frequency cap (default <= 2/week)
 * - Same-day dedupe for identical event
 * - Localized en/hi/mr template rendering
 * - WhatsApp -> SMS retry for urgent service events
 * - Automatic guardian CC for minors with verified GuardianLink
 */
export async function dispatchStudentNotification(
  input: DispatchStudentNotificationInput
): Promise<DispatchStudentNotificationResult> {
  const nowMs = input.nowMs ?? Date.now();
  const todayIso = getIstDateIso(nowMs);
  const { db, tenantId, student } = input;
  const settings = getStudentAppSettings(db, tenantId);
  const locale = student.preferredLocale || settings.languages.defaultLocale || "en";
  const logsAdded: NotificationLog[] = [];

  if (!db.notificationLogs) db.notificationLogs = [];

  // Same-day dedupe per student + event (skip for transactional receipts/request comments that happen multiple times)
  if (!input.isServiceEvent) {
    const alreadySentToday = db.notificationLogs.some(
      (l) =>
        l.tenantId === tenantId &&
        l.studentId === student.id &&
        l.event === input.event &&
        l.sentAt.slice(0, 10) === todayIso &&
        (l.status === "SENT" || l.status === "DELIVERED")
    );
    if (alreadySentToday) {
      return { sentExternal: false, sentInApp: false, status: "SKIPPED_CAP", logsAdded };
    }
  }

  const bodyText = renderNotificationTemplateText({
    template: input.template,
    locale,
    fields: {
      library: settings.branding.displayName || "StudySpace Library",
      ...input.fields,
    },
  });

  // Always record IN_APP feed copy for service events and general non-suppressed notices
  const inAppEntry = buildNotificationLogEntry({
    tenantId,
    studentId: student.id,
    phone: student.phone,
    event: input.event,
    channel: "IN_APP",
    locale,
    template: input.template,
    title: input.title,
    body: bodyText,
    status: "DELIVERED",
    isServiceEvent: input.isServiceEvent,
  });

  const requiredConsent: ConsentRecord["purpose"] = input.allowMarketing
    ? "WHATSAPP_MARKETING"
    : "WHATSAPP_SERVICE";
  const hasConsent = hasActiveConsentForPurpose(db, tenantId, student.id, requiredConsent);

  if (input.preferredChannel === "IN_APP") {
    db.notificationLogs.unshift(inAppEntry);
    logsAdded.push(inAppEntry);
    return { sentExternal: false, sentInApp: true, status: "DELIVERED", logsAdded };
  }

  if (!hasConsent) {
    const skipped = buildNotificationLogEntry({
      tenantId,
      studentId: student.id,
      phone: student.phone,
      event: input.event,
      channel: "WHATSAPP",
      locale,
      template: input.template,
      title: input.title,
      body: bodyText,
      status: "SKIPPED_CONSENT",
      isServiceEvent: input.isServiceEvent,
    });
    db.notificationLogs.unshift(skipped);
    logsAdded.push(skipped);

    if (input.isServiceEvent) {
      db.notificationLogs.unshift(inAppEntry);
      logsAdded.push(inAppEntry);
      return { sentExternal: false, sentInApp: true, status: "SKIPPED_CONSENT", logsAdded };
    }
    return { sentExternal: false, sentInApp: false, status: "SKIPPED_CONSENT", logsAdded };
  }

  // Enforce IST quiet hours for non-receipt / non-OTP outbound notifications
  const isReceiptOrOtp =
    input.bypassQuietHours ||
    input.event === "PAYMENT_RECEIPT" ||
    input.event === "OTP_LOGIN";

  if (
    !isReceiptOrOtp &&
    isInIstQuietHours(nowMs, settings.quietHours.startHourIst, settings.quietHours.endHourIst)
  ) {
    const skipped = buildNotificationLogEntry({
      tenantId,
      studentId: student.id,
      phone: student.phone,
      event: input.event,
      channel: "WHATSAPP",
      locale,
      template: input.template,
      title: input.title,
      body: bodyText,
      status: "SKIPPED_QUIET",
      isServiceEvent: input.isServiceEvent,
    });
    db.notificationLogs.unshift(skipped);
    logsAdded.push(skipped);

    if (input.isServiceEvent) {
      db.notificationLogs.unshift(inAppEntry);
      logsAdded.push(inAppEntry);
      return { sentExternal: false, sentInApp: true, status: "SKIPPED_QUIET", logsAdded };
    }
    return { sentExternal: false, sentInApp: false, status: "SKIPPED_QUIET", logsAdded };
  }

  // Enforce weekly frequency cap on non-service reminders
  if (!input.isServiceEvent) {
    const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
    const recentNonServiceCount = db.notificationLogs.filter(
      (l) =>
        l.tenantId === tenantId &&
        l.studentId === student.id &&
        !l.isServiceEvent &&
        l.channel !== "IN_APP" &&
        (l.status === "SENT" || l.status === "DELIVERED") &&
        Date.parse(l.sentAt) >= sevenDaysAgoMs
    ).length;

    const weeklyCap = Math.max(1, settings.quietHours.weeklyNonServiceCap ?? 2);
    if (recentNonServiceCount >= weeklyCap) {
      const capped = buildNotificationLogEntry({
        tenantId,
        studentId: student.id,
        phone: student.phone,
        event: input.event,
        channel: "WHATSAPP",
        locale,
        template: input.template,
        title: input.title,
        body: bodyText,
        status: "SKIPPED_CAP",
        isServiceEvent: false,
      });
      db.notificationLogs.unshift(capped);
      logsAdded.push(capped);
      return { sentExternal: false, sentInApp: false, status: "SKIPPED_CAP", logsAdded };
    }
  }

  // Dispatch external message (WhatsApp primary -> SMS fallback on failure for service events)
  const primaryCh: "WHATSAPP" | "SMS" = input.preferredChannel === "SMS" ? "SMS" : "WHATSAPP";
  let delivery = await resolveMessageProvider(primaryCh).sendTemplateMessage({
    phone: student.phone,
    channel: primaryCh,
    template: input.template,
    params: input.fields,
    locale,
    bodyText,
  });
  let finalChannel: "WHATSAPP" | "SMS" = primaryCh;

  if (!delivery.ok && input.isServiceEvent && primaryCh === "WHATSAPP") {
    finalChannel = "SMS";
    delivery = await resolveMessageProvider("SMS").sendTemplateMessage({
      phone: student.phone,
      channel: "SMS",
      template: input.template,
      params: input.fields,
      locale,
      bodyText,
    });
  }

  const extLog = buildNotificationLogEntry({
    tenantId,
    studentId: student.id,
    phone: student.phone,
    event: input.event,
    channel: finalChannel,
    locale,
    template: input.template,
    title: input.title,
    body: bodyText,
    status: delivery.ok ? "SENT" : "FAILED",
    isServiceEvent: input.isServiceEvent,
    providerId: delivery.providerId,
    errorReason: delivery.error,
  });

  db.notificationLogs.unshift(extLog, inAppEntry);
  logsAdded.push(extLog, inAppEntry);

  // ST-N07: Minor guardian CC on receipts, expiry & overstay
  const commAutomation = getCommunicationAutomationConfig(db, tenantId);
  if (
    commAutomation.guardianCcForMinors &&
    (student.isMinor || input.event === "PAYMENT_RECEIPT" || input.event === "PASS_EXPIRING" || input.event === "OVERSTAY_ALERT") &&
    delivery.ok
  ) {
    const guardians = (db.guardianLinks || []).filter(
      (g) => g.tenantId === tenantId && g.studentId === student.id && g.canView
    );
    for (const guardian of guardians) {
      if (guardian.phone === student.phone) continue;
      const gRes = await resolveMessageProvider("WHATSAPP").sendTemplateMessage({
        phone: guardian.phone,
        channel: "WHATSAPP",
        template: input.template,
        params: input.fields,
        locale,
        bodyText: `[Guardian Copy — ${student.fullName}] ${bodyText}`,
      });
      const gLog = buildNotificationLogEntry({
        tenantId,
        studentId: student.id,
        phone: guardian.phone,
        event: `${input.event}_GUARDIAN_CC`,
        channel: "WHATSAPP",
        locale,
        template: input.template,
        title: `${input.title} (Guardian Copy)`,
        body: bodyText,
        status: gRes.ok ? "SENT" : "FAILED",
        isServiceEvent: input.isServiceEvent,
        providerId: gRes.providerId,
        errorReason: gRes.error,
      });
      db.notificationLogs.unshift(gLog);
      logsAdded.push(gLog);
    }
  }

  return {
    sentExternal: delivery.ok,
    sentInApp: true,
    status: delivery.ok ? "SENT" : "FAILED",
    logsAdded,
  };
}
