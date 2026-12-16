import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { canAccessLeadRecord, createLeadEntityId } from "@/lib/domain/student-leads";
import type { LeadTask, LeadTaskKind, LeadTaskStatus } from "@/types";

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
      | { title?: string; kind?: LeadTaskKind; dueAt?: string; notes?: string }
      | null;

    if (!body?.title?.trim() || !body?.dueAt?.trim()) {
      return NextResponse.json(
        { success: false, error: "Task title and dueAt timestamp are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const leads = db.studentLeads || [];
    const idx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }
    const lead = leads[idx];
    const defaultBranchId =
      (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault)?.id ?? null;
    if (
      !canAccessLeadRecord({
        lead,
        userId: sec.userId,
        canViewAll: contextHasPermission(sec, "LEAD_VIEW_ALL"),
        branchAccessMode: sec.branchAccessMode,
        defaultBranchId,
      })
    ) {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const task: LeadTask = {
      id: createLeadEntityId("ltask"),
      tenantId: sec.tenantId,
      branchId: lead.branchId,
      leadId: lead.id,
      title: body.title.trim(),
      kind: body.kind || "CALL",
      dueAt: body.dueAt.trim(),
      assignedStaffId: lead.assignedStaffId || sec.userId,
      assignedStaffName: lead.assignedStaffName || sec.userName,
      status: "OPEN",
      ...(body.notes?.trim() ? { notes: body.notes.trim() } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.leadTasks = [task, ...(db.leadTasks || [])];
    leads[idx] = {
      ...lead,
      nextActionAt: task.dueAt,
      nextActionType: task.kind,
      updatedAt: nowIso,
    };
    db.studentLeads = leads;
    await saveDatabase(db);

    return NextResponse.json({ success: true, task, lead: leads[idx] }, { status: 201 });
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
    const body = (await request.json().catch(() => null)) as
      | { taskId?: string; status?: LeadTaskStatus; dueAt?: string }
      | null;

    if (!body?.taskId) {
      return NextResponse.json({ success: false, error: "taskId is required." }, { status: 400 });
    }

    const db = await getDatabase();
    const tasks = db.leadTasks || [];
    const tIdx = tasks.findIndex(
      (t) => t.id === body.taskId && t.leadId === leadId && t.tenantId === sec.tenantId
    );
    if (tIdx === -1) {
      return NextResponse.json({ success: false, error: "Task not found." }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const prevTask = tasks[tIdx];
    const nextStatus: LeadTaskStatus = body.status || prevTask.status;
    tasks[tIdx] = {
      ...prevTask,
      status: nextStatus,
      ...(body.dueAt ? { dueAt: body.dueAt } : {}),
      ...(nextStatus === "DONE" ? { completedAt: nowIso, completedBy: sec.userName } : {}),
      updatedAt: nowIso,
    };
    db.leadTasks = tasks;

    if (nextStatus === "DONE") {
      db.leadActivities = [
        {
          id: createLeadEntityId("lact"),
          tenantId: sec.tenantId,
          branchId: prevTask.branchId,
          leadId,
          type: "TASK_DONE",
          summary: `Completed task: ${prevTask.title}`,
          actorUserId: sec.userId,
          actorName: sec.userName,
          createdAt: nowIso,
        },
        ...(db.leadActivities || []),
      ];
    }

    const nextOpen = tasks
      .filter((t) => t.leadId === leadId && t.tenantId === sec.tenantId && t.status === "OPEN")
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];

    const leads = db.studentLeads || [];
    const lIdx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (lIdx !== -1) {
      leads[lIdx] = {
        ...leads[lIdx],
        nextActionAt: nextOpen?.dueAt,
        nextActionType: nextOpen?.kind,
        updatedAt: nowIso,
      };
      db.studentLeads = leads;
    }

    await saveDatabase(db);
    return NextResponse.json({ success: true, task: tasks[tIdx], lead: lIdx !== -1 ? leads[lIdx] : null });
  });
}
