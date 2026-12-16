import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { canAccessLeadRecord, createLeadEntityId } from "@/lib/domain/student-leads";
import type { WaitlistEntry } from "@/types";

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
      | { preferredShiftId?: string; preferredZone?: string; notes?: string }
      | null;

    const db = await getDatabase();
    const leads = db.studentLeads || [];
    const lIdx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (lIdx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }
    const lead = leads[lIdx];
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

    const shiftId =
      body?.preferredShiftId ||
      lead.preferredShiftId ||
      (db.shifts || []).find((s) => !s.tenantId || s.tenantId === sec.tenantId)?.id ||
      "";
    if (!shiftId) {
      return NextResponse.json({ success: false, error: "No shift configured." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const entry: WaitlistEntry = {
      id: createLeadEntityId("wl"),
      tenantId: sec.tenantId,
      studentName: lead.fullName,
      phone: lead.phone,
      preferredShiftId: shiftId,
      ...(body?.preferredZone || lead.preferredZone
        ? { preferredZone: body?.preferredZone || lead.preferredZone }
        : {}),
      notes: body?.notes?.trim() || `From lead ${lead.leadCode}`,
      leadId: lead.id,
      status: "WAITING",
      createdAt: nowIso,
    };

    db.waitlist = [entry, ...(db.waitlist || [])];
    leads[lIdx] = {
      ...lead,
      waitlistEntryId: entry.id,
      preferredShiftId: shiftId,
      updatedAt: nowIso,
    };
    db.studentLeads = leads;
    db.leadActivities = [
      {
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: lead.branchId,
        leadId: lead.id,
        type: "WAITLIST",
        summary: `Added to seat waitlist`,
        metadata: { waitlistEntryId: entry.id, preferredShiftId: shiftId },
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      },
      ...(db.leadActivities || []),
    ];

    await saveDatabase(db);
    return NextResponse.json({ success: true, waitlistEntry: entry, lead: leads[lIdx] }, { status: 201 });
  });
}
