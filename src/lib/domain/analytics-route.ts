import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { computeAnalyticsPayload } from "@/lib/domain/analytics-engine";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { resolveTenantLeadsConfig } from "@/lib/domain/student-leads";
import { getTenantModules } from "@/lib/domain/tenant-meta";

function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

/**
 * Shared Analytics GET handler serving both `/api/analytics` and `/api/reports/analytics`.
 * Enforces server-derived `tenantId`, locked-branch isolation, and role-based payload stripping.
 */
export async function handleAnalyticsGet(
  request: Request,
  options?: { requireFinancialView?: boolean }
) {
  try {
    const auth = await authorizeRequest(
      request,
      options?.requireFinancialView
        ? "REPORTS_FINANCIAL_VIEW"
        : ["REPORTS_FINANCIAL_VIEW", "LEAD_REPORTS"]
    );
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const sec = auth.context;

    const url = new URL(request.url);
    const from = url.searchParams.get("from")?.trim() || undefined;
    const to = url.searchParams.get("to")?.trim() || undefined;
    const rawBranchId = url.searchParams.get("branchId")?.trim() || undefined;
    const planId = url.searchParams.get("planId")?.trim() || undefined;
    const shiftId = url.searchParams.get("shiftId")?.trim() || undefined;

    if (from && !isValidIsoCalendarDate(from)) {
      return NextResponse.json(
        { success: false, error: `Invalid from date "${from}": expected YYYY-MM-DD.` },
        { status: 400 }
      );
    }
    if (to && !isValidIsoCalendarDate(to)) {
      return NextResponse.json(
        { success: false, error: `Invalid to date "${to}": expected YYYY-MM-DD.` },
        { status: 400 }
      );
    }
    if (from && to && from > to) {
      return NextResponse.json(
        { success: false, error: "Invalid date range: from date cannot be after to date." },
        { status: 400 }
      );
    }

    const effectiveBranchId =
      !sec.isOwnerOrAdmin &&
      sec.branchAccessMode === "LOCKED" &&
      sec.defaultBranchId
        ? sec.defaultBranchId
        : rawBranchId && rawBranchId !== "ALL"
        ? rawBranchId
        : undefined;

    const fullDb = await getDatabase();
    const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
    const tenant = (fullDb.tenants || []).find((t) => t.id === sec.tenantId) || null;
    const modules = getTenantModules(fullDb, sec.tenantId);

    const canViewFinancials = contextHasPermission(sec, "REPORTS_FINANCIAL_VIEW");
    const canViewLeads =
      modules.leads !== false && contextHasPermission(sec, "LEAD_REPORTS");
    const attendanceEnabled = modules.attendance !== false;
    const leadsConfig = canViewLeads ? resolveTenantLeadsConfig(tenant) : undefined;
    const todayIso = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
      .toISOString()
      .slice(0, 10);

    const payload = computeAnalyticsPayload({
      db: tenantDb,
      todayIso,
      filters: {
        from,
        to,
        branchId: effectiveBranchId,
        planId,
        shiftId,
      },
      permissions: {
        canViewFinancials,
        canViewLeads,
        attendanceEnabled,
      },
      leadsConfig,
    });

    return NextResponse.json({
      success: true,
      ...payload,
      // Backward-compatible top-level mirrors used by `/api/reports/analytics` consumers
      attendanceHeatmap: payload.spaceUtilization.attendanceHeatmap,
      shiftOccupancy: payload.spaceUtilization.shiftOccupancy,
      cohortRetention: payload.retentionAndChurn.cohortRetention,
      expensesSummary: payload.revenueIntelligence
        ? {
            totalExpensesPaise: payload.revenueIntelligence.totalExpensesPaise,
            byCategory: payload.revenueIntelligence.expensesByCategory,
          }
        : null,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to compute analytics",
      },
      { status: 500 }
    );
  }
}
