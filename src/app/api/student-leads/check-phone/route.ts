import { NextResponse } from "next/server";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getDatabase, scopeDatabaseToTenant } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { findLeadAndStudentMatches, maskLeadPhone } from "@/lib/domain/student-leads";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "LEAD_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const url = new URL(request.url);
  const rawPhone = url.searchParams.get("phone") || "";

  const fullDb = await getDatabase();
  const modBlocked = requireModuleEnabled(fullDb, sec.tenantId, "leads");
  if (modBlocked) return modBlocked;
  const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
  const matches = findLeadAndStudentMatches(tenantDb, sec.tenantId, rawPhone);

  const canViewAll = contextHasPermission(sec, "LEAD_VIEW_ALL");
  return NextResponse.json({
    success: true,
    normalizedPhone:
      canViewAll || matches.normalizedPhone.length < 10
        ? matches.normalizedPhone
        : maskLeadPhone(matches.normalizedPhone),
    existingStudents: matches.existingStudents,
    existingLeads: matches.existingLeads.map((l) => ({
      ...l,
      isOwnedByMe: !l.assignedStaffId || l.assignedStaffId === sec.userId,
    })),
  });
}
