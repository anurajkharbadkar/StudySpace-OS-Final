import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  getOnboardingState,
  getStudentAppSettings,
  getTenantModules,
  getTenantSubscriptionState,
  setOnboardingState,
  setTenantModules,
  upsertStudentAppSettings,
} from "@/lib/domain/tenant-meta";
import {
  getEffectiveMaxSeats,
  getSaasPlanByTier,
  isModuleIncludedInSubscription,
  normalizeBillingCycle,
  validateModuleUpdatesForSubscription,
} from "@/lib/domain/subscription-plans";
import type { TenantModulesConfig } from "@/lib/domain/workspace-modules";
import type { Branch } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const db = await getDatabase({ readonly: true });
  const state = getOnboardingState(db, sec.tenantId) ?? null;
  const branch =
    (db.branches ?? []).find((b) => b.tenantId === sec.tenantId && b.isDefault) ||
    (db.branches ?? []).find((b) => b.tenantId === sec.tenantId);
  const appSettings = getStudentAppSettings(db, sec.tenantId);
  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  const branchId = branch?.id;
  const modules = getTenantModules(db, sec.tenantId);
  const shiftsEnabled = modules.shifts;
  const branchShifts = shiftsEnabled
    ? (db.shifts ?? []).filter(
        (s) => s.tenantId === sec.tenantId && (!branchId || s.branchId === branchId) && s.isActive
      )
    : [];
  const branchPlans = (db.plans ?? []).filter(
    (p) => p.tenantId === sec.tenantId && (!branchId || p.branchId === branchId) && p.isActive
  );
  const seatCount = (db.seats ?? []).filter(
    (s) => s.tenantId === sec.tenantId && (!branchId || s.branchId === branchId)
  ).length;
  const studentsCount = (db.students ?? []).filter(
    (s) => s.tenantId === sec.tenantId && !s.id.startsWith("smp-")
  ).length;
  const teamCount = (db.users ?? []).filter(
    (u) => u.tenantId === sec.tenantId && u.id !== sec.userId
  ).length;
  const activeBranchesCount = (db.branches ?? []).filter(
    (b) => b.tenantId === sec.tenantId && b.isActive !== false
  ).length;
  const totalActiveSeatsCount = (db.seats ?? []).filter(
    (s) => s.tenantId === sec.tenantId && s.isActive !== false
  ).length;
  const planDef = getSaasPlanByTier(tenant?.subscriptionPlan);
  const subBilling = getTenantSubscriptionState(db, sec.tenantId);
  const extraSeats = subBilling?.extraSeats ?? 0;

  return NextResponse.json({
    success: true,
    shiftsEnabled,
    modules,
    subscription: {
      tier: planDef.tier,
      code: planDef.code,
      planName: planDef.name,
      billingCycle: normalizeBillingCycle(subBilling?.billingCycle, "MONTHLY"),
      baseMaxSeats: planDef.maxSeats,
      extraSeats,
      maxSeats: getEffectiveMaxSeats(planDef.tier, extraSeats),
      maxBranches: planDef.maxBranches,
      activeBranchesCount,
      activeSeatsCount: totalActiveSeatsCount,
      addons: Array.isArray(subBilling?.addons) ? subBilling.addons : [],
    },
    onboarding: state,
    tenantName: tenant?.name || "Study Library",
    branchDefaults: branch
      ? {
          id: branch.id,
          name: branch.name,
          code: branch.code || "MAIN",
          publicSlug: branch.slug || (branch.code || "main").toLowerCase(),
          address: branch.address || "",
          phone: branch.phone || "",
          openingHours: branch.openingHours || "06:00 AM - 11:00 PM",
          publicStatus: branch.publicStatus || "PUBLISHED",
        }
      : null,
    paymentUpiId: appSettings.paymentGateway.upiId || "",
    summary: {
      seatCount,
      studentsCount,
      teamCount,
      shifts: branchShifts.map((s) => ({
        id: s.id,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
      })),
      plans: branchPlans.map((p) => ({
        id: p.id,
        name: p.name,
        shiftId: p.shiftId,
        durationDays: p.durationDays,
        price: p.basePrice,
      })),
      reminders: {
        quietHoursEnabled: true,
      },
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Only library owners can update setup state." },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      confirmBranchDetails?: boolean;
      branchDetails?: {
        address?: string;
        phone?: string;
        openingHours?: string;
      };
      confirmShiftsAndFees?: boolean;
      upiId?: string;
      dismissChecklistDays?: number;
      reopenChecklist?: boolean;
      markGateQrOpened?: boolean;
      markRemindersConfigured?: boolean;
      markFeaturesReviewed?: boolean;
      publicStatus?: "PUBLISHED" | "DRAFT";
      shiftsEnabled?: boolean;
      modules?: Partial<TenantModulesConfig>;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const db = await getDatabase();
    const nowIso = new Date().toISOString();
    const tenantRecord = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const subBilling = getTenantSubscriptionState(db, sec.tenantId);
    const tenantAddons = Array.isArray(subBilling?.addons) ? subBilling.addons : [];

    if (sec.role !== "PLATFORM_ADMIN") {
      const modCheck = validateModuleUpdatesForSubscription({
        updates: body.modules,
        tier: tenantRecord?.subscriptionPlan,
        addons: tenantAddons,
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
      if (body.publicStatus === "PUBLISHED") {
        const pubCheck = isModuleIncludedInSubscription({
          key: "publicPage",
          tier: tenantRecord?.subscriptionPlan,
          addons: tenantAddons,
        });
        if (!pubCheck.included) {
          return NextResponse.json(
            {
              error: pubCheck.reason,
              code: "PLAN_UPGRADE_REQUIRED",
              requiredTier: pubCheck.minTier,
            },
            { status: 402 }
          );
        }
      }
    }

    // Update branch details or public visibility if supplied
    if (body.branchDetails || body.publicStatus) {
      const branches = db.branches ?? [];
      let bIdx = branches.findIndex((b) => b.tenantId === sec.tenantId && b.isDefault);
      if (bIdx === -1) bIdx = branches.findIndex((b) => b.tenantId === sec.tenantId);
      if (bIdx !== -1) {
        const before: Branch = branches[bIdx];
        branches[bIdx] = {
          ...before,
          ...(body.branchDetails?.address !== undefined
            ? { address: body.branchDetails.address.trim().slice(0, 220) }
            : {}),
          ...(body.branchDetails?.phone !== undefined
            ? { phone: body.branchDetails.phone.trim().slice(0, 24) }
            : {}),
          ...(body.branchDetails?.openingHours !== undefined &&
          body.branchDetails.openingHours.trim()
            ? { openingHours: body.branchDetails.openingHours.trim().slice(0, 64) }
            : {}),
          ...(body.publicStatus === "PUBLISHED" || body.publicStatus === "DRAFT"
            ? { publicStatus: body.publicStatus }
            : {}),
        };
        db.branches = branches;
      }
    }

    // Save UPI ID if supplied from Step 3 Launch Strip
    if (body.upiId !== undefined) {
      const cleanUpi = body.upiId.trim().slice(0, 80);
      if (cleanUpi && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
        return NextResponse.json(
          { error: "Enter a valid UPI ID (e.g. apexstudy@okicici)." },
          { status: 400 }
        );
      }
      const prevSettings = getStudentAppSettings(db, sec.tenantId);
      upsertStudentAppSettings(db, sec.tenantId, {
        ...prevSettings,
        paymentGateway: {
          ...prevSettings.paymentGateway,
          upiId: cleanUpi,
        },
      });
    }

    const updatedState = setOnboardingState(db, sec.tenantId, (prev) => {
      const base = prev ?? {
        startedAt: nowIso,
        updatedAt: nowIso,
      };
      const next = {
        ...base,
        launchStepsConfirmed: {
          ...(base.launchStepsConfirmed ?? {}),
          ...(body.confirmBranchDetails ? { branchDetails: true } : {}),
          ...(body.confirmShiftsAndFees ? { shiftsAndFees: true } : {}),
        },
        ...(body.markGateQrOpened ? { gateQrOpenedAt: nowIso } : {}),
        ...(body.markRemindersConfigured ? { remindersConfiguredAt: nowIso } : {}),
        ...(body.markFeaturesReviewed ? { featuresReviewedAt: nowIso } : {}),
        updatedAt: nowIso,
      };

      if (body.reopenChecklist) {
        delete next.checklistDismissedUntil;
      } else if (
        typeof body.dismissChecklistDays === "number" &&
        Number.isFinite(body.dismissChecklistDays) &&
        body.dismissChecklistDays > 0
      ) {
        const clampedDays = Math.min(30, Math.max(1, Math.round(body.dismissChecklistDays)));
        next.checklistDismissedUntil = new Date(
          Date.now() + clampedDays * 86_400_000
        ).toISOString();
      }

      if (next.launchStepsConfirmed?.branchDetails && next.launchStepsConfirmed?.shiftsAndFees) {
        next.launchCompletedAt = next.launchCompletedAt || nowIso;
      }

      return next;
    });

    if (body.modules && typeof body.modules === "object") {
      setTenantModules(db, sec.tenantId, body.modules);
    }
    if (typeof body.shiftsEnabled === "boolean") {
      setTenantModules(db, sec.tenantId, { shifts: body.shiftsEnabled });
    }
    const updatedModules = getTenantModules(db, sec.tenantId);

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details:
        typeof body.shiftsEnabled === "boolean" || body.modules
          ? "Updated workspace modules and seating preferences during setup"
          : "Updated library onboarding progress",
    });

    await saveDatabase(db);
    return NextResponse.json({
      success: true,
      shiftsEnabled: updatedModules.shifts,
      modules: updatedModules,
      onboarding: updatedState,
    });
  });
}
