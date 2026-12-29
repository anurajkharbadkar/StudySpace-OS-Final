import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { paiseToRupees, rupeesToPaise } from "@/lib/money";
import { isShiftsEnabled } from "@/lib/domain/tenant-meta";
import type { MembershipPlan, SeatingType } from "@/types";

/**
 * GET /api/plans - lists tenant membership plan catalogue
 * POST /api/plans - Owner-only (PLAN_CATALOGUE_MANAGE) creates a new plan
 * PATCH /api/plans - Owner-only (PLAN_CATALOGUE_MANAGE) updates an existing plan
 */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getTenantDatabase(auth.context.tenantId, { readonly: true });
  return NextResponse.json({ success: true, plans: db.plans || [] });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "PLAN_CATALOGUE_MANAGE");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid JSON body." }, { status: 400 });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const durationDays = typeof body.durationDays === "number" ? Math.round(body.durationDays) : 0;
    const basePricePaise =
      typeof body.basePricePaise === "number"
        ? Math.round(body.basePricePaise)
        : typeof body.basePrice === "number"
        ? rupeesToPaise(body.basePrice)
        : -1;
    const maxPauseDays =
      typeof body.maxPauseDays === "number" ? Math.max(0, Math.round(body.maxPauseDays)) : 30;
    const seatType: SeatingType =
      body.seatType === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED";

    if (!name || durationDays <= 0 || basePricePaise < 0) {
      return NextResponse.json(
        { success: false, error: "Valid plan name, positive durationDays, and non-negative price are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
    const tenantShifts = shiftsEnabled
      ? (db.shifts || []).filter(
          (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
        )
      : [];
    const rawShiftIds = shiftsEnabled
      ? Array.isArray(body.shiftIds)
        ? body.shiftIds
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
            .map((v) => v.trim())
        : typeof body.shiftId === "string" && body.shiftId.trim()
        ? [body.shiftId.trim()]
        : []
      : [];
    const requestedShiftIds = Array.from(new Set(rawShiftIds));
    if (tenantShifts.length > 0 && requestedShiftIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Every plan must be linked to at least one shift." },
        { status: 400 }
      );
    }
    const matchedShifts = requestedShiftIds
      .map((sid) =>
        (db.shifts || []).find(
          (s) => s.id === sid && (!s.tenantId || s.tenantId === sec.tenantId)
        )
      )
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    if (requestedShiftIds.length > 0 && matchedShifts.length !== requestedShiftIds.length) {
      return NextResponse.json(
        { success: false, error: "One or more selected shifts were not found." },
        { status: 400 }
      );
    }

    const newPlan: MembershipPlan = {
      id: `plan-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: sec.tenantId,
      name,
      durationDays,
      basePrice: paiseToRupees(basePricePaise),
      basePricePaise,
      branchId: typeof body.branchId === "string" ? body.branchId.trim() || undefined : undefined,
      shiftId: matchedShifts[0]?.id,
      shiftIds: matchedShifts.length > 0 ? matchedShifts.map((s) => s.id) : undefined,
      shiftName: matchedShifts.length > 0 ? matchedShifts.map((s) => s.name).join(", ") : undefined,
      seatType,
      maxPauseDays,
      billingMode: body.billingMode === "CALENDAR_MONTH" ? "CALENDAR_MONTH" : "FIXED_DAYS",
      proRataFirstMonth: Boolean(body.proRataFirstMonth),
      roundingRule:
        body.roundingRule === "CEIL_RUPEE" || body.roundingRule === "FLOOR_RUPEE"
          ? body.roundingRule
          : "NEAREST_RUPEE",
      depositPaise:
        typeof body.depositPaise === "number" && body.depositPaise >= 0
          ? Math.round(body.depositPaise)
          : undefined,
      registrationFeePaise:
        typeof body.registrationFeePaise === "number" && body.registrationFeePaise >= 0
          ? Math.round(body.registrationFeePaise)
          : undefined,
      savePercent:
        typeof body.savePercent === "number" && body.savePercent > 0 && body.savePercent <= 90
          ? Math.round(body.savePercent)
          : undefined,
      popular: Boolean(body.popular),
      isActive: body.isActive === false ? false : true,
    };

    db.plans = [...(db.plans || []), newPlan];
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "PLAN_CATALOGUE_UPDATE",
      entityType: "TENANT",
      entityId: newPlan.id,
      details: `Added plan "${newPlan.name}" (${durationDays} days, ${paiseToRupees(basePricePaise)}, maxPause ${maxPauseDays}d)`,
      afterState: newPlan as unknown as Record<string, unknown>,
    });
    await saveDatabase(db);
    return NextResponse.json({ success: true, plan: newPlan }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "PLAN_CATALOGUE_MANAGE");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const planId = typeof body?.id === "string" ? body.id.trim() : "";
    if (!planId) {
      return NextResponse.json({ success: false, error: "Plan id is required." }, { status: 400 });
    }

    const db = await getDatabase();
    const idx = (db.plans || []).findIndex(
      (p) => p.id === planId && (!p.tenantId || p.tenantId === sec.tenantId)
    );
    if (idx === -1) {
      return NextResponse.json({ success: false, error: "Plan not found." }, { status: 404 });
    }

    const before = { ...db.plans[idx] };
    const shiftsEnabled = isShiftsEnabled(db, sec.tenantId);
    const tenantShifts = shiftsEnabled
      ? (db.shifts || []).filter(
          (s) => (!s.tenantId || s.tenantId === sec.tenantId) && s.isActive !== false
        )
      : [];
    const hasExplicitShift = shiftsEnabled && Boolean(body && ("shiftIds" in body || "shiftId" in body));
    const rawShiftIds = hasExplicitShift
      ? Array.isArray(body?.shiftIds)
        ? body.shiftIds
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
            .map((v) => v.trim())
        : typeof body?.shiftId === "string" && body.shiftId.trim()
        ? [body.shiftId.trim()]
        : []
      : before.shiftIds && before.shiftIds.length > 0
      ? before.shiftIds
      : before.shiftId
      ? [before.shiftId]
      : [];
    const nextShiftIds = Array.from(new Set(rawShiftIds));
    if (hasExplicitShift && tenantShifts.length > 0 && nextShiftIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "Every plan must be linked to at least one shift." },
        { status: 400 }
      );
    }
    const matchedShifts = nextShiftIds
      .map((sid) =>
        (db.shifts || []).find(
          (s) => s.id === sid && (!s.tenantId || s.tenantId === sec.tenantId)
        )
      )
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    if (hasExplicitShift && nextShiftIds.length > 0 && matchedShifts.length !== nextShiftIds.length) {
      return NextResponse.json(
        { success: false, error: "One or more selected shifts were not found." },
        { status: 400 }
      );
    }

    const nextPricePaise =
      typeof body?.basePricePaise === "number"
        ? Math.max(0, Math.round(body.basePricePaise))
        : typeof body?.basePrice === "number"
        ? Math.max(0, rupeesToPaise(body.basePrice))
        : before.basePricePaise ?? rupeesToPaise(before.basePrice);

    const updated: MembershipPlan = {
      ...before,
      name: typeof body?.name === "string" && body.name.trim() ? body.name.trim() : before.name,
      durationDays:
        typeof body?.durationDays === "number" && body.durationDays > 0
          ? Math.round(body.durationDays)
          : before.durationDays,
      basePricePaise: nextPricePaise,
      basePrice: paiseToRupees(nextPricePaise),
      seatType:
        body?.seatType === "ROTATIONAL" || body?.seatType === "RESERVED"
          ? body.seatType
          : before.seatType,
      branchId:
        body?.branchId === null || body?.branchId === ""
          ? undefined
          : typeof body?.branchId === "string"
          ? body.branchId.trim() || undefined
          : before.branchId,
      shiftId: nextShiftIds[0],
      shiftIds: nextShiftIds.length > 0 ? nextShiftIds : undefined,
      shiftName:
        matchedShifts.length > 0
          ? matchedShifts.map((s) => s.name).join(", ")
          : nextShiftIds.length > 0
          ? before.shiftName
          : undefined,
      maxPauseDays:
        typeof body?.maxPauseDays === "number"
          ? Math.max(0, Math.round(body.maxPauseDays))
          : before.maxPauseDays,
      billingMode:
        body?.billingMode === "CALENDAR_MONTH" || body?.billingMode === "FIXED_DAYS"
          ? body.billingMode
          : before.billingMode,
      proRataFirstMonth:
        typeof body?.proRataFirstMonth === "boolean"
          ? body.proRataFirstMonth
          : before.proRataFirstMonth,
      roundingRule:
        body?.roundingRule === "CEIL_RUPEE" ||
        body?.roundingRule === "FLOOR_RUPEE" ||
        body?.roundingRule === "NEAREST_RUPEE"
          ? body.roundingRule
          : before.roundingRule,
      depositPaise:
        body?.depositPaise === null
          ? undefined
          : typeof body?.depositPaise === "number" && body.depositPaise >= 0
          ? Math.round(body.depositPaise)
          : before.depositPaise,
      registrationFeePaise:
        body?.registrationFeePaise === null
          ? undefined
          : typeof body?.registrationFeePaise === "number" && body.registrationFeePaise >= 0
          ? Math.round(body.registrationFeePaise)
          : before.registrationFeePaise,
      savePercent:
        body?.savePercent === null || body?.savePercent === 0
          ? undefined
          : typeof body?.savePercent === "number" && body.savePercent > 0 && body.savePercent <= 90
          ? Math.round(body.savePercent)
          : before.savePercent,
      popular: typeof body?.popular === "boolean" ? body.popular : before.popular,
      isActive: typeof body?.isActive === "boolean" ? body.isActive : before.isActive ?? true,
    };

    db.plans[idx] = updated;
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "PLAN_CATALOGUE_UPDATE",
      entityType: "TENANT",
      entityId: updated.id,
      details: `Updated plan "${updated.name}"`,
      beforeState: before as unknown as Record<string, unknown>,
      afterState: updated as unknown as Record<string, unknown>,
    });
    await saveDatabase(db);
    return NextResponse.json({ success: true, plan: updated });
  });
}
