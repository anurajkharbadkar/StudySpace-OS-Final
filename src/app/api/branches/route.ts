import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog, Branch } from "@/types";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const db = await getDatabase();
  const branches = (db.branches ?? []).filter(
    (b) => b.tenantId === sec.tenantId
  );

  return NextResponse.json({
    success: true,
    tenantId: sec.tenantId,
    branches,
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      name?: string;
      code?: string;
      address?: string;
      phone?: string;
      receiptPrefix?: string;
      openingHours?: string;
      gracePeriodDays?: number;
      expiringWindowDays?: number;
      seatHoldMinutes?: number;
      gstin?: string;
    } | null;

    const name = body?.name?.trim();
    const code = body?.code?.trim().toUpperCase();
    if (!name || !code) {
      return NextResponse.json(
        { error: "Branch name and code are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const branches = db.branches ?? [];

    const duplicate = branches.find(
      (b) => b.tenantId === sec.tenantId && b.code.toUpperCase() === code
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Branch code '${code}' already exists for this library.` },
        { status: 409 }
      );
    }

    const created: Branch = {
      id: `branch-${sec.tenantId}-${Date.now()}`,
      tenantId: sec.tenantId,
      name,
      code,
      address: body?.address?.trim() || "",
      phone: body?.phone?.trim() || "",
      openingHours: body?.openingHours?.trim() || "06:00 AM - 11:00 PM",
      receiptPrefix: body?.receiptPrefix?.trim().toUpperCase() || code,
      gstin: body?.gstin?.trim() || "",
      gracePeriodDays: Number(body?.gracePeriodDays ?? 3),
      expiringWindowDays: Number(body?.expiringWindowDays ?? 7),
      seatHoldMinutes: Number(body?.seatHoldMinutes ?? 10),
      isDefault: branches.filter((b) => b.tenantId === sec.tenantId).length === 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    db.branches = [...branches, created];

    const auditEntry: AuditLog = {
      id: `aud-branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: created.id,
      details: `Created branch ${created.name} (${created.code})`,
      afterState: { branchId: created.id, code: created.code },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json(
      { success: true, branch: created },
      { status: 201 }
    );
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as Partial<Branch> & {
      id?: string;
    } | null;

    if (!body?.id) {
      return NextResponse.json(
        { error: "Branch id is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const branches = db.branches ?? [];
    const idx = branches.findIndex(
      (b) => b.id === body.id && b.tenantId === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json(
        { error: "Branch not found for this library." },
        { status: 404 }
      );
    }

    const before = branches[idx];
    const gracePeriodDays =
      body.gracePeriodDays !== undefined
        ? Number(body.gracePeriodDays)
        : before.gracePeriodDays;
    const expiringWindowDays =
      body.expiringWindowDays !== undefined
        ? Number(body.expiringWindowDays)
        : before.expiringWindowDays;
    const seatHoldMinutes =
      body.seatHoldMinutes !== undefined
        ? Number(body.seatHoldMinutes)
        : before.seatHoldMinutes;

    if (
      !Number.isFinite(gracePeriodDays) ||
      gracePeriodDays < 0 ||
      !Number.isFinite(expiringWindowDays) ||
      expiringWindowDays < 0 ||
      !Number.isFinite(seatHoldMinutes) ||
      seatHoldMinutes < 1
    ) {
      return NextResponse.json(
        { error: "Grace days, expiring window, and seat hold minutes must be valid non-negative numbers." },
        { status: 400 }
      );
    }

    const updated: Branch = {
      ...before,
      name: body.name?.trim() || before.name,
      address: body.address !== undefined ? body.address.trim() : before.address,
      phone: body.phone !== undefined ? body.phone.trim() : before.phone,
      openingHours: body.openingHours ?? before.openingHours,
      receiptPrefix: body.receiptPrefix?.trim().toUpperCase() || before.receiptPrefix,
      receiptFooter: body.receiptFooter ?? before.receiptFooter,
      gstin: body.gstin ?? before.gstin,
      gracePeriodDays,
      expiringWindowDays,
      seatHoldMinutes,
      isDefault: body.isDefault === true ? true : before.isDefault,
      isActive: body.isActive ?? before.isActive,
    };

    if (body.isDefault === true) {
      for (let i = 0; i < branches.length; i++) {
        if (branches[i].tenantId === sec.tenantId && branches[i].id !== updated.id) {
          branches[i] = { ...branches[i], isDefault: false };
        }
      }
      updated.isActive = true;
    }

    branches[idx] = updated;
    db.branches = branches;

    const auditEntry: AuditLog = {
      id: `aud-branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: updated.id,
      details: `Updated branch ${updated.name} (${updated.code})`,
      beforeState: {
        name: before.name,
        gracePeriodDays: before.gracePeriodDays,
        receiptPrefix: before.receiptPrefix,
      },
      afterState: {
        name: updated.name,
        gracePeriodDays: updated.gracePeriodDays,
        receiptPrefix: updated.receiptPrefix,
      },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, branch: updated });
  });
}
