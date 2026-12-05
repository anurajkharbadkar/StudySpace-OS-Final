import { NextResponse } from "next/server";
import { getSecurityContext, verifyActiveSession } from "@/lib/auth";
import { resolveEffectivePermissions } from "@/lib/auth/permissions";
import { getDatabase } from "@/lib/db";

export async function GET(request: Request) {
  const sec = getSecurityContext(request);
  if (!sec.isAuthorized) {
    return NextResponse.json(
      { authenticated: false, error: sec.authError ?? "Unauthorized" },
      { status: 401 }
    );
  }

  const activeCheck = await verifyActiveSession(sec);
  if (!activeCheck.active) {
    return NextResponse.json(
      { authenticated: false, error: activeCheck.error ?? "Session revoked" },
      { status: 401 }
    );
  }

  let ownerPinConfigured = false;
  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    const { getPrismaClient } = await import("@/lib/db/prisma-tenant");
    const tenant = await getPrismaClient().tenant.findUnique({
      where: { id: sec.tenantId },
      select: { ownerPinHash: true },
    });
    ownerPinConfigured = Boolean(tenant?.ownerPinHash);
  } else {
    const db = await getDatabase();
    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    ownerPinConfigured = Boolean(tenant?.ownerPinHash);
  }

  const permissions = resolveEffectivePermissions(
    sec.canonicalRole,
    sec.permissionOverrides
  );

  return NextResponse.json({
    authenticated: true,
    ownerPinConfigured,
    user: {
      id: sec.userId,
      fullName: sec.userName,
      tenantId: sec.tenantId,
      role: sec.role,
      canonicalRole: sec.canonicalRole,
      defaultBranchId: sec.defaultBranchId ?? null,
      branchAccessMode: sec.branchAccessMode ?? (sec.isOwnerOrAdmin ? "MULTI_BRANCH" : "LOCKED"),
      permissionOverrides: sec.permissionOverrides ?? {},
      effectivePermissions: permissions,
      authenticatedByCookie: Boolean(sec.authenticatedByCookie),
    },
  });
}
