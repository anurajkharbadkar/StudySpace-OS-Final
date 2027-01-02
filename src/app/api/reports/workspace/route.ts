import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { computeReportsPayload } from "@/lib/domain/reports-engine";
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
 * GET /api/reports/workspace
 * Powers the Reports Hub UI with server-enforced RBAC, locked-branch scoping,
 * and unified period/comparison calculations.
 */
export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request, [
      "REPORTS_FINANCIAL_VIEW",
      "CSV_EXPORT",
    ]);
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
    const shiftId = url.searchParams.get("shiftId")?.trim() || undefined;
    const paymentMethod = url.searchParams.get("method")?.trim() || undefined;
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;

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
    const todayIso = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
      .toISOString()
      .slice(0, 10);

    const payload = computeReportsPayload({
      db: tenantDb,
      tenantId: sec.tenantId,
      todayIso,
      libraryName: tenant?.name || "Study Library",
      canViewFinancials,
      attendanceEnabled: modules.attendance !== false,
      filters: {
        from,
        to,
        branchId: effectiveBranchId,
        shiftId: shiftId && shiftId !== "ALL" ? shiftId : undefined,
        paymentMethod:
          paymentMethod && paymentMethod !== "ALL" ? paymentMethod : undefined,
        studentId: studentId || undefined,
      },
    });

    return NextResponse.json({ success: true, ...payload });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to load reports workspace.",
      },
      { status: 500 }
    );
  }
}
