import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { getSecurityContext } from "@/lib/auth";
import { evaluateMembershipLifecycle } from "@/lib/domain/membership-lifecycle";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import type { ActiveMembership, AuditLog } from "@/types";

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
  if (state === "GRACE" || state === "EXPIRED") return "OVERDUE";
  if (state === "FROZEN") return "PAUSED";
  return "ACTIVE";
}

export async function POST(request: Request) {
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
    const m = student.activeMembership;
    if (!m) continue;

    const rawStatus = String(m.status);
    const evaluation = evaluateMembershipLifecycle({
      endDate: m.endDate,
      referenceDate,
      isPaused: rawStatus === "PAUSED" || rawStatus === "FROZEN",
      isExited: rawStatus === "EXITED",
      isBlocked: rawStatus === "BLOCKED",
      isPendingPayment: rawStatus === "PENDING",
      isEnquiry: rawStatus === "ENQUIRY",
      expiringWindowDays: 7,
      gracePeriodDays: 3,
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

  if (transitioned > 0) {
    db.auditLogs = [...newLogs, ...(db.auditLogs ?? [])];
    await saveDatabase(db);
  }

  return NextResponse.json({
    success: true,
    referenceDate,
    transitioned,
    seatsReleased,
  });
}

export async function GET(request: Request) {
  return POST(request);
}
