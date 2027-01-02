import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import {
  DEFAULT_COMMUNICATION_TEMPLATES,
  WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA,
  getCommunicationAutomationConfig,
  getCommunicationTemplates,
  getMonthlyWhatsAppApiUsageCount,
  pickDefaultTemplateIdForStudent,
  saveCommunicationAutomationConfig,
  saveCommunicationTemplates,
  type CommunicationAutomationConfig,
  type CommunicationTemplate,
  type CommunicationTemplateCategory,
  type CommunicationTemplatePurpose,
} from "@/lib/domain/communication";
import { maskPhone } from "@/lib/domain/formatters";
import { getIstDateIso, hasActiveConsentForPurpose } from "@/lib/domain/notifications";
import { calculateSessionOverstay, IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { getStudentBalancePaise, getStudentFilterBucket } from "@/lib/domain/sorting";
import { isModuleIncludedInSubscription } from "@/lib/domain/subscription-plans";
import {
  getStudentAppSettings,
  getTenantExtensionMeta,
  getTenantSubscriptionState,
  upsertStudentAppSettings,
} from "@/lib/domain/tenant-meta";
import { getMessagingReadinessStatus } from "@/lib/providers/messaging";
import type { ActiveSession, ConsentRecord } from "@/types";

const VALID_CATEGORIES = new Set<CommunicationTemplateCategory>([
  "REMINDERS",
  "WELCOME",
  "ATTENDANCE",
  "ENQUIRIES",
  "NOTICES",
]);

const VALID_PURPOSES = new Set<CommunicationTemplatePurpose>([
  "WHATSAPP_SERVICE",
  "WHATSAPP_MARKETING",
]);

export type ActionQueueReason = "OVERDUE" | "DUES" | "EXPIRING" | "OVERSTAYING";

export interface CommunicationActionQueueItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  maskedPhone: string;
  hasPhone: boolean;
  seatCode: string;
  shiftName: string;
  balanceDuePaise: number;
  expiryDate?: string;
  daysRemaining?: number;
  overstayMinutes?: number;
  reason: ActionQueueReason;
  suggestedTemplateId: string;
  optedOutService: boolean;
  preferredLocale: "en" | "hi" | "mr";
}

function getPreferredReasonForStudent(params: {
  balanceDuePaise: number;
  isOverstay: boolean;
  status: string;
  bucket: string;
  daysRemaining?: number;
}): ActionQueueReason | null {
  if (params.isOverstay) return "OVERSTAYING";
  if (params.balanceDuePaise > 0) return "DUES";
  if (
    params.status === "OVERDUE" ||
    (typeof params.daysRemaining === "number" && params.daysRemaining < 0)
  ) {
    return "OVERDUE";
  }
  if (params.bucket === "NEEDS_ACTION") return "EXPIRING";
  return null;
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  if (sec.canonicalRole === "PLATFORM_ADMIN") {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const db = await getDatabase({ readonly: true });
  const url = new URL(request.url);
  const requestedBranchId = url.searchParams.get("branchId") || "";
  const effectiveBranchId =
    sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
      ? sec.defaultBranchId
      : requestedBranchId && requestedBranchId !== "ALL"
      ? requestedBranchId
      : "";

  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  const subState = getTenantSubscriptionState(db, sec.tenantId);
  const addons = subState?.addons ?? [];
  const hasWhatsAppPack = addons.includes("WHATSAPP_PACK");
  const hasStudentAppAccess = isModuleIncludedInSubscription({
    key: "studentApp",
    tier: tenant?.subscriptionPlan,
    addons,
  }).included;

  const appSettings = getStudentAppSettings(db, sec.tenantId);
  const meta = getTenantExtensionMeta(db, sec.tenantId);
  const templates = getCommunicationTemplates(db, sec.tenantId);
  const automation = getCommunicationAutomationConfig(db, sec.tenantId);
  const gateway = getMessagingReadinessStatus();

  const todayIso = getIstDateIso();
  const nowMs = Date.now();
  const nowIstMs = nowMs + IST_OFFSET_MINUTES * 60_000;

  const studentsById = new Map(
    (db.students ?? [])
      .filter((s) => (s.tenantId || "tenant-apex") === sec.tenantId)
      .map((s) => [s.id, s])
  );

  // Build open attendance lookup for live overstay detection
  const activeSessionByStudent = new Map<string, ActiveSession>();
  for (const sess of db.activeSessions ?? []) {
    if ((sess.tenantId || "tenant-apex") !== sec.tenantId) continue;
    activeSessionByStudent.set(sess.studentId, sess);
  }
  const shiftsById = new Map(
    (db.shifts ?? [])
      .filter((s) => (s.tenantId || "tenant-apex") === sec.tenantId)
      .map((s) => [s.id, s])
  );

  const actionQueue: CommunicationActionQueueItem[] = [];
  for (const student of db.students ?? []) {
    if ((student.tenantId || "tenant-apex") !== sec.tenantId) continue;
    if (
      student.status === "EXITED" ||
      student.status === "INACTIVE" ||
      student.status === "BLOCKED" ||
      student.status === "FROZEN"
    ) {
      continue;
    }
    if (effectiveBranchId && student.branchId !== effectiveBranchId) continue;

    const balanceDuePaise = getStudentBalancePaise(student);
    const bucket = getStudentFilterBucket(student, todayIso);
    const endDate = student.activeMembership?.endDate?.slice(0, 10);
    let daysRemaining: number | undefined;
    if (endDate) {
      daysRemaining = Math.ceil(
        (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) /
          86_400_000
      );
    }

    const openSess = activeSessionByStudent.get(student.id);
    const shift = student.activeMembership?.shiftId
      ? shiftsById.get(student.activeMembership.shiftId)
      : undefined;
    const overstayCalc =
      openSess && shift
        ? calculateSessionOverstay({
            checkInDate: openSess.date,
            checkInTime: openSess.checkInTime,
            shift,
            now: new Date(nowMs),
          })
        : null;
    const isOverstaying =
      overstayCalc?.status === "OVERSTAY" ||
      overstayCalc?.status === "CRITICAL_OVERSTAY";

    const reason = getPreferredReasonForStudent({
      balanceDuePaise,
      isOverstay: isOverstaying,
      status: student.status,
      bucket,
      daysRemaining,
    });
    if (!reason) continue;

    const suggestedTemplateId =
      reason === "OVERSTAYING"
        ? "tpl-overstay-alert"
        : reason === "DUES"
        ? "tpl-dues-reminder"
        : "tpl-pass-expiring";

    const optedOutService = !hasActiveConsentForPurpose(
      db,
      sec.tenantId,
      student.id,
      "WHATSAPP_SERVICE"
    );

    actionQueue.push({
      studentId: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName,
      maskedPhone: maskPhone(student.phone),
      hasPhone: Boolean(student.phone && student.phone.replace(/\D/g, "").length >= 10),
      seatCode: student.activeMembership?.seatCode || "FLEX",
      shiftName: student.activeMembership?.shiftName || "Study Shift",
      balanceDuePaise,
      expiryDate: endDate,
      daysRemaining,
      overstayMinutes: isOverstaying ? overstayCalc?.overstayMinutes : undefined,
      reason,
      suggestedTemplateId:
        suggestedTemplateId || pickDefaultTemplateIdForStudent(student, templates, todayIso),
      optedOutService,
      preferredLocale: student.preferredLocale || appSettings.languages.defaultLocale || "en",
    });
  }

  // Sort queue: overstays & overdue first, then dues descending
  const priorityWeight: Record<ActionQueueReason, number> = {
    OVERSTAYING: 0,
    OVERDUE: 1,
    DUES: 2,
    EXPIRING: 3,
  };
  actionQueue.sort((a, b) => {
    const pw = priorityWeight[a.reason] - priorityWeight[b.reason];
    if (pw !== 0) return pw;
    return b.balanceDuePaise - a.balanceDuePaise;
  });

  // Delivery logs (notificationLogs filtered by tenant and optional branch)
  const logs = (db.notificationLogs ?? [])
    .filter((l) => l.tenantId === sec.tenantId)
    .filter((l) => {
      if (!effectiveBranchId) return true;
      const st = studentsById.get(l.studentId);
      return !st || st.branchId === effectiveBranchId;
    })
    .slice(0, 150)
    .map((l) => {
      const st = studentsById.get(l.studentId);
      return {
        ...l,
        studentName: st?.fullName || "Member",
        studentCode: st?.studentCode || "",
      };
    });

  // Latest DPDP opt-outs
  const latestConsentByStudentPurpose = new Map<string, ConsentRecord>();
  for (const c of db.consentRecords ?? []) {
    if (
      (c.tenantId || "tenant-apex") !== sec.tenantId ||
      (c.purpose !== "WHATSAPP_SERVICE" && c.purpose !== "WHATSAPP_MARKETING")
    ) {
      continue;
    }
    const key = `${c.studentId}:${c.purpose}`;
    const prev = latestConsentByStudentPurpose.get(key);
    if (!prev || Date.parse(c.givenAt) >= Date.parse(prev.givenAt)) {
      latestConsentByStudentPurpose.set(key, c);
    }
  }
  const optedOutStudents = Array.from(latestConsentByStudentPurpose.values())
    .filter((c) => Boolean(c.withdrawnAt))
    .map((c) => {
      const st = studentsById.get(c.studentId);
      return {
        studentId: c.studentId,
        fullName: st?.fullName || "Member",
        studentCode: st?.studentCode || "",
        purpose: c.purpose,
        withdrawnAt: c.withdrawnAt!,
      };
    });

  // Count sent in last 7 days + monthly Cloud API quota usage + invalid phone alerts
  const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
  const sentLast7Days = (db.notificationLogs ?? []).filter(
    (l) =>
      l.tenantId === sec.tenantId &&
      (l.status === "SENT" || l.status === "DELIVERED") &&
      Date.parse(l.sentAt) >= sevenDaysAgoMs
  ).length;
  const monthlyApiSentCount = getMonthlyWhatsAppApiUsageCount(
    db,
    sec.tenantId,
    todayIso.slice(0, 7)
  );
  const invalidPhoneStudents = (db.students ?? [])
    .filter(
      (s) =>
        (s.tenantId || "tenant-apex") === sec.tenantId &&
        (!effectiveBranchId || s.branchId === effectiveBranchId) &&
        (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "OVERDUE") &&
        (!s.phone || s.phone.replace(/\D/g, "").length < 10)
    )
    .slice(0, 25)
    .map((s) => ({
      studentId: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
    }));

  return NextResponse.json({
    success: true,
    libraryName: appSettings.branding.displayName || tenant?.name || "StudySpace Library",
    upiId: appSettings.paymentGateway.upiId || "",
    wifiDetails: appSettings.allowedWifiSsids?.filter(Boolean).join(" / ") || "",
    templates,
    automation,
    quietHours: appSettings.quietHours,
    gateway,
    hasWhatsAppPack,
    hasStudentAppAccess,
    creditWalletPaise: meta.creditWalletPaise ?? 50000,
    monthlyApiSentCount,
    monthlyUtilityQuota: WHATSAPP_PACK_MONTHLY_UTILITY_QUOTA,
    invalidPhoneStudents,
    actionQueue,
    logs,
    optedOutStudents,
    sentLast7Days,
    canManageConfig:
      contextHasPermission(sec, "SETTINGS_MODIFY") ||
      contextHasPermission(sec, "STUDENT_BROADCAST") ||
      contextHasPermission(sec, "STUDENT_APP_SETTINGS"),
    canSendBroadcast:
      contextHasPermission(sec, "STUDENT_BROADCAST") ||
      contextHasPermission(sec, "PAYMENT_COLLECT") ||
      contextHasPermission(sec, "ADMISSION_CREATE") ||
      contextHasPermission(sec, "SETTINGS_MODIFY"),
    serverIstDate: new Date(nowIstMs).toISOString().slice(0, 10),
  });
}

export async function PUT(request: Request) {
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
      (!contextHasPermission(sec, "SETTINGS_MODIFY") &&
        !contextHasPermission(sec, "STUDENT_BROADCAST") &&
        !contextHasPermission(sec, "STUDENT_APP_SETTINGS"))
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json().catch(() => null)) as {
      action?: "SAVE_TEMPLATE" | "DELETE_TEMPLATE" | "RESET_TEMPLATE" | "SAVE_AUTOMATION";
      template?: Partial<CommunicationTemplate>;
      templateId?: string;
      automation?: Partial<CommunicationAutomationConfig>;
      quietHours?: Partial<{
        startHourIst: number;
        endHourIst: number;
        weeklyNonServiceCap: number;
        absentDaysTrigger: number | null;
      }>;
    } | null;

    if (!body?.action) {
      return NextResponse.json(
        { success: false, error: "Action is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const nowIso = new Date().toISOString();

    if (body.action === "SAVE_TEMPLATE") {
      const tpl = body.template;
      const name = tpl?.name?.trim();
      const bodyEn = tpl?.bodies?.en?.trim();
      if (!name || !bodyEn) {
        return NextResponse.json(
          { success: false, error: "Template name and English message body are required." },
          { status: 400 }
        );
      }

      const category: CommunicationTemplateCategory =
        tpl?.category && VALID_CATEGORIES.has(tpl.category)
          ? tpl.category
          : "REMINDERS";
      const purpose: CommunicationTemplatePurpose =
        tpl?.purpose && VALID_PURPOSES.has(tpl.purpose)
          ? tpl.purpose
          : "WHATSAPP_SERVICE";

      const current = getCommunicationTemplates(db, sec.tenantId);
      const id =
        tpl?.id?.trim() ||
        `tpl-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const existing = current.find((t) => t.id === id);

      const nextRecord: CommunicationTemplate = {
        id,
        key: existing?.key || tpl?.key?.trim() || "GENERAL_REMINDER",
        name: name.slice(0, 80),
        category,
        purpose,
        description: (tpl?.description || existing?.description || "Custom library template")
          .trim()
          .slice(0, 180),
        isSystem: existing?.isSystem ?? false,
        metaTemplateName: existing?.metaTemplateName,
        bodies: {
          en: bodyEn.slice(0, 1500),
          hi: (tpl?.bodies?.hi?.trim() || existing?.bodies.hi || bodyEn).slice(0, 1500),
          mr: (tpl?.bodies?.mr?.trim() || existing?.bodies.mr || bodyEn).slice(0, 1500),
        },
        updatedAt: nowIso,
      };

      const nextList = existing
        ? current.map((t) => (t.id === id ? nextRecord : t))
        : [...current, nextRecord];
      const savedList = saveCommunicationTemplates(db, sec.tenantId, nextList);

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: id,
        details: `Saved WhatsApp/Communication template "${nextRecord.name}"`,
        afterState: { templateId: id, name: nextRecord.name, category },
      });

      await saveDatabase(db);
      return NextResponse.json({ success: true, templates: savedList, template: nextRecord });
    }

    if (body.action === "DELETE_TEMPLATE") {
      const id = body.templateId?.trim();
      if (!id) {
        return NextResponse.json(
          { success: false, error: "templateId is required." },
          { status: 400 }
        );
      }
      const isBuiltIn = DEFAULT_COMMUNICATION_TEMPLATES.some((d) => d.id === id);
      if (isBuiltIn) {
        return NextResponse.json(
          { success: false, error: "System templates cannot be deleted; you can reset them instead." },
          { status: 400 }
        );
      }
      const current = getCommunicationTemplates(db, sec.tenantId);
      const filtered = current.filter((t) => t.id !== id);
      const savedList = saveCommunicationTemplates(db, sec.tenantId, filtered);

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: id,
        details: `Deleted custom WhatsApp template (${id})`,
      });

      await saveDatabase(db);
      return NextResponse.json({ success: true, templates: savedList });
    }

    if (body.action === "RESET_TEMPLATE") {
      const id = body.templateId?.trim();
      const def = DEFAULT_COMMUNICATION_TEMPLATES.find((d) => d.id === id);
      if (!def) {
        return NextResponse.json(
          { success: false, error: "System template not found." },
          { status: 404 }
        );
      }
      const current = getCommunicationTemplates(db, sec.tenantId);
      const nextList = current.map((t) =>
        t.id === id ? { ...def, bodies: { ...def.bodies }, updatedAt: nowIso } : t
      );
      const savedList = saveCommunicationTemplates(db, sec.tenantId, nextList);
      await saveDatabase(db);
      return NextResponse.json({ success: true, templates: savedList });
    }

    if (body.action === "SAVE_AUTOMATION") {
      const auto = body.automation || {};
      const validLeadDays = Array.isArray(auto.expiryLeadDays)
        ? Array.from(
            new Set(
              auto.expiryLeadDays
                .map((d) => Math.round(Number(d)))
                .filter((d) => Number.isFinite(d) && d >= 0 && d <= 30)
            )
          ).sort((a, b) => b - a)
        : undefined;

      const savedAutomation = saveCommunicationAutomationConfig(db, sec.tenantId, {
        ...(typeof auto.autoExpiryReminders === "boolean"
          ? { autoExpiryReminders: auto.autoExpiryReminders }
          : {}),
        ...(validLeadDays && validLeadDays.length > 0 ? { expiryLeadDays: validLeadDays } : {}),
        ...(typeof auto.autoDuesReminders === "boolean"
          ? { autoDuesReminders: auto.autoDuesReminders }
          : {}),
        ...(typeof auto.autoReceiptOnPayment === "boolean"
          ? { autoReceiptOnPayment: auto.autoReceiptOnPayment }
          : {}),
        ...(typeof auto.autoOverstayAlerts === "boolean"
          ? { autoOverstayAlerts: auto.autoOverstayAlerts }
          : {}),
        ...(typeof auto.autoWelcomeOnApproval === "boolean"
          ? { autoWelcomeOnApproval: auto.autoWelcomeOnApproval }
          : {}),
        ...(typeof auto.guardianCcForMinors === "boolean"
          ? { guardianCcForMinors: auto.guardianCcForMinors }
          : {}),
        ...(typeof auto.smsFallbackOnOtpFailure === "boolean"
          ? { smsFallbackOnOtpFailure: auto.smsFallbackOnOtpFailure }
          : {}),
      });

      const appSettings = getStudentAppSettings(db, sec.tenantId);
      const q = body.quietHours || {};
      const nextQuiet = {
        startHourIst:
          typeof q.startHourIst === "number" && q.startHourIst >= 0 && q.startHourIst <= 23
            ? Math.round(q.startHourIst)
            : appSettings.quietHours.startHourIst,
        endHourIst:
          typeof q.endHourIst === "number" && q.endHourIst >= 0 && q.endHourIst <= 23
            ? Math.round(q.endHourIst)
            : appSettings.quietHours.endHourIst,
        weeklyNonServiceCap:
          typeof q.weeklyNonServiceCap === "number" &&
          q.weeklyNonServiceCap >= 1 &&
          q.weeklyNonServiceCap <= 14
            ? Math.round(q.weeklyNonServiceCap)
            : appSettings.quietHours.weeklyNonServiceCap,
        absentDaysTrigger:
          q.absentDaysTrigger === null
            ? null
            : typeof q.absentDaysTrigger === "number" && q.absentDaysTrigger >= 1
            ? Math.round(q.absentDaysTrigger)
            : appSettings.quietHours.absentDaysTrigger,
      };
      upsertStudentAppSettings(db, sec.tenantId, { quietHours: nextQuiet });

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "SETTINGS_UPDATE",
        entityType: "TENANT",
        entityId: "communication-automation",
        details: "Updated WhatsApp automation rules and quiet hours",
        afterState: { automation: savedAutomation, quietHours: nextQuiet },
      });

      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        automation: savedAutomation,
        quietHours: nextQuiet,
      });
    }

    return NextResponse.json({ success: false, error: "Unsupported action." }, { status: 400 });
  });
}
