import { NextResponse } from "next/server";
import {
  getSecurityContext,
  verifyActiveSession,
  contextHasPermission,
} from "@/lib/auth";
import {
  hashPassword,
  signOwnerOverrideToken,
  verifyPassword,
} from "@/lib/auth/session";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { AuditLog } from "@/types";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json({ error: sec.authError ?? "Unauthorized" }, { status: 401 });
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json({ error: active.error ?? "Session revoked" }, { status: 401 });
  }

  const db = await getDatabase();
  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  return NextResponse.json({
    tenantId: sec.tenantId,
    configured: Boolean(tenant?.ownerPinHash),
  });
}

export async function PUT(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json({ error: sec.authError ?? "Unauthorized" }, { status: 401 });
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json({ error: active.error ?? "Session revoked" }, { status: 401 });
  }
  if (!contextHasPermission(sec, "SETTINGS_MODIFY")) {
    return NextResponse.json(
      { error: "Forbidden: only owners can configure the Owner Security PIN." },
      { status: 403 }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => ({}))) as {
      currentPin?: string;
      newPin?: string;
    };

    const newPin = typeof body.newPin === "string" ? body.newPin.trim() : "";
    if (!/^\d{4,6}$/.test(newPin)) {
      return NextResponse.json(
        { error: "Owner Security PIN must be 4 to 6 digits." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const tenants = db.tenants ?? [];
    const idx = tenants.findIndex((t) => t.id === sec.tenantId);
    if (idx === -1) {
      return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
    }

    const tenant = tenants[idx];
    if (tenant.ownerPinHash) {
      const currentPin = typeof body.currentPin === "string" ? body.currentPin.trim() : "";
      if (!currentPin || !verifyPassword(currentPin, tenant.ownerPinHash)) {
        return NextResponse.json(
          { error: "Current Owner Security PIN is incorrect." },
          { status: 403 }
        );
      }
    }

    tenants[idx] = {
      ...tenant,
      ownerPinHash: hashPassword(newPin),
    };
    db.tenants = tenants;

    const auditEntry: AuditLog = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: tenant.ownerPinHash
        ? "Rotated Owner Security PIN"
        : "Configured initial Owner Security PIN",
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, configured: true });
  });
}

export async function POST(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json({ error: sec.authError ?? "Unauthorized" }, { status: 401 });
  }
  const active = await verifyActiveSession(sec);
  if (!active.active) {
    return NextResponse.json({ error: active.error ?? "Session revoked" }, { status: 401 });
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = await checkDistributedRateLimit(
    `owner-pin:${sec.tenantId}:${clientIp}`,
    5,
    15 * 60 * 1000
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many PIN attempts. Try again in ${rate.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    pin?: string;
    scope?: string;
  };
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  const scope = typeof body.scope === "string" ? body.scope.trim() : "GENERAL_OVERRIDE";

  if (!/^\d{4,6}$/.test(pin)) {
    return NextResponse.json({ error: "Enter a 4 to 6 digit Owner PIN." }, { status: 400 });
  }

  const db = await getDatabase();
  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
  if (!tenant?.ownerPinHash) {
    return NextResponse.json(
      { error: "Owner Security PIN has not been set up yet in Settings." },
      { status: 400 }
    );
  }

  if (!verifyPassword(pin, tenant.ownerPinHash)) {
    return NextResponse.json({ error: "Invalid Owner Security PIN." }, { status: 403 });
  }

  const overrideToken = signOwnerOverrideToken({
    tenantId: sec.tenantId,
    grantedByUserId: sec.userId,
    scope,
  });

  const auditEntry: AuditLog = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tenantId: sec.tenantId,
    actorId: sec.userId,
    actorName: sec.userName,
    actorRole: sec.role,
    action: "SETTINGS_UPDATE",
    entityType: "TENANT",
    entityId: sec.tenantId,
    details: `Granted 5-min Owner PIN override (${scope})`,
    timestamp: new Date().toISOString(),
  };
  db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
  await saveDatabase(db);

  return NextResponse.json({
    success: true,
    overrideToken,
    expiresInSeconds: 300,
  });
}
