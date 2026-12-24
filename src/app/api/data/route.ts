import { NextResponse } from "next/server";
import {
  getDatabase,
  getTenantDatabase,
  saveDatabase,
  scopeDatabaseToTenant,
} from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { maskLeadPhone } from "@/lib/domain/student-leads";
import { getTenantModules, getTenantSubscriptionState } from "@/lib/domain/tenant-meta";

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
    const modules = getTenantModules(fullDb, sec.tenantId);
    const shiftsEnabled = modules.shifts;
    const canUnmaskPii = contextHasPermission(sec, "STUDENT_PII_UNMASK");
    const maskedStudents = canUnmaskPii
      ? tenantDb.students
      : tenantDb.students.map((s) => ({
          ...s,
          phone: s.phone ? maskLeadPhone(s.phone) : "",
          emergencyContact: s.emergencyContact ? "******" : undefined,
          guardianPhone: s.guardianPhone ? "******" : undefined,
        }));
    const maskedSeats = canUnmaskPii
      ? tenantDb.seats
      : tenantDb.seats.map((s) => ({
          ...s,
          currentStudentPhone: s.currentStudentPhone
            ? maskLeadPhone(s.currentStudentPhone)
            : undefined,
        }));
    const maskedPayments = canUnmaskPii
      ? tenantDb.payments
      : tenantDb.payments.map((p) => ({
          ...p,
          studentPhone: p.studentPhone ? maskLeadPhone(p.studentPhone) : "",
        }));
    const maskedWaitlist = canUnmaskPii
      ? tenantDb.waitlist ?? []
      : (tenantDb.waitlist ?? []).map((w) => ({
          ...w,
          phone: w.phone ? maskLeadPhone(w.phone) : "",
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
            bannerUrl: currentTenant.bannerUrl,
            logoUrl: currentTenant.logoUrl,
            trialEndsAt: currentTenant.trialEndsAt,
            subscriptionPlan: currentTenant.subscriptionPlan,
            requiresInitialPayment: Boolean(
              getTenantSubscriptionState(tenantDb, currentTenant.id)
                ?.requiresInitialPayment
            ),
            shiftsEnabled,
            modules,
          }
        : null,
      branches: tenantDb.branches ?? [],
      seats: maskedSeats,
      shifts: shiftsEnabled ? tenantDb.shifts : [],
      plans: shiftsEnabled
        ? tenantDb.plans
        : tenantDb.plans.map(({ shiftId: _s, shiftIds: _ss, shiftName: _sn, ...rest }) => rest),
      students: maskedStudents,
      memberships: tenantDb.memberships,
      payments: maskedPayments,
      attendance: modules.attendance ? tenantDb.attendance : [],
      attendances: modules.attendance ? tenantDb.attendances : [],
      activeSessions: modules.attendance ? tenantDb.activeSessions : [],
      dailyClosings: tenantDb.dailyClosings,
      expenses: modules.expenses ? (tenantDb.expenses ?? []) : [],
      roomLayouts: tenantDb.roomLayouts ?? [],
      lockers: modules.lockers ? (tenantDb.lockers ?? []) : [],
      waitlist: modules.waitlist ? maskedWaitlist : [],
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
