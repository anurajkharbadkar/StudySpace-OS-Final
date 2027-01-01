import { NextResponse } from "next/server";
import {
  getDatabase,
  getTenantDatabase,
  saveDatabase,
  scopeDatabaseToTenant,
} from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { resolveEffectivePermissions } from "@/lib/auth/permissions";
import { maskLeadPhone } from "@/lib/domain/student-leads";
import {
  getTenantExtensionMeta,
  getTenantModules,
  getTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import {
  computeEnrichedAttendanceState,
  summarizeOverstayStatuses,
} from "@/lib/domain/overstay";
import { getEffectiveMaxSeats } from "@/lib/domain/subscription-plans";

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const sec = auth.context;
    const fullDb = await getDatabase({ readonly: true });
    const currentTenant = (fullDb.tenants ?? []).find((t) => t.id === sec.tenantId);
    const currentUser = (fullDb.users ?? []).find(
      (u) => u.id === sec.userId && u.tenantId === sec.tenantId
    );
    const sessionBlock = {
      authenticated: true,
      ownerPinConfigured: Boolean(currentTenant?.ownerPinHash),
      user: {
        id: sec.userId,
        fullName: sec.userName,
        tenantId: sec.tenantId,
        role: sec.role,
        canonicalRole: sec.canonicalRole,
        defaultBranchId: sec.defaultBranchId ?? null,
        branchAccessMode:
          sec.branchAccessMode ?? (sec.isOwnerOrAdmin ? "MULTI_BRANCH" : "LOCKED"),
        avatarUrl: currentUser?.avatarUrl ?? null,
        mustChangePassword: Boolean(
          currentUser?.mustChangePassword || sec.mustChangePassword
        ),
        permissionOverrides: sec.permissionOverrides ?? {},
        effectivePermissions: resolveEffectivePermissions(
          sec.canonicalRole,
          sec.permissionOverrides
        ),
        authenticatedByCookie: Boolean(sec.authenticatedByCookie),
      },
    };

    // Platform Admin only needs session bootstrap; skip tenant operational slicing
    if (sec.canonicalRole === "PLATFORM_ADMIN") {
      const adminSnapshot = {
        tenantId: sec.tenantId,
        adminOnly: true,
        session: sessionBlock,
      };
      return NextResponse.json({
        success: true,
        data: adminSnapshot,
        ...adminSnapshot,
      });
    }

    const tenantDb = scopeDatabaseToTenant(fullDb, sec.tenantId);
    const modules = getTenantModules(fullDb, sec.tenantId);
    const shiftsEnabled = modules.shifts;
    const canUnmaskPii = contextHasPermission(sec, "STUDENT_PII_UNMASK");
    const maskedStudents = tenantDb.students.map((s) => ({
      ...s,
      phone: canUnmaskPii ? s.phone : s.phone ? maskLeadPhone(s.phone) : "",
      emergencyContact: canUnmaskPii
        ? s.emergencyContact
        : s.emergencyContact
        ? "******"
        : undefined,
      guardianPhone: canUnmaskPii
        ? s.guardianPhone
        : s.guardianPhone
        ? "******"
        : undefined,
      // Omit heavy base64 document blobs from workspace-wide bootstrap; loaded on student detail page
      ...(Array.isArray(s.documents)
        ? {
            documents: s.documents.map(({ dataUrl: _d, ...meta }) => ({
              ...meta,
              dataUrl: "",
            })),
          }
        : {}),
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

    const attendanceState = modules.attendance
      ? computeEnrichedAttendanceState({
          tenantId: sec.tenantId,
          rawSessions: tenantDb.activeSessions || [],
          students: tenantDb.students,
          shifts: tenantDb.shifts,
        })
      : {
          activeSessions: [],
          overstaySummary: summarizeOverstayStatuses([]),
        };

    const nowIso = new Date().toISOString();
    const leadsDueCount =
      modules.leads !== false && contextHasPermission(sec, "LEAD_VIEW")
        ? (tenantDb.studentLeads ?? []).filter(
            (l) =>
              !l.isArchived &&
              l.outcome === "OPEN" &&
              Boolean(l.nextActionAt) &&
              l.nextActionAt! <= nowIso
          ).length
        : 0;
    const pendingStudentRequests =
      modules.studentApp !== false && contextHasPermission(sec, "STUDENT_APP_VIEW")
        ? (tenantDb.studentRequests ?? []).filter(
            (r) => r.status === "SENT" || r.status === "SEEN"
          ).length
        : 0;
    const pendingErasureRequests =
      modules.studentApp !== false &&
      (contextHasPermission(sec, "SETTINGS_MODIFY") ||
        contextHasPermission(sec, "STUDENT_APP_SETTINGS"))
        ? (tenantDb.erasureRequests ?? []).filter((r) => r.status === "PENDING").length
        : 0;
    const pendingRequestsCount = pendingStudentRequests + pendingErasureRequests;
    const tenantExtMeta =
      modules.helpdesk !== false
        ? getTenantExtensionMeta(fullDb, sec.tenantId)
        : null;
    const openHelpdeskCount =
      modules.helpdesk !== false
        ? (tenantExtMeta?.helpdeskTickets ?? []).filter(
            (t) => t.status !== "RESOLVED"
          ).length
        : 0;

    // Strip privileged tables (users/passwordHashes, cross-tenant tenants/ownerPinHashes),
    // redundant duplicate attendances copy, and sub-module arrays fetched directly on their own routes.
    const safeSnapshot = {
      tenantId: sec.tenantId,
      session: sessionBlock,
      leadsDueCount,
      pendingRequestsCount,
      openHelpdeskCount,
      tenantMeta: currentTenant
        ? {
            id: currentTenant.id,
            name: currentTenant.name,
            slug: currentTenant.slug,
            code: currentTenant.code,
            receiptPrefix: currentTenant.receiptPrefix,
            bannerUrl: currentTenant.bannerUrl,
            logoUrl: currentTenant.logoUrl,
            trialEndsAt: currentTenant.trialEndsAt,
            subscriptionPlan: currentTenant.subscriptionPlan,
            subscriptionAddons:
              getTenantSubscriptionState(tenantDb, currentTenant.id)?.addons ?? [],
            subscriptionExtraSeats:
              getTenantSubscriptionState(tenantDb, currentTenant.id)?.extraSeats ?? 0,
            subscriptionMaxSeats: getEffectiveMaxSeats(
              currentTenant.subscriptionPlan,
              getTenantSubscriptionState(tenantDb, currentTenant.id)?.extraSeats ?? 0
            ),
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
      payments: maskedPayments,
      attendance: modules.attendance ? tenantDb.attendance : [],
      activeSessions: attendanceState.activeSessions,
      overstaySummary: attendanceState.overstaySummary,
      dailyClosings: tenantDb.dailyClosings,
      expenses: modules.expenses ? (tenantDb.expenses ?? []) : [],
      lockers: modules.lockers ? (tenantDb.lockers ?? []) : [],
      waitlist: modules.waitlist ? maskedWaitlist : [],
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
