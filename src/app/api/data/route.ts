import { NextResponse } from "next/server";
import {
  getDatabase,
  getTenantDatabase,
  saveDatabase,
  scopeDatabaseToTenant,
} from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";

export async function GET(request?: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const sec = auth.context;
    const fullDb = await getDatabase();
    const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
    const currentTenant = (fullDb.tenants ?? []).find((t) => t.id === sec.tenantId);
    const canUnmaskPii = contextHasPermission(sec, "STUDENT_PII_UNMASK");
    const maskedStudents = canUnmaskPii
      ? tenantDb.students
      : tenantDb.students.map((s) => ({
          ...s,
          emergencyContact: s.emergencyContact ? "******" : undefined,
          guardianPhone: s.guardianPhone ? "******" : undefined,
        }));

    // Strip privileged tables (users/passwordHashes, cross-tenant tenants/ownerPinHashes)
    const safeSnapshot = {
      tenantId: sec.tenantId,
      tenantMeta: currentTenant
        ? {
            id: currentTenant.id,
            name: currentTenant.name,
            code: currentTenant.code,
            receiptPrefix: currentTenant.receiptPrefix,
            trialEndsAt: currentTenant.trialEndsAt,
          }
        : null,
      branches: tenantDb.branches ?? [],
      seats: tenantDb.seats,
      shifts: tenantDb.shifts,
      plans: tenantDb.plans,
      students: maskedStudents,
      memberships: tenantDb.memberships,
      payments: tenantDb.payments,
      attendance: tenantDb.attendance,
      attendances: tenantDb.attendances,
      activeSessions: tenantDb.activeSessions,
      dailyClosings: tenantDb.dailyClosings,
      expenses: tenantDb.expenses ?? [],
      roomLayouts: tenantDb.roomLayouts ?? [],
      lockers: tenantDb.lockers ?? [],
      waitlist: tenantDb.waitlist ?? [],
      consentRecords: tenantDb.consentRecords ?? [],
      auditLogs: contextHasPermission(sec, "AUDIT_VIEW")
        ? tenantDb.auditLogs ?? []
        : [],
      lastUpdated: tenantDb.lastUpdated,
    };

    return NextResponse.json({
      success: true,
      data: safeSnapshot,
      ...safeSnapshot,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authorizeRequest(request, "TENANT_MANAGE");
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();
    const payload = body.data || body;
    await saveDatabase(payload);
    const updated = await getTenantDatabase(auth.context.tenantId);
    return NextResponse.json({
      success: true,
      data: updated,
      ...updated,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
