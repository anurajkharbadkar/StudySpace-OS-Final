import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
} from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { normalizePublicImageUrl } from "@/lib/domain/public-branch-catalog";
import { parseWallClockToMinutes, sortShiftsChronologically } from "@/lib/domain/shift-collision";
import {
  getTenantModules,
  getTenantSubscriptionState,
  setTenantModules,
} from "@/lib/domain/tenant-meta";
import { validateModuleUpdatesForSubscription } from "@/lib/domain/subscription-plans";
import type { TenantModulesConfig } from "@/lib/domain/workspace-modules";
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

  const db = await getDatabase({ readonly: true });
  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  const defaultBranch = (db.branches ?? []).find(
    (b) => b.tenantId === sec.tenantId && b.isDefault
  );

  const modules = getTenantModules(db, sec.tenantId);
  const shiftsEnabled = modules.shifts;

  return NextResponse.json({
    tenantId: sec.tenantId,
    tenant: tenant ?? null,
    branch: defaultBranch ?? null,
    shiftsEnabled,
    modules,
    shifts: shiftsEnabled
      ? (db.shifts ?? []).filter(
          (s) => !s.tenantId || s.tenantId === sec.tenantId
        )
      : [],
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
      bannerUrl?: string;
      logoUrl?: string;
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
      shiftsEnabled?: boolean;
      modules?: Partial<TenantModulesConfig>;
      customShift?: {
        id?: string;
        name: string;
        code: string;
        startTime: string;
        endTime: string;
        crossesMidnight?: boolean;
        branchId?: string | null;
        isActive?: boolean;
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

    let nextBannerUrl = before.bannerUrl;
    if (body.bannerUrl !== undefined) {
      const trimmedBanner = String(body.bannerUrl).trim();
      if (!trimmedBanner) {
        nextBannerUrl = undefined;
      } else {
        const normalizedBanner = normalizePublicImageUrl(trimmedBanner);
        if (!normalizedBanner) {
          return NextResponse.json(
            {
              error:
                "Invalid Library Banner URL. Paste a Google Drive file share link or direct HTTPS image link.",
            },
            { status: 400 }
          );
        }
        nextBannerUrl = normalizedBanner;
      }
    }

    let nextLogoUrl = before.logoUrl;
    if (body.logoUrl !== undefined) {
      const trimmedLogo = String(body.logoUrl).trim();
      if (!trimmedLogo) {
        nextLogoUrl = undefined;
      } else {
        const normalizedLogo = normalizePublicImageUrl(trimmedLogo);
        if (!normalizedLogo) {
          return NextResponse.json(
            {
              error:
                "Invalid Library Logo URL. Paste a Google Drive file share link or direct HTTPS image link.",
            },
            { status: 400 }
          );
        }
        nextLogoUrl = normalizedLogo;
      }
    }

    const updatedTenant = {
      ...before,
      name: nextName,
      receiptPrefix: nextPrefix,
      address: nextAddress,
      phone: nextPhone,
      bannerUrl: nextBannerUrl,
      logoUrl: nextLogoUrl,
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

    if (body.modules && typeof body.modules === "object") {
      if (sec.role !== "PLATFORM_ADMIN") {
        const subBilling = getTenantSubscriptionState(db, sec.tenantId);
        const modCheck = validateModuleUpdatesForSubscription({
          updates: body.modules,
          tier: before.subscriptionPlan,
          addons: Array.isArray(subBilling?.addons) ? subBilling.addons : [],
        });
        if (!modCheck.allowed) {
          return NextResponse.json(
            {
              error: modCheck.error,
              code: "PLAN_UPGRADE_REQUIRED",
              requiredTier: modCheck.requiredTier,
            },
            { status: 402 }
          );
        }
      }
      setTenantModules(db, sec.tenantId, body.modules);
    }
    if (typeof body.shiftsEnabled === "boolean") {
      setTenantModules(db, sec.tenantId, { shifts: body.shiftsEnabled });
    }
    const updatedModules = getTenantModules(db, sec.tenantId);
    const shiftsEnabled = updatedModules.shifts;

    // Create or update shift if provided (SET-03)
    let createdShift = null;
    if (body.customShift?.name && body.customShift?.code) {
      if (!shiftsEnabled) {
        return NextResponse.json(
          { error: "Shift functionality is disabled for this library. Enable shifts first." },
          { status: 409 }
        );
      }
      const shiftCode = body.customShift.code.trim().toUpperCase().slice(0, 12);
      const startTimeStr = (body.customShift.startTime || "06:00 AM").trim();
      const endTimeStr = (body.customShift.endTime || "12:00 PM").trim();
      let startMin = 360;
      let endMin = 720;
      try {
        startMin = parseWallClockToMinutes(startTimeStr);
        endMin = parseWallClockToMinutes(endTimeStr);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Invalid shift time format." },
          { status: 400 }
        );
      }
      if (!/^[A-Z0-9_-]{2,12}$/.test(shiftCode)) {
        return NextResponse.json(
          { error: "Shift code must be 2–12 letters/numbers (e.g. MORN, EARLY)." },
          { status: 400 }
        );
      }

      const existingById = body.customShift.id
        ? db.shifts.find(
            (s) => s.id === body.customShift?.id && (!s.tenantId || s.tenantId === sec.tenantId)
          )
        : undefined;

      if (existingById) {
        const duplicateCode = db.shifts.find(
          (s) =>
            s.id !== existingById.id &&
            (!s.tenantId || s.tenantId === sec.tenantId) &&
            s.code.toUpperCase() === shiftCode
        );
        if (duplicateCode) {
          return NextResponse.json(
            { error: `Another shift already uses code "${shiftCode}".` },
            { status: 409 }
          );
        }
      }

      const autoOvernight =
        typeof body.customShift.crossesMidnight === "boolean"
          ? body.customShift.crossesMidnight
          : endMin <= startMin;
      const nextBranchId =
        body.customShift.branchId === null || body.customShift.branchId === ""
          ? undefined
          : typeof body.customShift.branchId === "string"
          ? body.customShift.branchId.trim() || undefined
          : existingById?.branchId;
      const nextIsActive =
        typeof body.customShift.isActive === "boolean"
          ? body.customShift.isActive
          : existingById?.isActive;

      createdShift = {
        id: existingById?.id || `shift-${sec.tenantId}-${shiftCode.toLowerCase()}`,
        tenantId: sec.tenantId,
        ...(nextBranchId ? { branchId: nextBranchId } : {}),
        name: body.customShift.name.trim(),
        code: shiftCode,
        startTime: startTimeStr,
        endTime: endTimeStr,
        crossesMidnight: autoOvernight,
        ...(nextIsActive === false ? { isActive: false } : {}),
      };
      db.shifts = sortShiftsChronologically([
        ...db.shifts.filter(
          (s) =>
            s.id !== createdShift!.id &&
            !((!s.tenantId || s.tenantId === sec.tenantId) && s.code.toUpperCase() === shiftCode)
        ),
        createdShift,
      ]);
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
      shiftsEnabled,
      modules: updatedModules,
      tenant: updatedTenant,
      branch: branchIdx !== -1 ? db.branches?.[branchIdx] : null,
      createdShift,
    });
  });
}
