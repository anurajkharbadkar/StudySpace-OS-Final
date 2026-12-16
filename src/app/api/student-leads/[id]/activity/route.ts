import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  canAccessLeadRecord,
  computeLeadScore,
  createLeadEntityId,
} from "@/lib/domain/student-leads";
import type { LeadActivity, LeadActivityType, LeadTask, LeadTaskKind, StudentLead } from "@/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "LEAD_EDIT");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const { id } = await context.params;
    const leadId = decodeURIComponent(id).trim();
    const body = (await request.json().catch(() => null)) as
      | {
          type?: LeadActivityType;
          outcome?: string;
          summary?: string;
          nextActionAt?: string;
          nextActionType?: LeadTaskKind;
          completeOpenTasks?: boolean;
          markVisited?: boolean;
        }
      | null;

    if (!body || !body.summary?.trim()) {
      return NextResponse.json(
        { success: false, error: "Activity summary is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const leads = db.studentLeads || [];
    const idx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const prev = leads[idx];
    const defaultBranchId =
      (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault)?.id ?? null;
    if (
      !canAccessLeadRecord({
        lead: prev,
        userId: sec.userId,
        canViewAll: contextHasPermission(sec, "LEAD_VIEW_ALL"),
        branchAccessMode: sec.branchAccessMode,
        defaultBranchId,
      })
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const type: LeadActivityType = body.type || "NOTE";
    const isTouch = type === "CALL" || type === "WHATSAPP" || type === "VISIT";

    const updated: StudentLead = {
      ...prev,
      updatedAt: nowIso,
      ...(isTouch ? { lastContactedAt: nowIso } : {}),
    };

    if (isTouch && updated.stage === "new") {
      updated.stage = "contacted";
    }
    if (type === "VISIT" && (body.markVisited || body.outcome === "VISITED")) {
      updated.visitedAt = nowIso;
      updated.stage = "visited";
    }

    const activity: LeadActivity = {
      id: createLeadEntityId("lact"),
      tenantId: sec.tenantId,
      branchId: updated.branchId,
      leadId: updated.id,
      type,
      ...(body.outcome?.trim() ? { outcome: body.outcome.trim() } : {}),
      summary: body.summary.trim(),
      actorUserId: sec.userId,
      actorName: sec.userName,
      createdAt: nowIso,
    };

    db.leadActivities = [activity, ...(db.leadActivities || [])];

    if (body.completeOpenTasks) {
      db.leadTasks = (db.leadTasks || []).map((t) =>
        t.leadId === updated.id && t.tenantId === sec.tenantId && t.status === "OPEN"
          ? { ...t, status: "DONE", completedAt: nowIso, completedBy: sec.userName, updatedAt: nowIso }
          : t
      );
      updated.nextActionAt = undefined;
      updated.nextActionType = undefined;
    }

    let createdTask: LeadTask | null = null;
    if (body.nextActionAt && body.nextActionAt.trim()) {
      const nextAt = body.nextActionAt.trim();
      const nextKind: LeadTaskKind = body.nextActionType || "CALL";
      updated.nextActionAt = nextAt;
      updated.nextActionType = nextKind;
      createdTask = {
        id: createLeadEntityId("ltask"),
        tenantId: sec.tenantId,
        branchId: updated.branchId,
        leadId: updated.id,
        title: `Follow-up (${nextKind.toLowerCase()}) for ${updated.fullName}`,
        kind: nextKind,
        dueAt: nextAt,
        assignedStaffId: updated.assignedStaffId || sec.userId,
        assignedStaffName: updated.assignedStaffName || sec.userName,
        status: "OPEN",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.leadTasks = [createdTask, ...(db.leadTasks || [])];
    }

    updated.score = computeLeadScore(updated, nowMs).score;
    leads[idx] = updated;
    db.studentLeads = leads;

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "LEAD_UPDATE",
      entityType: "LEAD",
      entityId: updated.id,
      details: `Logged ${type} on ${updated.leadCode}: ${activity.summary}`,
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      lead: updated,
      activity,
      createdTask,
    });
  });
}
