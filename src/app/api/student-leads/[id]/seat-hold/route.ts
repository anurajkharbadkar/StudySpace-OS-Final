import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { validateSeatShiftAvailability } from "@/lib/domain/shift-collision";
import {
  createSeatHoldRecord,
  isSeatHeldForShift,
  pruneExpiredHolds,
} from "@/lib/domain/seat-holds";
import {
  ensureFullDayShiftForTenant,
  getTenantExtensionMeta,
  isShiftsEnabled,
  setTenantExtensionMeta,
} from "@/lib/domain/tenant-meta";
import {
  canAccessLeadRecord,
  createLeadEntityId,
  normalizeLeadPhone,
} from "@/lib/domain/student-leads";
import type { ActiveMembership } from "@/types";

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
      | { seatId?: string; shiftId?: string; holdMinutes?: number }
      | null;

    if (!body?.seatId) {
      return NextResponse.json(
        { success: false, error: "seatId is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
    if (shiftsEnabled && !body?.shiftId) {
      return NextResponse.json(
        { success: false, error: "seatId and shiftId are required." },
        { status: 400 }
      );
    }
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

    const seat = (db.seats || []).find(
      (s) => s.id === body.seatId && (s.tenantId || "tenant-apex") === sec.tenantId
    );
    const shift = shiftsEnabled
      ? (db.shifts || []).find(
          (sh) => sh.id === body.shiftId && (!sh.tenantId || sh.tenantId === sec.tenantId)
        )
      : (body.shiftId
          ? (db.shifts || []).find(
              (sh) => sh.id === body.shiftId && (!sh.tenantId || sh.tenantId === sec.tenantId)
            )
          : undefined) || ensureFullDayShiftForTenant(db, sec.tenantId);
    if (!seat || !shift) {
      return NextResponse.json({ success: false, error: "Seat or shift not found." }, { status: 404 });
    }

    const today = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString().slice(0, 10);
    const tenantSeats = (db.seats || []).filter(
      (s) => (s.tenantId || "tenant-apex") === sec.tenantId
    );
    const tenantStudentIds = new Set(
      (db.students || [])
        .filter((s) => (s.tenantId || "tenant-apex") === sec.tenantId)
        .map((s) => s.id)
    );
    const activeMemberships = (db.memberships || []).filter(
      (m): m is ActiveMembership =>
        "seatId" in m && "shiftId" in m && (!m.studentId || tenantStudentIds.has(m.studentId))
    );

    const tenantShifts = (db.shifts || []).filter(
      (sh) => !sh.tenantId || sh.tenantId === sec.tenantId
    );
    const collision = validateSeatShiftAvailability(
      seat.id,
      shift.code || shift.id,
      today,
      nextMonth,
      activeMemberships,
      { seats: tenantSeats, shifts: tenantShifts }
    );
    if (!collision.available) {
      return NextResponse.json(
        { success: false, error: collision.conflictReason || "Seat is occupied for this shift." },
        { status: 409 }
      );
    }

    const nowMs = Date.now();
    const meta = getTenantExtensionMeta(db, sec.tenantId);
    const activeHolds = pruneExpiredHolds(meta.seatHolds || [], nowMs);
    const holderRef = normalizeLeadPhone(lead.phone) || lead.id;
    const conflictHold = isSeatHeldForShift(activeHolds, seat.id, shift.id, holderRef, nowMs);
    if (conflictHold) {
      return NextResponse.json(
        { success: false, error: `Seat ${seat.seatCode} is currently held until ${conflictHold.expiresAt}.` },
        { status: 409 }
      );
    }

    const holdMinutes = Math.min(48 * 60, Math.max(15, Number(body.holdMinutes) || 120));
    const hold = createSeatHoldRecord({
      tenantId: sec.tenantId,
      seatId: seat.id,
      shiftId: shift.id,
      holderRef,
      holdMinutes,
      nowMs,
    });

    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      seatHolds: [
        hold,
        ...pruneExpiredHolds(prev.seatHolds || [], nowMs).filter((h) => h.id !== lead.seatHoldId),
      ],
    }));

    const nowIso = new Date(nowMs).toISOString();
    leads[lIdx] = {
      ...lead,
      seatHoldId: hold.id,
      preferredShiftId: shift.id,
      preferredShiftName: shift.name,
      stage: lead.stage === "new" || lead.stage === "contacted" ? "ready_to_join" : lead.stage,
      updatedAt: nowIso,
    };
    db.studentLeads = leads;
    db.leadActivities = [
      {
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: lead.branchId,
        leadId: lead.id,
        type: "SEAT_HOLD",
        summary: `Held seat ${seat.seatCode} (${shift.name}) for ${holdMinutes} min`,
        metadata: { seatId: seat.id, seatCode: seat.seatCode, holdId: hold.id, expiresAt: hold.expiresAt },
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      },
      ...(db.leadActivities || []),
    ];

    await saveDatabase(db);
    return NextResponse.json({ success: true, hold, lead: leads[lIdx] }, { status: 201 });
  });
}

export async function DELETE(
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

    const db = await getDatabase();
    const leads = db.studentLeads || [];
    const lIdx = leads.findIndex((l) => l.id === leadId && l.tenantId === sec.tenantId);
    if (lIdx === -1) {
      return NextResponse.json({ success: false, error: "Lead not found." }, { status: 404 });
    }
    const lead = leads[lIdx];
    const nowIso = new Date().toISOString();

    if (lead.seatHoldId) {
      setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
        ...prev,
        seatHolds: (prev.seatHolds || []).filter((h) => h.id !== lead.seatHoldId),
      }));
    }
    leads[lIdx] = { ...lead, seatHoldId: undefined, updatedAt: nowIso };
    db.studentLeads = leads;
    db.leadActivities = [
      {
        id: createLeadEntityId("lact"),
        tenantId: sec.tenantId,
        branchId: lead.branchId,
        leadId: lead.id,
        type: "SEAT_HOLD",
        summary: `Released seat hold`,
        actorUserId: sec.userId,
        actorName: sec.userName,
        createdAt: nowIso,
      },
      ...(db.leadActivities || []),
    ];

    await saveDatabase(db);
    return NextResponse.json({ success: true, lead: leads[lIdx] });
  });
}
