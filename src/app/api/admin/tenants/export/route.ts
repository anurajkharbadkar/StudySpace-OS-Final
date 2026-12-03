import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { getTenantDatabase } from "@/lib/db";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedTenantId = searchParams.get("tenantId")?.trim();
  const targetTenantId =
    sec.canonicalRole === "PLATFORM_ADMIN" && requestedTenantId
      ? requestedTenantId
      : sec.tenantId;

  if (requestedTenantId && requestedTenantId !== sec.tenantId && sec.canonicalRole !== "PLATFORM_ADMIN") {
    return NextResponse.json(
      { error: "Access Denied: Cross-tenant export is forbidden." },
      { status: 403 }
    );
  }

  const tenantDb = await getTenantDatabase(targetTenantId);

  return NextResponse.json({
    success: true,
    exportedAt: new Date().toISOString(),
    tenantId: targetTenantId,
    data: {
      branches: tenantDb.branches ?? [],
      seats: tenantDb.seats,
      shifts: tenantDb.shifts,
      plans: tenantDb.plans,
      students: tenantDb.students,
      memberships: tenantDb.memberships,
      payments: tenantDb.payments,
      attendances: tenantDb.attendances,
      expenses: tenantDb.expenses ?? [],
      dailyClosings: tenantDb.dailyClosings,
      consentRecords: tenantDb.consentRecords ?? [],
      auditLogs: (tenantDb.auditLogs ?? []).filter(
        (a) => (a.tenantId || "tenant-apex") === targetTenantId
      ),
    },
  });
}
