import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import {
  appendAuditLog,
  getDatabase,
  saveDatabase,
  scopeDatabaseToTenant,
} from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  allocateLeadCode,
  applyLeadCreationPlaybooks,
  applyLeadPiiMask,
  canAccessLeadRecord,
  canSeeUnmaskedLeadPhone,
  computeLeadsSummary,
  createLeadEntityId,
  findLeadAndStudentMatches,
  getLeadGroup,
  isLeadCold,
  isLeadDueTodayOrOverdue,
  isLeadOverdue,
  isValidIndianMobile,
  maskLeadPhone,
  normalizeLeadPhone,
  resolveTenantLeadsConfig,
} from "@/lib/domain/student-leads";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { matchesSearchQuery } from "@/lib/domain/formatters";
import type { LeadPriority, StudentLead } from "@/types";

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request, "LEAD_VIEW");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const url = new URL(request.url);
    const branchId = url.searchParams.get("branchId");
    const stage = url.searchParams.get("stage");
    const outcome = url.searchParams.get("outcome");
    const source = url.searchParams.get("source");
    const assignedTo = url.searchParams.get("assignedTo");
    const filter = url.searchParams.get("filter"); // due_now | overdue | cold | visits_today | archived
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const limit = Math.min(500, Math.max(10, Number(url.searchParams.get("limit")) || 200));

    const fullDb = await getDatabase({ readonly: true });
    const modBlocked = requireModuleEnabled(fullDb, sec.tenantId, "leads");
    if (modBlocked) return modBlocked;

    const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
    const tenant = (fullDb.tenants || []).find((t) => t.id === sec.tenantId) || null;
    const config = resolveTenantLeadsConfig(tenant);

    const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
    const canUnmask = contextHasPermission(sec, "STUDENT_PII_UNMASK");
    const branches = tenantDb.branches || [];
    const defaultBranchId =
      branches.find((b) => b.isDefault)?.id ?? branches[0]?.id ?? null;

    const nowMs = Date.now();
    const showArchived = filter === "archived";

    const accessible = (tenantDb.studentLeads || []).filter((lead) => {
      if (Boolean(lead.isArchived) !== showArchived) return false;
      return canAccessLeadRecord({
        lead,
        userId: sec.userId,
        canViewAll,
        branchId,
        branchAccessMode: sec.branchAccessMode,
        defaultBranchId,
      });
    });

    const summary = computeLeadsSummary(
      (tenantDb.studentLeads || []).filter((lead) =>
        canAccessLeadRecord({
          lead,
          userId: sec.userId,
          canViewAll,
          branchId,
          branchAccessMode: sec.branchAccessMode,
          defaultBranchId,
        })
      ),
      config,
      nowMs
    );

    const filtered = accessible.filter((lead) => {
      if (stage && stage !== "ALL" && lead.stage !== stage) return false;
      if (outcome && outcome !== "ALL" && lead.outcome !== outcome) return false;
      if (source && source !== "ALL" && lead.source !== source) return false;
      if (assignedTo && assignedTo !== "ALL") {
        if (assignedTo === "UNASSIGNED" && lead.assignedStaffId) return false;
        if (assignedTo === "MINE" && lead.assignedStaffId !== sec.userId) return false;
        if (assignedTo !== "UNASSIGNED" && assignedTo !== "MINE" && lead.assignedStaffId !== assignedTo) {
          return false;
        }
      }
      if (filter === "due_now" && !isLeadDueTodayOrOverdue(lead, nowMs)) return false;
      if (filter === "overdue" && !isLeadOverdue(lead, nowMs)) return false;
      if (filter === "cold" && !isLeadCold(lead, config, nowMs)) return false;
      if (filter === "visits_today") {
        if (lead.outcome !== "OPEN" || !lead.visitScheduledAt) return false;
        const todayIst = new Date(nowMs + 330 * 60_000).toISOString().slice(0, 10);
        const visitIst = new Date(Date.parse(lead.visitScheduledAt) + 330 * 60_000)
          .toISOString()
          .slice(0, 10);
        if (visitIst !== todayIst) return false;
      }
      if (q) {
        const allowPhoneSearch = canSeeUnmaskedLeadPhone({
          lead,
          userId: sec.userId,
          canViewAll,
          canUnmaskStudentPii: canUnmask,
        });
        const matched = matchesSearchQuery(
          q,
          [
            lead.fullName,
            lead.leadCode,
            lead.examGoal || "",
            lead.source,
            lead.preferredShiftName || "",
            lead.notes || "",
            !allowPhoneSearch ? lead.phone.slice(-4) : null,
          ],
          allowPhoneSearch ? [lead.phone] : []
        );
        if (!matched) return false;
      }
      return true;
    });

    const groupWeight: Record<string, number> = {
      due_now: 0,
      upcoming: 1,
      no_next_step: 2,
      closed: 3,
    };

    const sorted = [...filtered]
      .sort((a, b) => {
        const ga = groupWeight[getLeadGroup(a, nowMs)] ?? 9;
        const gb = groupWeight[getLeadGroup(b, nowMs)] ?? 9;
        if (ga !== gb) return ga - gb;
        const ta = a.nextActionAt ? Date.parse(a.nextActionAt) : Date.parse(a.createdAt);
        const tb = b.nextActionAt ? Date.parse(b.nextActionAt) : Date.parse(b.createdAt);
        if (ga === 0 || ga === 1) return ta - tb;
        return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      })
      .slice(0, limit);

    const openTasksByLeadId: Record<string, number> = {};
    for (const lt of tenantDb.leadTasks || []) {
      if (lt.status === "OPEN") {
        openTasksByLeadId[lt.leadId] = (openTasksByLeadId[lt.leadId] || 0) + 1;
      }
    }

    const maskedLeads = sorted.map((lead) =>
      applyLeadPiiMask(
        lead,
        canSeeUnmaskedLeadPhone({
          lead,
          userId: sec.userId,
          canViewAll,
          canUnmaskStudentPii: canUnmask,
        })
      )
    );

    const staffOptions = (fullDb.users || [])
      .filter(
        (u) =>
          u.tenantId === sec.tenantId &&
          u.status === "ACTIVE" &&
          String(u.role) !== "PLATFORM_ADMIN"
      )
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        defaultBranchId: u.defaultBranchId ?? null,
      }));

    return NextResponse.json({
      success: true,
      leads: maskedLeads,
      summary,
      config,
      openTasksByLeadId,
      staffOptions,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message || "Failed to load leads" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const auth = await authorizeRequest(request, "LEAD_CREATE");
      if (!auth.authorized) {
        return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
      }
      const sec = auth.context;
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
      }

      const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
      const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
      if (fullName.length < 2) {
        return NextResponse.json(
          { success: false, error: "Name must be at least 2 characters." },
          { status: 400 }
        );
      }
      const normPhone = normalizeLeadPhone(rawPhone);
      if (!isValidIndianMobile(normPhone)) {
        return NextResponse.json(
          { success: false, error: "Enter a valid 10-digit Indian mobile number." },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
      if (modBlocked) return modBlocked;

      const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId) || null;
      const config = resolveTenantLeadsConfig(tenant);

      const tenantBranches = (db.branches || []).filter((b) => b.tenantId === sec.tenantId);
      const defaultBranch = tenantBranches.find((b) => b.isDefault) || tenantBranches[0];
      let resolvedBranchId =
        typeof body.branchId === "string" && body.branchId.trim()
          ? body.branchId.trim()
          : defaultBranch?.id;

      if (sec.branchAccessMode === "LOCKED" && sec.defaultBranchId) {
        resolvedBranchId = sec.defaultBranchId;
      } else if (
        resolvedBranchId &&
        !tenantBranches.some((b) => b.id === resolvedBranchId)
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid branch selection." },
          { status: 403 }
        );
      }

      const dupAction =
        body.duplicateAction === "merge" || body.duplicateAction === "create_anyway"
          ? body.duplicateAction
          : null;

      const matches = findLeadAndStudentMatches(db, sec.tenantId, normPhone);
      const openLeadMatch = matches.existingLeads.find((l) => l.outcome === "OPEN");

      if (dupAction === "merge" && openLeadMatch) {
        const idx = (db.studentLeads || []).findIndex((l) => l.id === openLeadMatch.id);
        if (idx !== -1) {
          const prev = db.studentLeads![idx];
          const nowIso = new Date().toISOString();
          const noteAdd = typeof body.notes === "string" ? body.notes.trim() : "";
          const updated: StudentLead = {
            ...prev,
            notes: [prev.notes, noteAdd ? `[Merged repeat enquiry]: ${noteAdd}` : ""]
              .filter(Boolean)
              .join("\n"),
            updatedAt: nowIso,
          };
          db.studentLeads![idx] = updated;
          db.leadActivities = [
            {
              id: createLeadEntityId("lact"),
              tenantId: sec.tenantId,
              branchId: updated.branchId,
              leadId: updated.id,
              type: "MERGED",
              summary: `Merged duplicate enquiry by ${sec.userName}`,
              actorUserId: sec.userId,
              actorName: sec.userName,
              createdAt: nowIso,
            },
            ...(db.leadActivities || []),
          ];
          appendAuditLog(db, {
            tenantId: sec.tenantId,
            actorId: sec.userId,
            actorName: sec.userName,
            actorRole: sec.role,
            action: "LEAD_UPDATE",
            entityType: "LEAD",
            entityId: updated.id,
            details: `Merged repeat enquiry for ${updated.leadCode} (${updated.fullName})`,
          });
          await saveDatabase(db);
          return NextResponse.json({
            success: true,
            merged: true,
            lead: applyLeadPiiMask(updated, true),
          });
        }
      }

      if ((openLeadMatch || matches.existingStudents.length > 0) && dupAction !== "create_anyway") {
        const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
        return NextResponse.json(
          {
            success: false,
            code: "DUPLICATE_PHONE",
            error: openLeadMatch
              ? `An open enquiry already exists for this phone (${openLeadMatch.leadCode}).`
              : `A student with this phone is already registered (${matches.existingStudents[0].studentCode}).`,
            duplicate: {
              normalizedPhone: canViewAll ? normPhone : maskLeadPhone(normPhone),
              existingLead: openLeadMatch || null,
              existingStudent: matches.existingStudents[0] || null,
            },
          },
          { status: 409 }
        );
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const leadId = createLeadEntityId("sl");
      const leadCode = allocateLeadCode(db, sec.tenantId);

      const shiftId =
        typeof body.preferredShiftId === "string" && body.preferredShiftId.trim()
          ? body.preferredShiftId.trim()
          : undefined;
      const matchedShift = shiftId
        ? (db.shifts || []).find((s) => s.id === shiftId && (!s.tenantId || s.tenantId === sec.tenantId))
        : undefined;

      const requestedStage =
        typeof body.stage === "string" &&
        config.stages.some((st) => st.id === body.stage && st.enabled && !st.isTerminal)
          ? body.stage
          : "new";

      const priority: LeadPriority =
        body.priority === "HOT" || body.priority === "COLD" || body.priority === "WARM"
          ? body.priority
          : "WARM";

      const requestedStaffId =
        typeof body.assignedStaffId === "string" &&
        body.assignedStaffId.trim() &&
        contextHasPermission(sec, "LEAD_ASSIGN")
          ? body.assignedStaffId.trim()
          : undefined;
      const assignedStaff = requestedStaffId
        ? (db.users || []).find((u) => u.id === requestedStaffId && u.tenantId === sec.tenantId)
        : undefined;

      const nextActionAt =
        typeof body.nextActionAt === "string" && body.nextActionAt.trim()
          ? body.nextActionAt.trim()
          : undefined;

      const baseLead: StudentLead = {
        id: leadId,
        tenantId: sec.tenantId,
        ...(resolvedBranchId ? { branchId: resolvedBranchId } : {}),
        leadCode,
        fullName,
        phone: normPhone,
        rawPhone,
        ...(typeof body.altPhone === "string" && body.altPhone.trim()
          ? { altPhone: normalizeLeadPhone(body.altPhone) }
          : {}),
        ...(typeof body.email === "string" && body.email.trim()
          ? { email: body.email.trim().toLowerCase() }
          : {}),
        stage: requestedStage,
        outcome: "OPEN",
        source:
          typeof body.source === "string" && body.source.trim()
            ? body.source.trim()
            : "Walk-in",
        ...(typeof body.sourceCampaign === "string" && body.sourceCampaign.trim()
          ? { sourceCampaign: body.sourceCampaign.trim() }
          : {}),
        ...(typeof body.referrerStudentId === "string" && body.referrerStudentId.trim()
          ? { referrerStudentId: body.referrerStudentId.trim() }
          : {}),
        priority,
        score: 50,
        ...(matchedShift
          ? { preferredShiftId: matchedShift.id, preferredShiftName: matchedShift.name }
          : {}),
        ...(typeof body.preferredSeatType === "string" && body.preferredSeatType.trim()
          ? { preferredSeatType: body.preferredSeatType.trim() }
          : {}),
        ...(typeof body.preferredZone === "string" && body.preferredZone.trim()
          ? { preferredZone: body.preferredZone.trim() }
          : {}),
        ...(typeof body.preferredPlanId === "string" && body.preferredPlanId.trim()
          ? { preferredPlanId: body.preferredPlanId.trim() }
          : {}),
        ...(typeof body.examGoal === "string" && body.examGoal.trim()
          ? { examGoal: body.examGoal.trim() }
          : {}),
        ...(typeof body.expectedJoinDate === "string" && body.expectedJoinDate.trim()
          ? { expectedJoinDate: body.expectedJoinDate.trim() }
          : {}),
        ...(typeof body.budgetPaise === "number" && body.budgetPaise >= 0
          ? { budgetPaise: Math.round(body.budgetPaise) }
          : {}),
        ...(assignedStaff
          ? { assignedStaffId: assignedStaff.id, assignedStaffName: assignedStaff.fullName }
          : {}),
        ...(nextActionAt
          ? {
              nextActionAt,
              nextActionType:
                body.nextActionType === "WHATSAPP" ||
                body.nextActionType === "VISIT" ||
                body.nextActionType === "TRIAL" ||
                body.nextActionType === "FOLLOW_UP"
                  ? body.nextActionType
                  : "CALL",
            }
          : {}),
        ...(typeof body.visitScheduledAt === "string" && body.visitScheduledAt.trim()
          ? { visitScheduledAt: body.visitScheduledAt.trim(), stage: "visit_booked" }
          : {}),
        ...(typeof body.notes === "string" && body.notes.trim()
          ? { notes: body.notes.trim() }
          : {}),
        ...(body.customFields && typeof body.customFields === "object" && !Array.isArray(body.customFields)
          ? { customFields: body.customFields as Record<string, string> }
          : {}),
        whatsappOptIn: body.whatsappOptIn !== false,
        consentGivenAt: nowIso,
        privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        createdByUserId: sec.userId,
        createdByName: sec.userName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const playbookResult = applyLeadCreationPlaybooks({
        db,
        lead: baseLead,
        tenant,
        creatorUser: { id: sec.userId, fullName: sec.userName },
        nowMs,
      });

      db.studentLeads = [playbookResult.lead, ...(db.studentLeads || [])];
      db.leadActivities = [playbookResult.createdActivity, ...(db.leadActivities || [])];
      if (playbookResult.initialTask) {
        db.leadTasks = [playbookResult.initialTask, ...(db.leadTasks || [])];
      }

      appendAuditLog(db, {
        tenantId: sec.tenantId,
        actorId: sec.userId,
        actorName: sec.userName,
        actorRole: sec.role,
        action: "LEAD_CREATE",
        entityType: "LEAD",
        entityId: playbookResult.lead.id,
        details: `Created enquiry ${playbookResult.lead.leadCode} (${playbookResult.lead.fullName}, source: ${playbookResult.lead.source})`,
      });

      await saveDatabase(db);

      return NextResponse.json(
        {
          success: true,
          lead: playbookResult.lead,
          initialTask: playbookResult.initialTask ?? null,
        },
        { status: 201 }
      );
    } catch (error) {
      return NextResponse.json(
        { success: false, error: (error as Error).message || "Failed to create lead" },
        { status: 500 }
      );
    }
  });
}
