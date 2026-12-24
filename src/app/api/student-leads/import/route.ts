import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  allocateLeadCode,
  applyLeadCreationPlaybooks,
  createLeadEntityId,
  findLeadAndStudentMatches,
  isValidIndianMobile,
  normalizeLeadPhone,
} from "@/lib/domain/student-leads";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import type { StudentLead } from "@/types";

interface ImportLeadRow {
  fullName?: string;
  phone?: string;
  source?: string;
  examGoal?: string;
  notes?: string;
  preferredShiftId?: string;
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "LEAD_CREATE");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as
      | { rows?: ImportLeadRow[]; branchId?: string }
      | null;

    const rows = Array.isArray(body?.rows) ? body.rows.slice(0, 500) : [];
    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Provide at least one row to import." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, sec.tenantId, "leads");
    if (modBlocked) return modBlocked;
    const tenant = (db.tenants || []).find((t) => t.id === sec.tenantId) || null;
    const tenantBranches = (db.branches || []).filter((b) => b.tenantId === sec.tenantId);
    const branchId =
      sec.branchAccessMode === "LOCKED" && sec.defaultBranchId
        ? sec.defaultBranchId
        : typeof body?.branchId === "string" &&
            tenantBranches.some((b) => b.id === body.branchId)
          ? body.branchId
          : (tenantBranches.find((b) => b.isDefault) || tenantBranches[0])?.id;

    let createdCount = 0;
    let skippedDuplicate = 0;
    const errors: Array<{ row: number; reason: string }> = [];
    const seenPhones = new Set<string>();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const fullName = String(r.fullName || "").trim();
      const normPhone = normalizeLeadPhone(String(r.phone || ""));
      if (fullName.length < 2 || !isValidIndianMobile(normPhone)) {
        errors.push({ row: i + 1, reason: "Invalid name or 10-digit mobile number" });
        continue;
      }
      if (seenPhones.has(normPhone)) {
        skippedDuplicate += 1;
        continue;
      }
      seenPhones.add(normPhone);

      const matches = findLeadAndStudentMatches(db, sec.tenantId, normPhone);
      if (
        matches.existingStudents.length > 0 ||
        matches.existingLeads.some((l) => l.outcome === "OPEN")
      ) {
        skippedDuplicate += 1;
        continue;
      }

      const leadCode = allocateLeadCode(db, sec.tenantId);
      const baseLead: StudentLead = {
        id: createLeadEntityId("sl"),
        tenantId: sec.tenantId,
        ...(branchId ? { branchId } : {}),
        leadCode,
        fullName,
        phone: normPhone,
        stage: "new",
        outcome: "OPEN",
        source: String(r.source || "CSV Import").trim() || "CSV Import",
        priority: "WARM",
        score: 50,
        ...(r.examGoal?.trim() ? { examGoal: r.examGoal.trim() } : {}),
        ...(r.notes?.trim() ? { notes: r.notes.trim() } : {}),
        whatsappOptIn: true,
        consentGivenAt: nowIso,
        privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
        createdByUserId: sec.userId,
        createdByName: sec.userName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const res = applyLeadCreationPlaybooks({
        db,
        lead: baseLead,
        tenant,
        creatorUser: { id: sec.userId, fullName: sec.userName },
        nowMs: nowMs + i,
      });

      db.studentLeads = [res.lead, ...(db.studentLeads || [])];
      db.leadActivities = [res.createdActivity, ...(db.leadActivities || [])];
      if (res.initialTask) {
        db.leadTasks = [res.initialTask, ...(db.leadTasks || [])];
      }
      createdCount += 1;
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "LEAD_CREATE",
      entityType: "LEAD",
      entityId: "bulk-import",
      details: `CSV imported ${createdCount} leads (${skippedDuplicate} duplicates skipped, ${errors.length} invalid rows)`,
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      createdCount,
      skippedDuplicate,
      errorCount: errors.length,
      errors: errors.slice(0, 20),
    });
  });
}
