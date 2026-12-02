import { NextResponse } from "next/server";
import { getSecurityContext } from "@/lib/auth";
import { hasPermission } from "@/lib/auth/session";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog, Tenant } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "TENANT_MANAGE")) {
    return NextResponse.json(
      { error: "Forbidden: PLATFORM_ADMIN role required." },
      { status: 403 }
    );
  }

  const db = await getDatabase();
  const url = new URL(request.url);
  const exportTenantId = url.searchParams.get("exportTenantId")?.trim();

  if (exportTenantId) {
    const tenant = (db.tenants ?? []).find((t) => t.id === exportTenantId);
    if (!tenant) {
      return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
    }

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      tenant,
      users: (db.users ?? [])
        .filter((u) => u.tenantId === exportTenantId)
        .map((u) => ({
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          status: u.status,
        })),
      seats: db.seats.filter((s) => s.tenantId === exportTenantId),
      students: db.students.filter((s) => s.tenantId === exportTenantId),
      payments: db.payments.filter((p) => p.tenantId === exportTenantId),
      attendance: db.attendance.filter((a) => a.tenantId === exportTenantId),
      expenses: (db.expenses ?? []).filter((e) => e.tenantId === exportTenantId),
      dailyClosings: (db.dailyClosings ?? []).filter(
        (d) => d.tenantId === exportTenantId
      ),
    };

    return NextResponse.json(exportPayload, {
      headers: {
        "Content-Disposition": `attachment; filename="tenant-export-${exportTenantId}.json"`,
      },
    });
  }

  const tenants = (db.tenants ?? []).map((t) => ({
    ...t,
    seatsCount: db.seats.filter((s) => s.tenantId === t.id).length,
    studentsCount: db.students.filter((s) => s.tenantId === t.id).length,
    staffCount: (db.users ?? []).filter((u) => u.tenantId === t.id).length,
  }));

  return NextResponse.json({ tenants });
}

export async function POST(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "TENANT_MANAGE")) {
    return NextResponse.json(
      { error: "Forbidden: PLATFORM_ADMIN role required." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      name?: string;
      code?: string;
      address?: string;
      phone?: string;
      subscriptionPlan?: "BASIC" | "PRO" | "ENTERPRISE";
    };

    const name = body.name?.trim();
    const code = body.code?.trim().toUpperCase().slice(0, 6);
    if (!name || !code) {
      return NextResponse.json(
        { error: "Tenant name and 2-6 character code are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const tenants = db.tenants ?? [];
    const tenantId = `tenant-${code.toLowerCase()}`;

    if (tenants.some((t) => t.id === tenantId || t.code === code)) {
      return NextResponse.json(
        { error: `Tenant with code '${code}' already exists.` },
        { status: 409 }
      );
    }

    const newTenant: Tenant = {
      id: tenantId,
      name,
      code,
      address: body.address?.trim() || "",
      phone: body.phone?.trim() || "",
      status: "ACTIVE",
      subscriptionPlan: body.subscriptionPlan || "PRO",
      timezone: "Asia/Kolkata",
      receiptPrefix: code,
      createdAt: new Date().toISOString().split("T")[0],
    };

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: newTenant.id,
      details: `Platform admin provisioned tenant ${newTenant.name} (${newTenant.code})`,
      afterState: newTenant as unknown as Record<string, unknown>,
      timestamp: new Date().toISOString(),
    };

    db.tenants = [newTenant, ...tenants];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, tenant: newTenant }, { status: 201 });
  });
}

export async function PATCH(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "TENANT_MANAGE")) {
    return NextResponse.json(
      { error: "Forbidden: PLATFORM_ADMIN role required." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      tenantId?: string;
      status?: "ACTIVE" | "SUSPENDED";
      subscriptionPlan?: "BASIC" | "PRO" | "ENTERPRISE";
    };

    if (!body.tenantId) {
      return NextResponse.json(
        { error: "tenantId is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const tenants = db.tenants ?? [];
    const idx = tenants.findIndex((t) => t.id === body.tenantId);

    if (idx === -1) {
      return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
    }

    const before = tenants[idx];
    const updated: Tenant = {
      ...before,
      status: body.status ?? before.status,
      subscriptionPlan: body.subscriptionPlan ?? before.subscriptionPlan,
    };

    tenants[idx] = updated;
    db.tenants = tenants;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: updated.id,
      details: `Platform admin updated tenant ${updated.id} status=${updated.status}`,
      beforeState: { status: before.status, plan: before.subscriptionPlan },
      afterState: { status: updated.status, plan: updated.subscriptionPlan },
      timestamp: new Date().toISOString(),
    };

    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, tenant: updated });
  });
}

export async function DELETE(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  if (!hasPermission(sec.canonicalRole, "TENANT_MANAGE")) {
    return NextResponse.json(
      { error: "Forbidden: PLATFORM_ADMIN role required." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json()) as {
      tenantId?: string;
      confirmTenantId?: string;
    };

    if (!body.tenantId || body.confirmTenantId !== body.tenantId) {
      return NextResponse.json(
        {
          error:
            "Verified deletion requires confirmTenantId to match tenantId.",
        },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const tenants = db.tenants ?? [];
    const target = tenants.find((t) => t.id === body.tenantId);

    if (!target) {
      return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
    }

    const deletedCounts = {
      users: (db.users ?? []).filter((u) => u.tenantId === body.tenantId).length,
      seats: db.seats.filter((s) => s.tenantId === body.tenantId).length,
      students: db.students.filter((s) => s.tenantId === body.tenantId).length,
      payments: db.payments.filter((p) => p.tenantId === body.tenantId).length,
    };

    db.tenants = tenants.filter((t) => t.id !== body.tenantId);
    db.users = (db.users ?? []).filter((u) => u.tenantId !== body.tenantId);
    db.seats = db.seats.filter((s) => s.tenantId !== body.tenantId);
    db.students = db.students.filter((s) => s.tenantId !== body.tenantId);
    db.payments = db.payments.filter((p) => p.tenantId !== body.tenantId);
    db.attendance = db.attendance.filter((a) => a.tenantId !== body.tenantId);
    db.expenses = (db.expenses ?? []).filter(
      (e) => e.tenantId !== body.tenantId
    );
    db.dailyClosings = (db.dailyClosings ?? []).filter(
      (d) => d.tenantId !== body.tenantId
    );

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: target.id,
      details: `Platform admin verified deletion of tenant ${target.name} (${target.id})`,
      beforeState: deletedCounts,
      timestamp: new Date().toISOString(),
    };

    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({
      success: true,
      deletedTenantId: target.id,
      deletedCounts,
    });
  });
}
