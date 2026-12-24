import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import {
  computeLeadFunnelReport,
  resolveTenantLeadsConfig,
} from "@/lib/domain/student-leads";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "LEAD_REPORTS");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const url = new URL(request.url);
  const branchId = url.searchParams.get("branchId");

  const fullDb = await getDatabase();
  const modBlocked = requireModuleEnabled(fullDb, sec.tenantId, "leads");
  if (modBlocked) return modBlocked;
  const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
  const tenant = (fullDb.tenants || []).find((t) => t.id === sec.tenantId) || null;
  const config = resolveTenantLeadsConfig(tenant);

  const leads = (tenantDb.studentLeads || []).filter((l) => {
    if (branchId && branchId !== "ALL" && l.branchId && l.branchId !== branchId) {
      return false;
    }
    return true;
  });

  const leadIds = new Set(leads.map((l) => l.id));
  const activities = (tenantDb.leadActivities || []).filter((a) => leadIds.has(a.leadId));

  const report = computeLeadFunnelReport({
    leads,
    activities,
    config,
  });

  return NextResponse.json({ success: true, report });
}
