import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  allocateLeadCode,
  applyLeadCreationPlaybooks,
  createLeadEntityId,
  findLeadAndStudentMatches,
  isValidIndianMobile,
  normalizeLeadPhone,
} from "@/lib/domain/student-leads";
import {
  ensureFullDayShiftForTenant,
  isModuleEnabled,
  isShiftsEnabled,
} from "@/lib/domain/tenant-meta";
import type { SeatZone, StudentLead, WaitlistEntry } from "@/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode || "").trim().toUpperCase();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      studentName?: string;
      phone?: string;
      preferredShiftId?: string;
      preferredZone?: SeatZone;
      notes?: string;
      website?: string; // silent honeypot
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid request payload." }, { status: 400 });
    }

    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json(
        { success: true, message: "Added to the shift waitlist." },
        { status: 201 }
      );
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "public";

    const ipRate = await checkDistributedRateLimit(`pub-waitlist:ip:${clientIp}`, 10, 15 * 60_000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many waitlist requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const studentName = (body.studentName || "").trim();
    const phone = normalizeLeadPhone(body.phone || "");
    if (studentName.length < 2 || !isValidIndianMobile(phone)) {
      return NextResponse.json(
        { success: false, error: "Enter your full name and valid 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const branch = (db.branches || []).find(
      (b) =>
        b.isActive !== false &&
        (b.publicStatus || "PUBLISHED") !== "DRAFT" &&
        ((b.slug || "").toUpperCase() === code ||
          b.code.toUpperCase() === code ||
          b.id.toUpperCase() === code)
    );
    if (!branch) {
      return NextResponse.json({ success: false, error: "Study library branch not found." }, { status: 404 });
    }

    const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId) || null;
    if (tenant && tenant.status === "SUSPENDED") {
      return NextResponse.json({ success: false, error: "Branch unavailable." }, { status: 404 });
    }
    if (!isModuleEnabled(db, branch.tenantId, "waitlist")) {
      return NextResponse.json(
        { success: false, error: "Waitlist is disabled for this library." },
        { status: 403 }
      );
    }

    const shiftsEnabled = isShiftsEnabled(db, branch.tenantId);
    const shift = shiftsEnabled
      ? (body.preferredShiftId
          ? (db.shifts || []).find(
              (s) => s.id === body.preferredShiftId && (!s.tenantId || s.tenantId === branch.tenantId)
            )
          : undefined) ||
        (db.shifts || []).find(
          (s) => (!s.tenantId || s.tenantId === branch.tenantId) && (!s.branchId || s.branchId === branch.id)
        )
      : ensureFullDayShiftForTenant(db, branch.tenantId);

    if (!shift) {
      return NextResponse.json({ success: false, error: "Select a valid shift." }, { status: 400 });
    }

    const existingWaitlist = db.waitlist || [];
    const duplicate = existingWaitlist.find(
      (w) =>
        w.tenantId === branch.tenantId &&
        normalizeLeadPhone(w.phone) === phone &&
        w.preferredShiftId === shift.id &&
        (w.status === "WAITING" || w.status === "OFFERED")
    );
    if (duplicate) {
      return NextResponse.json(
        {
          success: true,
          alreadyWaitlisted: true,
          entry: duplicate,
          message: `You are already on the ${shift.name} waitlist. Our desk will WhatsApp you when a seat opens.`,
        },
        { status: 200 }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const entry: WaitlistEntry = {
      id: `wl-pub-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: branch.tenantId,
      studentName: studentName.slice(0, 80),
      phone,
      preferredShiftId: shift.id,
      preferredZone: body.preferredZone || "General",
      notes: [body.notes?.trim(), `Public Waitlist (${branch.code} - ${shift.name})`]
        .filter(Boolean)
        .join(" | "),
      status: "WAITING",
      createdAt: nowIso,
    };

    db.waitlist = [entry, ...existingWaitlist];

    // Also log into Leads pipeline so reception gets immediate Focus visibility
    const matches = findLeadAndStudentMatches(db, branch.tenantId, phone);
    if (matches.existingLeads.every((l) => l.outcome !== "OPEN")) {
      const baseLead: StudentLead = {
        id: createLeadEntityId("sl"),
        tenantId: branch.tenantId,
        branchId: branch.id,
        leadCode: allocateLeadCode(db, branch.tenantId),
        fullName: studentName.slice(0, 80),
        phone,
        stage: "new",
        outcome: "OPEN",
        source: "Waitlist (Public Page)",
        priority: "HOT",
        score: 80,
        preferredShiftId: shift.id,
        preferredShiftName: shift.name,
        preferredZone: body.preferredZone,
        waitlistEntryId: entry.id,
        notes: entry.notes,
        whatsappOptIn: true,
        consentGivenAt: nowIso,
        createdByName: "Public Waitlist",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const applied = applyLeadCreationPlaybooks({
        db,
        lead: baseLead,
        tenant,
        creatorUser: null,
        nowMs,
      });
      db.studentLeads = [applied.lead, ...(db.studentLeads || [])];
      db.leadActivities = [applied.createdActivity, ...(db.leadActivities || [])];
      if (applied.initialTask) {
        db.leadTasks = [applied.initialTask, ...(db.leadTasks || [])];
      }
    }

    appendAuditLog(db, {
      tenantId: branch.tenantId,
      actorId: "public-waitlist",
      actorName: studentName.slice(0, 80),
      actorRole: "FRONT_DESK_OPERATOR",
      action: "LEAD_CREATE",
      entityType: "LEAD",
      entityId: entry.id,
      details: `${studentName} joined public waitlist for ${shift.name} at ${branch.code}`,
    });

    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        entry,
        message: `Added to the ${shift.name} waitlist. We will notify you as soon as a seat opens.`,
      },
      { status: 201 }
    );
  });
}
