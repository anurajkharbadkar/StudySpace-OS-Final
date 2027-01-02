import { NextResponse } from "next/server";
import { getDatabase, saveDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { getSecurityContext } from "@/lib/auth";
import { evaluateMembershipLifecycle } from "@/lib/domain/membership-lifecycle";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  addDaysIso,
  buildDailyBranchSummary,
} from "@/lib/domain/dashboard-engine";
import {
  getStudentAppSettings,
  getTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import { getCommunicationAutomationConfig } from "@/lib/domain/communication";
import { getStudentBalancePaise } from "@/lib/domain/sorting";
import { formatPaise } from "@/lib/money";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { dispatchStudentNotification } from "@/lib/domain/notifications";
import { revokeAllStudentSessionsInDb } from "@/lib/student-auth";
import { logInfo, resolveRequestId } from "@/lib/observability/logger";
import type { ActiveMembership, AuditLog, DailyBranchSummary } from "@/types";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
    .toISOString()
    .slice(0, 10);
}

function isCronAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }

  const sec = getSecurityContext(request);
  return sec.isAuthorized && sec.canonicalRole === "PLATFORM_ADMIN";
}

function mapLifecycleToActiveMembershipStatus(
  state: string
): ActiveMembership["status"] {
  if (state === "EXPIRING") return "EXPIRING";
  if (state === "GRACE") return "GRACE";
  if (state === "EXPIRED") return "OVERDUE";
  if (state === "FROZEN") return "PAUSED";
  if (state === "BLOCKED") return "BLOCKED";
  if (state === "EXITED") return "EXITED";
  if (state === "PENDING") return "PENDING";
  if (state === "ENQUIRY") return "ENQUIRY";
  return "ACTIVE";
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  const requestId = resolveRequestId(request);
  if (!isCronAuthorized(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized cron invocation." },
      { status: 401 }
    );
  }

  const referenceDate = getIstTodayDate();
  const db = await getDatabase();
  let transitioned = 0;
  let seatsReleased = 0;

  const newLogs: AuditLog[] = [];

  for (const student of db.students ?? []) {
    if (isSampleRecord(student)) continue;
    const m = student.activeMembership;
    if (!m) continue;

    // Auto-resume paused passes past expectedResumeDate or plan maxPauseDays
    if (m.status === "PAUSED") {
      const pauseRec = (db.pauseRecords ?? []).find(
        (p) => p.studentId === student.id && p.status === "ACTIVE"
      );
      const plan = (db.plans ?? []).find((p) => p.id === m.planId);
      const maxPauseDays = plan?.maxPauseDays ?? 30;
      const pauseDaysElapsed = pauseRec
        ? Math.floor(
            (Date.parse(`${referenceDate}T00:00:00Z`) -
              Date.parse(`${pauseRec.pauseStartDate}T00:00:00Z`)) /
              86_400_000
          )
        : 0;
      const pastExpected =
        Boolean(pauseRec?.expectedResumeDate) &&
        pauseRec!.expectedResumeDate <= referenceDate;
      if (pauseRec && (pastExpected || pauseDaysElapsed >= maxPauseDays)) {
        const endCalc = new Date(`${referenceDate}T00:00:00Z`);
        endCalc.setUTCDate(endCalc.getUTCDate() + pauseRec.remainingDaysAtPause);
        const newEndDate = endCalc.toISOString().slice(0, 10);
        m.status = "ACTIVE";
        m.endDate = newEndDate;
        if (student.status === "FROZEN") student.status = "ACTIVE";
        pauseRec.status = "RESUMED";
        pauseRec.actualResumeDate = referenceDate;
        transitioned++;
        newLogs.push({
          id: `aud-cron-resume-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: student.tenantId || "tenant-apex",
          actorId: "system-lifecycle-cron",
          actorName: "Lifecycle Scheduler",
          actorRole: "PLATFORM_ADMIN",
          action: "RESUME",
          entityType: "MEMBERSHIP",
          entityId: m.id,
          details: `Auto-resumed paused membership for ${student.fullName} on ${referenceDate}; extended end date to ${newEndDate}`,
          afterState: { status: "ACTIVE", endDate: newEndDate },
          timestamp: new Date().toISOString(),
        });
        continue;
      }
    }

    const studentBranch =
      (db.branches ?? []).find(
        (b) => b.tenantId === student.tenantId && b.id === student.branchId
      ) ??
      (db.branches ?? []).find(
        (b) => b.tenantId === student.tenantId && b.isDefault
      );
    const expiringWindowDays =
      studentBranch?.expiringWindowDays ??
      studentBranch?.focusRulesConfig?.expiringWindowDays ??
      7;
    const gracePeriodDays = studentBranch?.gracePeriodDays ?? 3;

    const rawStatus = String(m.status);

    // C6: Auto-expire unpaid/unapproved PENDING self-admissions past pendingExpiresAt
    if (rawStatus === "PENDING" && student.pendingExpiresAt) {
      const expMs = Date.parse(student.pendingExpiresAt);
      if (!Number.isNaN(expMs) && expMs <= Date.now()) {
        m.status = "EXITED";
        student.status = "EXITED";
        transitioned++;
        if (m.seatId) {
          const seat = (db.seats ?? []).find(
            (s) => s.id === m.seatId && s.tenantId === student.tenantId
          );
          if (seat && seat.status !== "BLOCKED") {
            seat.status = "AVAILABLE";
            seat.currentStudentId = undefined;
            seatsReleased++;
          }
        }
        for (const ord of db.paymentOrders ?? []) {
          if (
            ord.studentId === student.id &&
            ord.tenantId === student.tenantId &&
            (ord.status === "CREATED" || ord.status === "PENDING")
          ) {
            ord.status = "FAILED";
            ord.updatedAt = new Date().toISOString();
          }
        }
        await dispatchStudentNotification({
          db,
          tenantId: student.tenantId || "tenant-apex",
          student,
          event: "PENDING_ADMISSION_EXPIRED",
          template: "PENDING_EXPIRED",
          title: "Pending admission hold expired",
          fields: {
            body: `Your temporary seat hold for ${m.seatCode || "desk"} expired after the confirmation window. Contact the library desk to pick a seat again.`,
          },
          isServiceEvent: true,
        });
        newLogs.push({
          id: `aud-cron-pending-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          tenantId: student.tenantId || "tenant-apex",
          actorId: "system-lifecycle-cron",
          actorName: "Lifecycle Scheduler",
          actorRole: "PLATFORM_ADMIN",
          action: "SETTINGS_UPDATE",
          entityType: "STUDENT",
          entityId: student.id,
          details: `Released expired pending self-admission for ${student.fullName} (${student.studentCode}) on seat ${m.seatCode || "FLEX"}`,
          beforeState: { status: "PENDING" },
          afterState: { status: "EXITED", releasedSeat: Boolean(m.seatId) },
          timestamp: new Date().toISOString(),
        });
        continue;
      }
    }

    const evaluation = evaluateMembershipLifecycle({
      endDate: m.endDate,
      referenceDate,
      isPaused: rawStatus === "PAUSED" || rawStatus === "FROZEN",
      isExited: rawStatus === "EXITED",
      isBlocked: rawStatus === "BLOCKED" || student.status === "BLOCKED",
      isPendingPayment: rawStatus === "PENDING",
      isEnquiry: rawStatus === "ENQUIRY",
      expiringWindowDays,
      gracePeriodDays,
    });

    const nextStatus = mapLifecycleToActiveMembershipStatus(evaluation.state);
    if (nextStatus !== m.status) {
      const prevStatus = m.status;
      m.status = nextStatus;
      transitioned++;

      if (evaluation.shouldReleaseSeat && m.seatId) {
        const seat = (db.seats ?? []).find(
          (s) => s.id === m.seatId && s.tenantId === student.tenantId
        );
        if (seat && seat.status !== "BLOCKED") {
          seat.status = "AVAILABLE";
          seat.currentStudentId = undefined;
          seatsReleased++;
        }
      }

      newLogs.push({
        id: `aud-cron-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tenantId: student.tenantId || "tenant-apex",
        actorId: "system-lifecycle-cron",
        actorName: "Lifecycle Scheduler",
        actorRole: "PLATFORM_ADMIN",
        action: "SETTINGS_UPDATE",
        entityType: "STUDENT",
        entityId: student.id,
        details: `Auto-transitioned ${student.fullName} from ${prevStatus} to ${nextStatus} (${evaluation.state}) on ${referenceDate}`,
        beforeState: { status: prevStatus },
        afterState: {
          status: nextStatus,
          lifecycleState: evaluation.state,
          releasedSeat: evaluation.shouldReleaseSeat,
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  // Nightly daily summary aggregation (Phase 6: fast 7d/30d dashboard tiles & trends)
  const yesterdayDate = addDaysIso(referenceDate, -1);
  const existingSummaries = [...(db.dailySummaries ?? [])];
  let summariesWritten = 0;

  for (const tenant of db.tenants ?? []) {
    const tDb = scopeDatabaseToTenant(db, tenant.id);
    const tenantBranches = (tDb.branches ?? []).filter((b) => b.isActive !== false);
    const branchTargets =
      tenantBranches.length > 0
        ? [...tenantBranches.map((b) => b.id), undefined]
        : [undefined];

    for (const dateIso of [yesterdayDate, referenceDate]) {
      for (const bId of branchTargets) {
        const branchStudents = bId
          ? tDb.students.filter((s) => !s.branchId || s.branchId === bId)
          : tDb.students;
        const studentIds = new Set(branchStudents.map((s) => s.id));
        const branchPayments = tDb.payments.filter((p) => studentIds.has(p.studentId));
        const branchAtt = (tDb.attendances ?? tDb.attendance ?? []).filter((a) =>
          studentIds.has(a.studentId)
        );
        const branchSeats = bId
          ? tDb.seats.filter((s) => !s.branchId || s.branchId === bId)
          : tDb.seats;
        const branchExpenses = (tDb.expenses ?? []).filter(
          (e) => !bId || !(e as { branchId?: string }).branchId || (e as { branchId?: string }).branchId === bId
        );

        const summary: DailyBranchSummary = buildDailyBranchSummary({
          tenantId: tenant.id,
          branchId: bId,
          businessDate: dateIso,
          payments: branchPayments,
          expenses: branchExpenses,
          students: branchStudents,
          attendances: branchAtt,
          seats: branchSeats,
        });

        const existingIdx = existingSummaries.findIndex((s) => s.id === summary.id);
        if (existingIdx >= 0) {
          existingSummaries[existingIdx] = summary;
        } else {
          existingSummaries.push(summary);
        }
        summariesWritten++;
      }
    }
  }

  // Nightly auto-checkout for stale sessions exceeding shift end + 60m grace (ATT-05)
  let autoCheckedOutCount = 0;
  const remainingSessions = [];
  for (const sess of db.activeSessions ?? []) {
    const matchedShift = (db.shifts ?? []).find(
      (sh) =>
        (!sh.tenantId || sh.tenantId === (sess.tenantId || "tenant-apex")) &&
        (sh.id === sess.shiftId || sh.name === sess.shiftName)
    );
    const shouldAutoClose = sess.date < referenceDate || (Boolean(matchedShift) && Boolean(sess.isOverstaying) && (sess.overstayMinutes ?? 0) >= 60);
    if (shouldAutoClose) {
      autoCheckedOutCount++;
      const outRec = {
        id: `att-auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: sess.tenantId || "tenant-apex",
        studentId: sess.studentId,
        studentName: sess.studentName,
        studentPhone: "",
        seatCode: sess.seatCode,
        shiftId: sess.shiftId || matchedShift?.id || "",
        shiftName: sess.shiftName,
        type: "CHECK_OUT" as const,
        timestamp: "11:59 PM",
        date: sess.date || referenceDate,
        overstayStatus: "OVERSTAY" as const,
        overstayMinutes: sess.overstayMinutes ?? 60,
        source: "MANUAL" as const,
      };
      db.attendance = [outRec, ...(db.attendance ?? [])];
      db.attendances = db.attendance;
    } else {
      remainingSessions.push(sess);
    }
  }
  if (autoCheckedOutCount > 0) {
    db.activeSessions = remainingSessions;
  }

  // Phase 2 & 3 Student App automation: expiry reminders, absent check-in alerts, SLA check, 24h PG reconcile, retention & turn-18 rollover
  const nowMs = Date.now();
  let expiryRemindersSent = 0;
  let slaFlaggedCount = 0;
  let reconciliationFlaggedCount = 0;
  let minorTurned18Count = 0;
  let prunedDocsCount = 0;

  for (const st of db.students ?? []) {
    if (isSampleRecord(st)) continue;
    const tId = st.tenantId || "tenant-apex";
    const settings = getStudentAppSettings(db, tId);

    // 1. Check minor -> adult rollover (dateOfBirth + 18y <= referenceDate)
    if (st.isMinor && st.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(st.dateOfBirth)) {
      const dobYear = Number(st.dateOfBirth.slice(0, 4));
      const cutoff = `${dobYear + 18}${st.dateOfBirth.slice(4)}`;
      if (referenceDate >= cutoff) {
        st.isMinor = false;
        minorTurned18Count++;
        revokeAllStudentSessionsInDb(db, st.id, {
          revokedBy: "system-turn18",
          reason: "TURNED_18_ROLLOVER",
        });
      }
    }

    // 2. Prune expired uploaded ID documents per retention.idDocDeleteAfterDays
    if (st.documents && st.documents.length > 0) {
      const retentionCutoffMs = nowMs - Math.max(30, settings.retention.idDocDeleteAfterDays) * 86_400_000;
      const beforeLen = st.documents.length;
      st.documents = st.documents.filter((doc) => {
        if (doc.kind === "ID_PROOF" && Date.parse(doc.uploadedAt) <= retentionCutoffMs) return false;
        return true;
      });
      prunedDocsCount += beforeLen - st.documents.length;
    }

    // 3. Automated pass expiry & live dues nudges per tenant communication automation rules
    const commAutomation = getCommunicationAutomationConfig(db, tId);
    const tHasWhatsAppPack = (
      getTenantSubscriptionState(db, tId)?.addons ?? []
    ).includes("WHATSAPP_PACK");
    if (
      commAutomation.autoExpiryReminders &&
      st.activeMembership?.endDate &&
      (st.status === "ACTIVE" || st.status === "EXPIRING")
    ) {
      const diffDays = Math.ceil((Date.parse(`${st.activeMembership.endDate}T23:59:59Z`) - nowMs) / 86_400_000);
      if (commAutomation.expiryLeadDays.includes(diffDays)) {
        const notifyRes = await dispatchStudentNotification({
          db,
          tenantId: tId,
          student: st,
          event: `PASS_EXPIRING_${diffDays}D`,
          template: "PASS_EXPIRING",
          title: `Pass expiring in ${diffDays} day${diffDays === 1 ? "" : "s"}`,
          fields: {
            daysLeft: String(diffDays),
            endDate: st.activeMembership.endDate,
          },
          isServiceEvent: false,
          preferredChannel: tHasWhatsAppPack ? "WHATSAPP" : "IN_APP",
          nowMs,
        });
        if (notifyRes.sentExternal || notifyRes.sentInApp) expiryRemindersSent++;
      }
    }

    if (
      commAutomation.autoDuesReminders &&
      (st.status === "ACTIVE" || st.status === "EXPIRING" || st.status === "OVERDUE")
    ) {
      const duePaise = getStudentBalancePaise(st);
      if (duePaise > 0) {
        const notifyRes = await dispatchStudentNotification({
          db,
          tenantId: tId,
          student: st,
          event: `DUES_REMINDER_${referenceDate}`,
          template: "DUES_REMINDER",
          title: "Pending fee balance reminder",
          fields: {
            amount: formatPaise(duePaise),
            seat: st.activeMembership?.seatCode || "desk",
            dueDate: st.activeMembership?.endDate || referenceDate,
          },
          isServiceEvent: false,
          preferredChannel: tHasWhatsAppPack ? "WHATSAPP" : "IN_APP",
          nowMs,
        });
        if (notifyRes.sentExternal || notifyRes.sentInApp) expiryRemindersSent++;
      }
    }
  }

  // 4. Flag SLA-overdue student requests & 24h stuck PaymentOrders
  const slaMsByTenant = new Map<string, number>();
  for (const req of db.studentRequests ?? []) {
    if ((req.status === "SENT" || req.status === "SEEN") && !req.slaRemindedAt) {
      let slaMs = slaMsByTenant.get(req.tenantId);
      if (!slaMs) {
        slaMs = Math.max(1, getStudentAppSettings(db, req.tenantId).requestSlaHours || 24) * 3600_000;
        slaMsByTenant.set(req.tenantId, slaMs);
      }
      if (nowMs - Date.parse(req.createdAt) > slaMs) {
        req.slaRemindedAt = new Date(nowMs).toISOString();
        slaFlaggedCount++;
      }
    }
  }

  for (const ord of db.paymentOrders ?? []) {
    if (
      (ord.status === "CREATED" || ord.status === "PENDING") &&
      !ord.reconciliationTaskCreated &&
      nowMs - Date.parse(ord.createdAt) > 24 * 3600_000
    ) {
      ord.reconciliationTaskCreated = true;
      ord.updatedAt = new Date(nowMs).toISOString();
      reconciliationFlaggedCount++;
    }
  }

  // 5. Prune stale OTP challenges (>24h) and notificationLogs (>90d)
  const otpCutoffMs = nowMs - 24 * 3600_000;
  const logCutoffMs = nowMs - 90 * 86_400_000;
  db.otpChallenges = (db.otpChallenges ?? []).filter((c) => Date.parse(c.sentAt) > otpCutoffMs);
  db.notificationLogs = (db.notificationLogs ?? []).filter((l) => Date.parse(l.sentAt) > logCutoffMs);

  // Prune expired distributed RateLimitBucket rows from Postgres if configured
  if (!process.env.VITEST && process.env.NODE_ENV !== "test" && process.env.DATABASE_URL?.trim()) {
    try {
      const { getPrismaClient } = await import("@/lib/db/prisma-tenant");
      await getPrismaClient().$executeRaw`
        DELETE FROM "RateLimitBucket" WHERE "expiresAt" < NOW()
      `;
    } catch {
      // Best-effort cleanup
    }
  }

  const hasAppMutations =
    expiryRemindersSent > 0 ||
    slaFlaggedCount > 0 ||
    reconciliationFlaggedCount > 0 ||
    minorTurned18Count > 0 ||
    prunedDocsCount > 0;

  if (transitioned > 0 || summariesWritten > 0 || autoCheckedOutCount > 0 || hasAppMutations) {
    if (transitioned > 0) {
      db.auditLogs = [...newLogs, ...(db.auditLogs ?? [])];
    }
    db.dailySummaries = existingSummaries;
    await saveDatabase(db);
  }

  const summaryPayload = {
    success: true,
    referenceDate,
    transitioned,
    seatsReleased,
    summariesWritten,
    autoCheckedOutCount,
    expiryRemindersSent,
    slaFlaggedCount,
    reconciliationFlaggedCount,
    minorTurned18Count,
    prunedDocsCount,
  };
  logInfo("cron.lifecycle.completed", {
    requestId,
    route: "/api/cron/lifecycle",
    latencyMs: Date.now() - startedAt,
    transitioned,
    seatsReleased,
    summariesWritten,
  });
  return NextResponse.json(summaryPayload);
}

export async function GET(request: Request) {
  return POST(request);
}
