import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { canAccessLeadRecord, createLeadEntityId } from "@/lib/domain/student-leads";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "LEAD_VIEW");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const { id } = await context.params;
    const leadId = decodeURIComponent(id).trim();

    const db = await getDatabase();
    const lead = (db.studentLeads || []).find(
      (l) => l.id === leadId && l.tenantId === sec.tenantId
    );
    if (!lead) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }

    const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
    const canUnmask = contextHasPermission(sec, "STUDENT_PII_UNMASK");
    const isOwnerOrCreator =
      lead.assignedStaffId === sec.userId || lead.createdByUserId === sec.userId;

    const defaultBranchId =
      (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault)?.id ?? null;

    if (
      !canAccessLeadRecord({
        lead,
        userId: sec.userId,
        canViewAll,
        branchAccessMode: sec.branchAccessMode,
        defaultBranchId,
      }) ||
      (!isOwnerOrCreator && !canViewAll && !canUnmask)
    ) {
      return NextResponse.json(
        { success: false, error: "Forbidden: permission required to unmask lead PII." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "VIEW_LEAD_PII",
      entityType: "LEAD",
      entityId: lead.id,
      details: `Revealed unmasked phone/email for lead ${lead.leadCode} (${lead.fullName})`,
    });

    db.leadActivities = [
      {
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: lead.branchId,
        leadId: lead.id,
        type: "PII_UNMASKED",
        summary: `Contact number viewed by ${sec.userName}`,
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      },
      ...(db.leadActivities || []),
    ];

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      phone: lead.phone,
      altPhone: lead.altPhone ?? null,
      guardianPhone: lead.guardianPhone ?? null,
      email: lead.email ?? null,
    });
  });
}
