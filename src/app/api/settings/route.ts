import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
} from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog, FocusRulesConfig } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json(
      { error: active.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  const db = await getDatabase();
  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  const defaultBranch = (db.branches ?? []).find(
    (b) => b.tenantId === sec.tenantId && b.isDefault
  );

  return NextResponse.json({
    tenantId: sec.tenantId,
    tenant: tenant ?? null,
    branch: defaultBranch ?? null,
    shifts: (db.shifts ?? []).filter(
      (s) => !s.tenantId || s.tenantId === sec.tenantId
    ),
    plans: (db.plans ?? []).filter(
      (p) => !p.tenantId || p.tenantId === sec.tenantId
    ),
  });
}

export async function POST(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json(
      { error: active.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  if (!contextHasPermission(sec, "SETTINGS_MODIFY")) {
    return NextResponse.json(
      { error: "Forbidden: only owners or platform admins can modify settings." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      name?: string;
      address?: string;
      phone?: string;
      receiptPrefix?: string;
      gracePeriodDays?: number;
      expiringWindowDays?: number;
      seatHoldMinutes?: number;
      renewalStartPolicy?: "TODAY" | "OLD_END_DATE";
      pauseSeatPolicy?: "HOLD_SEAT" | "RELEASE_SEAT";
      dailyClosingCutoffTime?: string;
      focusRulesConfig?: FocusRulesConfig;
      refundPolicy?: string;
      receiptFooter?: string;
      gstin?: string;
      customShift?: {
        id?: string;
        name: string;
        code: string;
        startTime: string;
        endTime: string;
        crossesMidnight?: boolean;
      };
    };

    const db = await getDatabase();
    const tenants = db.tenants ?? [];
    const idx = tenants.findIndex((t) => t.id === sec.tenantId);

    if (idx === -1) {
      return NextResponse.json(
        { error: "Tenant configuration not found." },
        { status: 404 }
      );
    }

    const before = { ...tenants[idx] };
    const nextName = body.name?.trim() || before.name;
    const nextPrefix =
      body.receiptPrefix?.trim().toUpperCase().slice(0, 6) ||
      before.receiptPrefix;
    const nextAddress =
      body.address !== undefined ? body.address.trim() : before.address;
    const nextPhone =
      body.phone !== undefined ? body.phone.trim() : before.phone;

    const updatedTenant = {
      ...before,
      name: nextName,
      receiptPrefix: nextPrefix,
      address: nextAddress,
      phone: nextPhone,
      renewalStartPolicy: body.renewalStartPolicy ?? before.renewalStartPolicy,
      pauseSeatPolicy: body.pauseSeatPolicy ?? before.pauseSeatPolicy,
      dailyClosingCutoffTime:
        body.dailyClosingCutoffTime ?? before.dailyClosingCutoffTime,
      focusRulesConfig: body.focusRulesConfig
        ? { ...(before.focusRulesConfig ?? {}), ...body.focusRulesConfig }
        : before.focusRulesConfig,
    };

    tenants[idx] = updatedTenant;
    db.tenants = tenants;

    // Update default branch rules if provided (SET-05, SET-07)
    const branches = db.branches ?? [];
    const branchIdx = branches.findIndex(
      (b) => b.tenantId === sec.tenantId && b.isDefault
    );
    if (branchIdx !== -1) {
      const b = branches[branchIdx];
      branches[branchIdx] = {
        ...b,
        receiptPrefix: nextPrefix,
        gracePeriodDays: body.gracePeriodDays ?? b.gracePeriodDays,
        expiringWindowDays:
          body.focusRulesConfig?.expiringWindowDays ??
          body.expiringWindowDays ??
          b.expiringWindowDays,
        seatHoldMinutes: body.seatHoldMinutes ?? b.seatHoldMinutes,
        renewalStartPolicy: body.renewalStartPolicy ?? b.renewalStartPolicy,
        pauseSeatPolicy: body.pauseSeatPolicy ?? b.pauseSeatPolicy,
        dailyClosingCutoffTime:
          body.dailyClosingCutoffTime ?? b.dailyClosingCutoffTime,
        focusRulesConfig: body.focusRulesConfig
          ? { ...(b.focusRulesConfig ?? {}), ...body.focusRulesConfig }
          : b.focusRulesConfig,
        refundPolicy: body.refundPolicy ?? b.refundPolicy,
        receiptFooter: body.receiptFooter ?? b.receiptFooter,
        gstin: body.gstin ?? b.gstin,
      };
      db.branches = branches;
    }

    // Create or update shift if provided (SET-03)
    let createdShift = null;
    if (body.customShift?.name && body.customShift?.code) {
      const shiftCode = body.customShift.code.trim().toUpperCase();
      const existingById = body.customShift.id
        ? db.shifts.find((s) => s.id === body.customShift?.id && (!s.tenantId || s.tenantId === sec.tenantId))
        : undefined;
      createdShift = {
        id: existingById?.id || `shift-${sec.tenantId}-${shiftCode.toLowerCase()}`,
        tenantId: sec.tenantId,
        branchId: existingById?.branchId,
        name: body.customShift.name.trim(),
        code: shiftCode,
        startTime: body.customShift.startTime || "06:00 AM",
        endTime: body.customShift.endTime || "12:00 PM",
        crossesMidnight: Boolean(body.customShift.crossesMidnight),
      };
      db.shifts = [
        ...db.shifts.filter(
          (s) =>
            s.id !== createdShift!.id &&
            !(s.tenantId === sec.tenantId && s.code === shiftCode)
        ),
        createdShift,
      ];
    }

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Updated library settings (${updatedTenant.name}, prefix ${updatedTenant.receiptPrefix})`,
      beforeState: before as unknown as Record<string, unknown>,
      afterState: updatedTenant as unknown as Record<string, unknown>,
      timestamp: new Date().toISOString(),
    };

    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      tenant: updatedTenant,
      branch: branchIdx !== -1 ? db.branches?.[branchIdx] : null,
      createdShift,
    });
  });
}
