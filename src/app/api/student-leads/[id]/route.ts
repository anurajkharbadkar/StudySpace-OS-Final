import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  applyLeadPiiMask,
  canAccessLeadRecord,
  canSeeUnmaskedLeadPhone,
  computeLeadScore,
  createLeadEntityId,
  resolveTenantLeadsConfig,
} from "@/lib/domain/student-leads";
import { pruneExpiredHolds } from "@/lib/domain/seat-holds";
import { getTenantExtensionMeta as readMeta } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import type { LeadActivity, LeadPriority, LeadTask, StudentLead } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeRequest(request, "LEAD_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { id } = await context.params;
  const leadId = decodeURIComponent(id).trim();

  const db = await getDatabase();
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
  if (modBlocked) return modBlocked;
  const lead = (db.studentLeads || []).find(
    (l) => l.id === leadId && l.tenantId === sec.tenantId
  );
  if (!lead) {
    return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
  }

  const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
  const canUnmask = contextHasPermission(sec, "STUDENT_PII_UNMASK");
  const defaultBranchId =
    (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault)?.id ?? null;

  if (
    !canAccessLeadRecord({
      lead,
      userId: sec.userId,
      canViewAll,
      branchAccessMode: sec.branchAccessMode,
      defaultBranchId,
    })
  ) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const unmasked = canSeeUnmaskedLeadPhone({
    lead,
    userId: sec.userId,
    canViewAll,
    canUnmaskStudentPii: canUnmask,
  });

  const activities = (db.leadActivities || [])
    .filter((a) => a.tenantId === sec.tenantId && a.leadId === lead.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const tasks = (db.leadTasks || [])
    .filter((t) => t.tenantId === sec.tenantId && t.leadId === lead.id)
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

  const meta = readMeta(db, sec.tenantId);
  const activeHolds = pruneExpiredHolds(meta.seatHolds || []);
  const seatHold = lead.seatHoldId
    ? activeHolds.find((h) => h.id === lead.seatHoldId) || null
    : null;
  const waitlistEntry = lead.waitlistEntryId
    ? (db.waitlist || []).find((w) => w.id === lead.waitlistEntryId && w.tenantId === sec.tenantId) || null
    : null;

  return NextResponse.json({
    success: true,
    lead: applyLeadPiiMask(lead, unmasked),
    activities,
    tasks,
    seatHold,
    waitlistEntry,
  });
}

export async function PATCH(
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
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
    if (modBlocked) return modBlocked;
    const leads = db.studentLeads || [];
    const idx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const prev = leads[idx];
    const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
    const defaultBranchId =
      (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault)?.id ?? null;

    if (
      !canAccessLeadRecord({
        lead: prev,
        userId: sec.userId,
        canViewAll,
        branchAccessMode: sec.branchAccessMode,
        defaultBranchId,
      })
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId) || null;
    const config = resolveTenantLeadsConfig(tenant);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const updated: StudentLead = { ...prev, updatedAt: nowIso };
    const newActivities: LeadActivity[] = [];

    if (body.restore === true) {
      updated.isArchived = false;
      updated.archivedAt = undefined;
      newActivities.push({
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: updated.branchId,
        leadId: updated.id,
        type: "REOPENED",
        summary: `Restored from archive by ${sec.userName}`,
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      });
    }

    if (typeof body.fullName === "string" && body.fullName.trim().length >= 2) {
      updated.fullName = body.fullName.trim();
    }
    if (typeof body.email === "string") {
      updated.email = body.email.trim().toLowerCase() || undefined;
    }
    if (typeof body.examGoal === "string") {
      updated.examGoal = body.examGoal.trim() || undefined;
    }
    if (typeof body.source === "string" && body.source.trim()) {
      updated.source = body.source.trim();
    }
    if (typeof body.preferredShiftId === "string") {
      const sh = (db.shifts || []).find(
        (s) => s.id === body.preferredShiftId && (!s.tenantId || s.tenantId === sec.tenantId)
      );
      if (sh) {
        updated.preferredShiftId = sh.id;
        updated.preferredShiftName = sh.name;
      } else if (!body.preferredShiftId) {
        updated.preferredShiftId = undefined;
        updated.preferredShiftName = undefined;
      }
    }
    if (typeof body.preferredSeatType === "string") {
      updated.preferredSeatType = body.preferredSeatType.trim() || undefined;
    }
    if (typeof body.preferredZone === "string") {
      updated.preferredZone = body.preferredZone.trim() || undefined;
    }
    if (typeof body.expectedJoinDate === "string") {
      updated.expectedJoinDate = body.expectedJoinDate.trim() || undefined;
    }
    if (typeof body.budgetPaise === "number" && body.budgetPaise >= 0) {
      updated.budgetPaise = Math.round(body.budgetPaise);
    }
    if (typeof body.notes === "string") {
      updated.notes = body.notes.trim() || undefined;
    }
    if (body.priority === "HOT" || body.priority === "WARM" || body.priority === "COLD") {
      updated.priority = body.priority as LeadPriority;
    }

    // Reassignment (requires LEAD_ASSIGN if assigning to a different person)
    if (typeof body.assignedStaffId === "string" && body.assignedStaffId !== prev.assignedStaffId) {
      const targetId = body.assignedStaffId.trim();
      const reassigningToOther = targetId !== sec.userId;
      if (reassigningToOther && !contextHasPermission(sec, "LEAD_ASSIGN")) {
        return NextResponse.json(
          { success: false, error: "Forbidden: LEAD_ASSIGN permission required to reassign leads." },
          { status: 403 }
        );
      }
      if (!targetId) {
        updated.assignedStaffId = undefined;
        updated.assignedStaffName = undefined;
      } else {
        const staff = (db.users || []).find(
          (u) => u.id === targetId && u.tenantId === sec.tenantId && u.status === "ACTIVE"
        );
        if (!staff) {
          return NextResponse.json(
            { success: false, error: "Assigned staff member not found." },
            { status: 404 }
          );
        }
        updated.assignedStaffId = staff.id;
        updated.assignedStaffName = staff.fullName;
        newActivities.push({
          id: createLeadEntityId("lact"),
          tenantId: sec.tenantId,
          branchId: updated.branchId,
          leadId: updated.id,
          type: "ASSIGNED",
          summary: `Assigned to ${staff.fullName}`,
          actorUserId: sec.userId,
          actorName: sec.userName,
          createdAt: nowIso,
        });
      }
    }

    // Stage / Outcome transitions
    if (typeof body.stage === "string" && body.stage !== prev.stage) {
      const stageCfg = config.stages.find((s) => s.id === body.stage);
      if (!stageCfg) {
        return NextResponse.json({ success: false, error: "Invalid stage." }, { status: 400 });
      }
      updated.stage = stageCfg.id;
      if (stageCfg.isTerminal === "LOST") {
        updated.outcome = "LOST";
        updated.lostReason =
          typeof body.lostReason === "string" && body.lostReason.trim()
            ? body.lostReason.trim()
            : updated.lostReason || "Not specified";
        updated.nextActionAt = undefined;
        updated.nextActionType = undefined;
        // Close open tasks on Lost
        db.leadTasks = (db.leadTasks || []).map((t) =>
          t.leadId === updated.id && t.tenantId === sec.tenantId && t.status === "OPEN"
            ? { ...t, status: "CANCELLED", updatedAt: nowIso }
            : t
        );
        newActivities.push({
          id: createLeadEntityId("lact"),
          tenantId: sec.tenantId,
          branchId: updated.branchId,
          leadId: updated.id,
          type: "LOST",
          summary: `Marked Lost (${updated.lostReason})`,
          actorUserId: sec.userId,
          actorName: sec.userName,
          createdAt: nowIso,
        });
      } else if (stageCfg.isTerminal === "WON") {
        updated.outcome = "WON";
        updated.nextActionAt = undefined;
        updated.nextActionType = undefined;
      } else {
        if (prev.outcome === "LOST" || prev.outcome === "WON") {
          updated.outcome = "OPEN";
          updated.lostReason = undefined;
          newActivities.push({
            id: createLeadEntityId("lact"),
            tenantId: sec.tenantId,
            branchId: updated.branchId,
            leadId: updated.id,
            type: "REOPENED",
            summary: `Reopened lead to ${stageCfg.label}`,
            actorUserId: sec.userId,
            actorName: sec.userName,
            createdAt: nowIso,
          });
        } else {
          newActivities.push({
            id: createLeadEntityId("lact"),
            tenantId: sec.tenantId,
            branchId: updated.branchId,
            leadId: updated.id,
            type: "STAGE_CHANGE",
            summary: `Moved stage from ${prev.stage} to ${stageCfg.label}`,
            metadata: { from: prev.stage, to: stageCfg.id },
            actorUserId: sec.userId,
            actorName: sec.userName,
            createdAt: nowIso,
          });
        }
      }
    }

    // Visit scheduling
    if (typeof body.visitScheduledAt === "string" && body.visitScheduledAt.trim()) {
      updated.visitScheduledAt = body.visitScheduledAt.trim();
      if (updated.stage === "new" || updated.stage === "contacted") {
        updated.stage = "visit_booked";
      }
      updated.nextActionAt = updated.visitScheduledAt;
      updated.nextActionType = "VISIT";
      const visitTask: LeadTask = {
        id: createLeadEntityId("ltask"),
        tenantId: sec.tenantId,
        branchId: updated.branchId,
        leadId: updated.id,
        title: `Scheduled library visit for ${updated.fullName}`,
        kind: "VISIT",
        dueAt: updated.visitScheduledAt,
        assignedStaffId: updated.assignedStaffId,
        assignedStaffName: updated.assignedStaffName,
        status: "OPEN",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.leadTasks = [visitTask, ...(db.leadTasks || [])];
      newActivities.push({
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: updated.branchId,
        leadId: updated.id,
        type: "VISIT",
        summary: `Booked library visit`,
        metadata: { visitScheduledAt: updated.visitScheduledAt },
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      });
    }

    if (typeof body.nextActionAt === "string") {
      updated.nextActionAt = body.nextActionAt.trim() || undefined;
    }
    if (typeof body.nextActionType === "string") {
      updated.nextActionType = (body.nextActionType as StudentLead["nextActionType"]) || undefined;
    }

    const scored = computeLeadScore(updated, nowMs);
    updated.score = scored.score;

    leads[idx] = updated;
    db.studentLeads = leads;
    if (newActivities.length > 0) {
      db.leadActivities = [...newActivities, ...(db.leadActivities || [])];
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: updated.stage !== prev.stage ? "LEAD_STAGE_CHANGE" : "LEAD_UPDATE",
      entityType: "LEAD",
      entityId: updated.id,
      beforeState: { stage: prev.stage, outcome: prev.outcome, assignedStaffId: prev.assignedStaffId },
      afterState: { stage: updated.stage, outcome: updated.outcome, assignedStaffId: updated.assignedStaffId },
      details: `Updated lead ${updated.leadCode} (${updated.fullName})`,
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      lead: applyLeadPiiMask(
        updated,
        canSeeUnmaskedLeadPhone({
          lead: updated,
          userId: sec.userId,
          canViewAll,
          canUnmaskStudentPii: contextHasPermission(sec, "STUDENT_PII_UNMASK"),
        })
      ),
    });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "LEAD_DELETE");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const { id } = await context.params;
    const leadId = decodeURIComponent(id).trim();
    const permanent = new URL(request.url).searchParams.get("permanent") === "1";

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
    if (modBlocked) return modBlocked;
    const leads = db.studentLeads || [];
    const idx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const target = leads[idx];
    const nowIso = new Date().toISOString();

    if (permanent) {
      db.studentLeads = leads.filter((l) => l.id !== target.id);
      db.leadActivities = (db.leadActivities || []).filter((a) => a.leadId !== target.id);
      db.leadTasks = (db.leadTasks || []).filter((t) => t.leadId !== target.id);
    } else {
      leads[idx] = {
        ...target,
        isArchived: true,
        archivedAt: nowIso,
        updatedAt: nowIso,
      };
      db.studentLeads = leads;
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "LEAD_DELETE",
      entityType: "LEAD",
      entityId: target.id,
      details: `${permanent ? "Permanently erased" : "Archived"} lead ${target.leadCode} (${target.fullName})`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, archived: !permanent, deleted: permanent });
  });
}
