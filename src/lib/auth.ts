import type { CanonicalUserRole, UserRole } from "@/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

export interface RequestSecurityContext {
  tenantId: string;
  userId: string;
  userName: string;
  role: UserRole;
  canonicalRole: CanonicalUserRole;
  isOwnerOrAdmin: boolean;
  isAuthorized: boolean;
  authError?: string;
  tokenVersion?: number;
  authenticatedByCookie?: boolean;
}

const ROLE_TO_CANONICAL: Record<UserRole, CanonicalUserRole> = {
  PLATFORM_ADMIN: "PLATFORM_ADMIN",
  LIBRARY_OWNER: "LIBRARY_OWNER",
  OWNER: "LIBRARY_OWNER",
  LIBRARY_MANAGER: "LIBRARY_MANAGER",
  FRONT_DESK_OPERATOR: "FRONT_DESK_OPERATOR",
  RECEPTIONIST: "FRONT_DESK_OPERATOR",
};

export function isValidUserRole(value: string): value is UserRole {
  return Object.prototype.hasOwnProperty.call(ROLE_TO_CANONICAL, value);
}

export function normalizeCanonicalRole(role: UserRole): CanonicalUserRole {
  return ROLE_TO_CANONICAL[role];
}

/**
 * Extracts and validates tenant and user context from the incoming request.
 * Supports `x-tenant-id`, `x-user-role`, `x-user-id`, and `x-user-name` headers.
 * Defaults to 'tenant-apex' and 'OWNER' when headers are absent for backwards compatibility.
 * Fails closed (`isAuthorized: false`) when an explicit non-empty `x-user-role` header is unrecognized.
 */
export function getSecurityContext(request?: Request): RequestSecurityContext {
  if (!request || !request.headers) {
    return {
      tenantId: "tenant-apex",
      userId: "usr-apex-owner",
      userName: "Anuraj (Owner)",
      role: "OWNER",
      canonicalRole: "LIBRARY_OWNER",
      isOwnerOrAdmin: true,
      isAuthorized: true,
    };
  }

  // 1. Prefer cryptographically signed HTTP-only session cookie when present
  const cookieHeader = request.headers.get("cookie") || "";
  const cookieMatch = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));

  if (cookieMatch) {
    const token = decodeURIComponent(
      cookieMatch.slice(SESSION_COOKIE_NAME.length + 1)
    );
    const session = verifySessionToken(token);
    if (!session) {
      return {
        tenantId: "tenant-apex",
        userId: "anonymous",
        userName: "Anonymous",
        role: "RECEPTIONIST",
        canonicalRole: "FRONT_DESK_OPERATOR",
        isOwnerOrAdmin: false,
        isAuthorized: false,
        authError: "Invalid or expired session cookie",
      };
    }

    return {
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.userName,
      role: session.role,
      canonicalRole: session.role,
      isOwnerOrAdmin:
        session.role === "LIBRARY_OWNER" || session.role === "PLATFORM_ADMIN",
      isAuthorized: true,
      tokenVersion: session.tokenVersion ?? 0,
      authenticatedByCookie: true,
    };
  }

  // 2. Header fallback is strictly restricted to automated Vitest runs
  const isTestEnv =
    process.env.NODE_ENV === "test" || process.env.VITEST === "true";
  if (!isTestEnv) {
    return {
      tenantId: "tenant-apex",
      userId: "anonymous",
      userName: "Anonymous",
      role: "RECEPTIONIST",
      canonicalRole: "FRONT_DESK_OPERATOR",
      isOwnerOrAdmin: false,
      isAuthorized: false,
      authError: "Authentication required. Please sign in.",
    };
  }

  const tenantId = request.headers.get("x-tenant-id")?.trim() || "tenant-apex";
  const rawRoleHeader = request.headers.get("x-user-role");

  let role: UserRole = "OWNER";
  let canonicalRole: CanonicalUserRole = "LIBRARY_OWNER";
  let isAuthorized = true;
  let authError: string | undefined;

  if (rawRoleHeader !== null && rawRoleHeader.trim() !== "") {
    const normalizedHeader = rawRoleHeader.trim().toUpperCase();
    if (!isValidUserRole(normalizedHeader)) {
      isAuthorized = false;
      authError = `Invalid user role header: '${rawRoleHeader.trim()}'`;
      role = "RECEPTIONIST";
      canonicalRole = "FRONT_DESK_OPERATOR";
    } else {
      role = normalizedHeader;
      canonicalRole = ROLE_TO_CANONICAL[role];
    }
  }

  const isFrontDesk = canonicalRole === "FRONT_DESK_OPERATOR";
  const userId =
    request.headers.get("x-user-id")?.trim() ||
    (isFrontDesk ? "usr-apex-recp" : "usr-apex-owner");
  const userName =
    request.headers.get("x-user-name")?.trim() ||
    (isFrontDesk ? "Rahul (Staff)" : "Anuraj (Owner)");

  return {
    tenantId,
    userId,
    userName,
    role,
    canonicalRole,
    isOwnerOrAdmin:
      isAuthorized &&
      (canonicalRole === "LIBRARY_OWNER" || canonicalRole === "PLATFORM_ADMIN"),
    isAuthorized,
    authError,
  };
}

/**
 * Enforces fail-closed role validation and cross-tenant isolation.
 * Rejects requests if `x-user-role` is explicitly invalid, or if a user from Tenant A
 * tries to access or alter data belonging to Tenant B.
 */
export function assertTenantIsolation(
  request: Request,
  entityTenantId?: string
): { authorized: boolean; error?: string; context: RequestSecurityContext } {
  const context = getSecurityContext(request);

  if (!context.isAuthorized) {
    return {
      authorized: false,
      error: context.authError || "Access Denied: Invalid user role.",
      context,
    };
  }

  if (entityTenantId && entityTenantId !== context.tenantId) {
    return {
      authorized: false,
      error: `Access Denied: Cross-tenant access is blocked. User belongs to '${context.tenantId}', but requested resource belongs to '${entityTenantId}'.`,
      context,
    };
  }

  return {
    authorized: true,
    context,
  };
}

export function requireRole(
  context: RequestSecurityContext,
  allowedRoles: readonly UserRole[]
): { authorized: boolean; status: number; error?: string } {
  if (!context.isAuthorized) {
    return {
      authorized: false,
      status: 403,
      error: context.authError || "Access Denied: Invalid user role.",
    };
  }

  const allowedCanonical = new Set(allowedRoles.map(normalizeCanonicalRole));
  if (!allowedCanonical.has(context.canonicalRole)) {
    return {
      authorized: false,
      status: 403,
      error: `Forbidden: Role '${context.role}' is not permitted to perform this action.`,
    };
  }

  return { authorized: true, status: 200 };
}

export function isBlindClosingRole(role: UserRole): boolean {
  return normalizeCanonicalRole(role) === "FRONT_DESK_OPERATOR";
}

export function canViewExpectedCash(role: UserRole): boolean {
  return !isBlindClosingRole(role);
}

export function canViewFinancialReports(role: UserRole): boolean {
  const canonical = normalizeCanonicalRole(role);
  return (
    canonical === "PLATFORM_ADMIN" ||
    canonical === "LIBRARY_OWNER" ||
    canonical === "LIBRARY_MANAGER"
  );
}

export function canIssueRefund(role: UserRole): boolean {
  const canonical = normalizeCanonicalRole(role);
  return (
    canonical === "PLATFORM_ADMIN" ||
    canonical === "LIBRARY_OWNER" ||
    canonical === "LIBRARY_MANAGER"
  );
}

/**
 * Verifies that a cookie-authenticated user is still active and their tokenVersion
 * has not been revoked by an owner/admin.
 */
export async function verifyActiveSession(
  context: RequestSecurityContext
): Promise<{ active: boolean; error?: string }> {
  if (!context.isAuthorized) {
    return { active: false, error: context.authError || "Unauthorized" };
  }
  if (!context.authenticatedByCookie) {
    return { active: true };
  }

  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    const { createTenantPrismaClient } = await import("@/lib/db/prisma-tenant");
    const prisma = createTenantPrismaClient(context.tenantId);
    const user = await prisma.user.findFirst({
      where: { id: context.userId },
      select: { id: true, isActive: true, tokenVersion: true },
    });
    if (!user || !user.isActive) {
      return { active: false, error: "Account access has been revoked." };
    }
    if ((user.tokenVersion ?? 0) !== (context.tokenVersion ?? 0)) {
      return { active: false, error: "Session has been revoked. Please sign in again." };
    }
    return { active: true };
  }

  const { getDatabase } = await import("@/lib/db");
  const db = await getDatabase();
  const user = (db.users ?? []).find(
    (u) => u.id === context.userId && u.tenantId === context.tenantId
  );
  if (!user || user.status === "INACTIVE") {
    return { active: false, error: "Account access has been revoked." };
  }
  if ((user.tokenVersion ?? 0) !== (context.tokenVersion ?? 0)) {
    return { active: false, error: "Session has been revoked. Please sign in again." };
  }
  return { active: true };
}
