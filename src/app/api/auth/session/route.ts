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
  let avatarUrl: string | null = null;
  let mustChangePassword = Boolean(sec.mustChangePassword);
  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    const { getPrismaClient, withPrismaRetry } = await import(
      "@/lib/db/prisma-tenant"
    );
    const prisma = getPrismaClient();
    const [tenant, pgUser] = await withPrismaRetry(() =>
      Promise.all([
        prisma.tenant.findUnique({
          where: { id: sec.tenantId },
          select: { ownerPinHash: true },
        }),
        prisma.user.findFirst({
          where: { id: sec.userId, tenantId: sec.tenantId },
          select: { dashboardPrefsJson: true },
        }),
      ])
    );
    ownerPinConfigured = Boolean(tenant?.ownerPinHash);
    if (pgUser?.dashboardPrefsJson) {
      try {
        const parsed = JSON.parse(pgUser.dashboardPrefsJson) as Record<string, unknown>;
        if (typeof parsed?._avatarUrl === "string" && parsed._avatarUrl.trim()) {
          avatarUrl = parsed._avatarUrl.trim();
        }
        mustChangePassword = parsed?._mustChangePassword === true;
      } catch {
        // Ignore malformed dashboardPrefsJson
      }
    }
  } else {
    const db = await getDatabase();
    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    ownerPinConfigured = Boolean(tenant?.ownerPinHash);
    const dbUser = (db.users ?? []).find(
      (u) => u.id === sec.userId && u.tenantId === sec.tenantId
    );
    avatarUrl = dbUser?.avatarUrl ?? null;
    if (dbUser) {
      mustChangePassword = Boolean(dbUser.mustChangePassword);
    }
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
      avatarUrl,
      permissionOverrides: sec.permissionOverrides ?? {},
      effectivePermissions: permissions,
      authenticatedByCookie: Boolean(sec.authenticatedByCookie),
      mustChangePassword,
    },
  });
}
