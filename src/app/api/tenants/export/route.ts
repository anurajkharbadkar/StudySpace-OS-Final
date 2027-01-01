import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { getTenantDatabase } from "@/lib/db";

/**
 * Allows a verified LIBRARY_OWNER to export their own tenant's workspace archive.
 * Cross-tenant platform exports belong exclusively to the local Admin Console.
 */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedTenantId = searchParams.get("tenantId")?.trim();
  if (requestedTenantId && requestedTenantId !== sec.tenantId) {
    return NextResponse.json(
      { error: "Access Denied: Cross-tenant export is forbidden." },
      { status: 403 }
    );
  }

  const tenantDb = await getTenantDatabase(sec.tenantId);

  return NextResponse.json({
    success: true,
    exportedAt: new Date().toISOString(),
    tenantId: sec.tenantId,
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
        (a) => (a.tenantId || "tenant-apex") === sec.tenantId
      ),
    },
  });
}
