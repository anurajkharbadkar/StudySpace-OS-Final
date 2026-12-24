import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { CURRENT_PRIVACY_NOTICE_VERSION } from "@/lib/domain/dpdp";
import { isModuleEnabled, isShiftsEnabled } from "@/lib/domain/tenant-meta";
import {
  findBranchAndRedirectBySlugOrCode,
  UNAVAILABLE_PUBLIC_PAGE_MESSAGE,
} from "@/lib/domain/public-branch";
import {
  allocateLeadCode,
  applyLeadCreationPlaybooks,
  createLeadEntityId,
  findLeadAndStudentMatches,
  isValidIndianMobile,
  normalizeLeadPhone,
  resolveTenantLeadsConfig,
} from "@/lib/domain/student-leads";
import type { StudentLead } from "@/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode).trim().toUpperCase();
  const db = await getDatabase();
  const branch = findBranchAndRedirectBySlugOrCode(db, code).branch;
  const tenant = branch ? (db.tenants || []).find((t) => t.id === branch.tenantId) || null : null;

  if (
    !branch ||
    (tenant && tenant.status === "SUSPENDED") ||
    (branch.publicStatus || "PUBLISHED") === "DRAFT" ||
    !isModuleEnabled(db, branch.tenantId, "publicPage")
  ) {
    return NextResponse.json(
      { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
      { status: 404 }
    );
  }
  const config = resolveTenantLeadsConfig(tenant);
  const shiftsEnabled = isShiftsEnabled(db, branch.tenantId);
  const shifts = shiftsEnabled
    ? (db.shifts || [])
        .filter((s) => (!s.tenantId || s.tenantId === branch.tenantId) && (!s.branchId || s.branchId === branch.id))
        .map((s) => ({
          id: s.id,
          name: s.name,
          startTime: s.startTime,
          endTime: s.endTime,
        }))
    : [];

  const plans = (db.plans || [])
    .filter((p) => (!p.tenantId || p.tenantId === branch.tenantId) && (!p.branchId || p.branchId === branch.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      durationDays: p.durationDays,
      basePricePaise: p.basePricePaise,
    }));

  return NextResponse.json({
    success: true,
    libraryName: tenant?.name || branch.name,
    branch: {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      address: branch.address || "",
      phone: branch.phone || "",
      mapUrl: branch.mapUrl || "",
      openingHours: branch.openingHours || "",
    },
    shiftsEnabled,
    shifts,
    plans,
    categories: config.categories,
    customFields: config.customFields.filter((cf) => cf.enabled && cf.showInQuickAdd),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode).trim().toUpperCase();

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as
      | {
          fullName?: string;
          phone?: string;
          preferredShiftId?: string;
          examGoal?: string;
          notes?: string;
          source?: string;
          campaign?: string;
          referrerStudentId?: string;
          privacyAccepted?: boolean;
          whatsappOptIn?: boolean;
          website?: string; // honeypot
          customFields?: Record<string, string>;
        }
      | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    // Silent honeypot for automated bots
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json(
        {
          success: true,
          message: "Thank you! Our desk team will contact you shortly.",
        },
        { status: 201 }
      );
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "public";

    const ipRate = await checkDistributedRateLimit(`enquire:ip:${clientIp}`, 10, 60 * 60_000);
    if (!ipRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many requests. Please wait ${ipRate.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    const renderedAt = Number((body as { formRenderedAt?: unknown }).formRenderedAt);
    if (Number.isFinite(renderedAt) && renderedAt > 0 && Date.now() - renderedAt < 1500) {
      return NextResponse.json(
        {
          success: true,
          message: "Thank you! Our desk team will contact you shortly.",
        },
        { status: 201 }
      );
    }

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    if (fullName.length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter your full name." },
        { status: 400 }
      );
    }

    const normPhone = normalizeLeadPhone(body.phone || "");
    if (!isValidIndianMobile(normPhone)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 10-digit Indian mobile number." },
        { status: 400 }
      );
    }

    if (!body.privacyAccepted) {
      return NextResponse.json(
        { success: false, error: "Please accept the privacy notice so we can contact you." },
        { status: 400 }
      );
    }

    const phoneRate = await checkDistributedRateLimit(`enquire:phone:${normPhone}`, 3, 24 * 60 * 60_000);
    if (!phoneRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "We recently received your enquiry. Our front desk will call you shortly.",
        },
        { status: 429 }
      );
    }

    const db = await getDatabase();
    const branch = findBranchAndRedirectBySlugOrCode(db, code).branch;
    const tenant = branch ? (db.tenants || []).find((t) => t.id === branch.tenantId) || null : null;

    if (
      !branch ||
      (tenant && tenant.status === "SUSPENDED") ||
      (branch.publicStatus || "PUBLISHED") === "DRAFT" ||
      !isModuleEnabled(db, branch.tenantId, "publicPage") ||
      !isModuleEnabled(db, branch.tenantId, "leads")
    ) {
      return NextResponse.json(
        { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
        { status: 404 }
      );
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Check existing open enquiry for deduplication without leaking internal staff data
    const matches = findLeadAndStudentMatches(db, branch.tenantId, normPhone);
    const existingOpen = matches.existingLeads.find((l) => l.outcome === "OPEN");
    if (existingOpen) {
      const idx = (db.studentLeads || []).findIndex((l) => l.id === existingOpen.id);
      if (idx !== -1) {
        const prev = db.studentLeads![idx];
        db.studentLeads![idx] = {
          ...prev,
          updatedAt: nowIso,
          notes: [prev.notes, body.notes?.trim() ? `[Public repeat]: ${body.notes.trim()}` : ""]
            .filter(Boolean)
            .join("\n"),
        };
        db.leadActivities = [
          {
            id: createLeadEntityId("lact"),
            tenantId: branch.tenantId,
            branchId: branch.id,
            leadId: prev.id,
            type: "CREATED",
            summary: `Submitted repeat public enquiry${body.campaign ? ` (${body.campaign})` : ""}`,
            actorName: fullName,
            createdAt: nowIso,
          },
          ...(db.leadActivities || []),
        ];
        await saveDatabase(db);
      }
      return NextResponse.json(
        {
          success: true,
          deduplicated: true,
          branch: {
            name: branch.name,
            phone: branch.phone || "",
            mapUrl: branch.mapUrl || "",
            address: branch.address || "",
          },
          message: "Thank you! We received your enquiry and our team will contact you shortly.",
        },
        { status: 201 }
      );
    }

    const shift = body.preferredShiftId
      ? (db.shifts || []).find(
          (s) => s.id === body.preferredShiftId && (!s.tenantId || s.tenantId === branch.tenantId)
        )
      : undefined;

    const leadCode = allocateLeadCode(db, branch.tenantId);
    const baseLead: StudentLead = {
      id: createLeadEntityId("sl"),
      tenantId: branch.tenantId,
      branchId: branch.id,
      leadCode,
      fullName,
      phone: normPhone,
      stage: "new",
      outcome: "OPEN",
      source: body.source?.trim() || "Website / QR",
      ...(body.campaign?.trim() ? { sourceCampaign: body.campaign.trim() } : {}),
      ...(body.referrerStudentId?.trim() ? { referrerStudentId: body.referrerStudentId.trim() } : {}),
      priority: "WARM",
      score: 50,
      ...(shift ? { preferredShiftId: shift.id, preferredShiftName: shift.name } : {}),
      ...(body.examGoal?.trim() ? { examGoal: body.examGoal.trim() } : {}),
      ...(body.notes?.trim() ? { notes: body.notes.trim() } : {}),
      ...(body.customFields ? { customFields: body.customFields } : {}),
      whatsappOptIn: body.whatsappOptIn !== false,
      consentGivenAt: nowIso,
      privacyNoticeVersion: CURRENT_PRIVACY_NOTICE_VERSION,
      createdByName: "Public Enquiry",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const res = applyLeadCreationPlaybooks({
      db,
      lead: baseLead,
      tenant,
      creatorUser: null,
      nowMs,
    });

    db.studentLeads = [res.lead, ...(db.studentLeads || [])];
    db.leadActivities = [res.createdActivity, ...(db.leadActivities || [])];
    if (res.initialTask) {
      db.leadTasks = [res.initialTask, ...(db.leadTasks || [])];
    }

    await saveDatabase(db);

    return NextResponse.json(
      {
        success: true,
        leadCode: res.lead.leadCode,
        branch: {
          name: branch.name,
          phone: branch.phone || "",
          mapUrl: branch.mapUrl || "",
          address: branch.address || "",
        },
        message: "Thank you! Your enquiry has been sent to the library front desk.",
      },
      { status: 201 }
    );
  });
}
