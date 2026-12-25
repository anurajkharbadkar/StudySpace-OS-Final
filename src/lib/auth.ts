import type { BranchAccessMode, CanonicalUserRole, UserRole } from "@/types";
import {
  SESSION_COOKIE_NAME,
  hasPermission,
  verifyOwnerOverrideToken,
  verifyPassword,
  verifySessionToken,
  type PermissionAction,
} from "@/lib/auth/session";
import { sanitizePermissionOverrides } from "@/lib/auth/permissions";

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
  mustChangePassword?: boolean;
  authenticatedByCookie?: boolean;
  defaultBranchId?: string | null;
  branchAccessMode?: BranchAccessMode;
  permissionOverrides?: Record<string, boolean>;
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
  const isTestEnv =
    process.env.NODE_ENV === "test" || process.env.VITEST === "true";

  if (!request || !request.headers) {
    if (!isTestEnv) {
      return {
        tenantId: "",
        userId: "anonymous",
        userName: "Anonymous",
        role: "RECEPTIONIST",
        canonicalRole: "FRONT_DESK_OPERATOR",
        isOwnerOrAdmin: false,
        isAuthorized: false,
        authError: "Authentication required. Please sign in.",
      };
    }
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
        tenantId: "",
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
      mustChangePassword: Boolean(session.mustChangePassword),
      authenticatedByCookie: true,
      defaultBranchId: session.defaultBranchId ?? null,
      branchAccessMode:
        session.branchAccessMode ??
        (session.role === "LIBRARY_OWNER" || session.role === "PLATFORM_ADMIN"
          ? "MULTI_BRANCH"
          : "LOCKED"),
      permissionOverrides: sanitizePermissionOverrides(session.permissionOverrides),
    };
  }

  // 2. Header fallback is strictly restricted to automated Vitest runs
  if (!isTestEnv) {
    return {
      tenantId: "",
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

export function contextHasPermission(
  context: RequestSecurityContext,
  action: PermissionAction
): boolean {
  if (!context.isAuthorized) return false;
  return hasPermission(context.canonicalRole, action, context.permissionOverrides);
}

export async function authorizeRequest(
  request?: Request,
  requiredPermission?: PermissionAction | PermissionAction[]
): Promise<
  | { authorized: true; context: RequestSecurityContext }
  | { authorized: false; status: number; error: string }
> {
  const context = getSecurityContext(request);
  if (!context.isAuthorized) {
    const isMissingAuth =
      context.authError?.includes("Authentication required") ||
      context.authError?.includes("Invalid or expired session");
    return {
      authorized: false,
      status: isMissingAuth ? 401 : 403,
      error: context.authError || "Access Denied: Invalid user role.",
    };
  }

  const active = await verifyActiveSession(context);
  if (!active.active) {
    return {
      authorized: false,
      status: 401,
      error: active.error || "Session revoked. Please sign in again.",
    };
  }

  if (requiredPermission) {
    const requiredList = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const hasAny = requiredList.some((perm) =>
      contextHasPermission(context, perm)
    );
    if (!hasAny) {
      return {
        authorized: false,
        status: 403,
        error: `Forbidden: Role '${context.role}' lacks '${requiredList.join("' or '")}' permission.`,
      };
    }
  }

  return { authorized: true, context };
}

/**
 * Short-lived active-session cache (invalidated on staff/role/logout/reset mutations)
 * eliminating redundant remote PostgreSQL RTTs on every API call.
 */
const ACTIVE_SESSION_CACHE_TTL_MS = 20_000;
const ACTIVE_SESSION_CACHE_MAX = 2_000;

interface CachedActiveSession {
  active: boolean;
  error?: string;
  role?: UserRole;
  canonicalRole?: CanonicalUserRole;
  isOwnerOrAdmin?: boolean;
  defaultBranchId?: string | null;
  branchAccessMode?: BranchAccessMode;
  permissionOverrides?: Record<string, boolean>;
  expiresAtPerfMs: number;
}

const globalForAuthCache = globalThis as unknown as {
  __studyspaceActiveSessionCache?: Map<string, CachedActiveSession>;
};

function getActiveSessionCache(): Map<string, CachedActiveSession> {
  if (!globalForAuthCache.__studyspaceActiveSessionCache) {
    globalForAuthCache.__studyspaceActiveSessionCache = new Map();
  }
  return globalForAuthCache.__studyspaceActiveSessionCache;
}

export function invalidateActiveSessionCache(
  tenantId?: string,
  userId?: string
): void {
  const cache = getActiveSessionCache();
  if (!tenantId) {
    cache.clear();
    return;
  }
  const prefix = userId ? `${tenantId}:${userId}:` : `${tenantId}:`;
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

/**
 * Verifies that a cookie-authenticated user is still active, syncs live role/overrides,
 * and confirms their tokenVersion has not been revoked by an owner/admin.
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

  const cacheKey = `${context.tenantId}:${context.userId}:${context.tokenVersion ?? 0}`;
  const cache = getActiveSessionCache();
  const cached = cache.get(cacheKey);
  const nowPerf = performance.now();
  if (cached && cached.expiresAtPerfMs > nowPerf) {
    if (!cached.active) {
      return { active: false, error: cached.error || "Account access has been revoked." };
    }
    if (cached.role) context.role = cached.role;
    if (cached.canonicalRole) context.canonicalRole = cached.canonicalRole;
    if (typeof cached.isOwnerOrAdmin === "boolean") {
      context.isOwnerOrAdmin = cached.isOwnerOrAdmin;
    }
    if (cached.defaultBranchId !== undefined) {
      context.defaultBranchId = cached.defaultBranchId;
    }
    if (cached.branchAccessMode) context.branchAccessMode = cached.branchAccessMode;
    if (cached.permissionOverrides) {
      context.permissionOverrides = cached.permissionOverrides;
    }
    return { active: true };
  }

  const setCache = (entry: Omit<CachedActiveSession, "expiresAtPerfMs">) => {
    if (cache.size >= ACTIVE_SESSION_CACHE_MAX) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(cacheKey, {
      ...entry,
      expiresAtPerfMs: performance.now() + ACTIVE_SESSION_CACHE_TTL_MS,
    });
  };

  const { isPostgresConfigured } = await import("@/lib/db/adapter");
  if (isPostgresConfigured()) {
    try {
      const { getPrismaClient, withPrismaRetry } = await import(
        "@/lib/db/prisma-tenant"
      );
      const prisma = getPrismaClient();
      const user = await withPrismaRetry(() =>
        prisma.user.findFirst({
          where: { id: context.userId, tenantId: context.tenantId },
          select: {
            id: true,
            isActive: true,
            tokenVersion: true,
            role: true,
            defaultBranchId: true,
            branchAccessMode: true,
            permissionOverridesJson: true,
          },
        })
      );
      if (!user || !user.isActive) {
        const error = "Account access has been revoked.";
        setCache({ active: false, error });
        return { active: false, error };
      }
      if ((user.tokenVersion ?? 0) !== (context.tokenVersion ?? 0)) {
        const error = "Session has been revoked. Please sign in again.";
        setCache({ active: false, error });
        return { active: false, error };
      }
      context.role = user.role as UserRole;
      context.canonicalRole = normalizeCanonicalRole(context.role);
      context.isOwnerOrAdmin =
        context.canonicalRole === "LIBRARY_OWNER" ||
        context.canonicalRole === "PLATFORM_ADMIN";
      context.defaultBranchId = user.defaultBranchId ?? context.defaultBranchId ?? null;
      context.branchAccessMode =
        user.branchAccessMode === "MULTI_BRANCH" ? "MULTI_BRANCH" : "LOCKED";
      try {
        const parsed = JSON.parse(user.permissionOverridesJson || "{}") as Record<
          string,
          boolean
        >;
        context.permissionOverrides =
          sanitizePermissionOverrides(parsed) ?? context.permissionOverrides;
      } catch {
        // Ignore malformed overrides JSON
      }
      setCache({
        active: true,
        role: context.role,
        canonicalRole: context.canonicalRole,
        isOwnerOrAdmin: context.isOwnerOrAdmin,
        defaultBranchId: context.defaultBranchId,
        branchAccessMode: context.branchAccessMode,
        permissionOverrides: context.permissionOverrides,
      });
      return { active: true };
    } catch (err) {
      if (process.env.NODE_ENV === "production") {
        throw err;
      }
      console.warn("[VERIFY_ACTIVE_SESSION_PG_FALLBACK]", err);
      return { active: false, error: "Account not found in active workspace." };
    }
  }

  const { getDatabase } = await import("@/lib/db");
  const db = await getDatabase();
  const dbUser = (db.users ?? []).find(
    (u) => u.id === context.userId && u.tenantId === context.tenantId
  );

  if (dbUser) {
    if (dbUser.status === "INACTIVE") {
      return { active: false, error: "Account access has been revoked." };
    }
    if ((dbUser.tokenVersion ?? 0) !== (context.tokenVersion ?? 0)) {
      return { active: false, error: "Session has been revoked. Please sign in again." };
    }
    context.role = dbUser.role;
    context.canonicalRole = normalizeCanonicalRole(dbUser.role);
    context.isOwnerOrAdmin =
      context.canonicalRole === "LIBRARY_OWNER" ||
      context.canonicalRole === "PLATFORM_ADMIN";
    context.defaultBranchId = dbUser.defaultBranchId ?? context.defaultBranchId ?? null;
    context.branchAccessMode = dbUser.branchAccessMode ?? context.branchAccessMode;
    context.permissionOverrides =
      sanitizePermissionOverrides(dbUser.permissionOverrides) ??
      context.permissionOverrides;
    return { active: true };
  }

  return { active: false, error: "Account access has been revoked." };
}

export async function verifyOwnerOverrideGrant(
  context: RequestSecurityContext,
  options: { overrideToken?: string; ownerPin?: string }
): Promise<{ granted: boolean; configured: boolean; error?: string }> {
  let ownerPinHash: string | null | undefined;
  const isPgDirect =
    !process.env.VITEST &&
    process.env.NODE_ENV !== "test" &&
    Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());

  if (isPgDirect) {
    try {
      const { getPrismaClient, withPrismaRetry } = await import(
        "@/lib/db/prisma-tenant"
      );
      const tenantRow = await withPrismaRetry(() =>
        getPrismaClient().tenant.findUnique({
          where: { id: context.tenantId },
          select: { ownerPinHash: true },
        })
      );
      ownerPinHash = tenantRow?.ownerPinHash;
    } catch {
      const { getDatabase } = await import("@/lib/db");
      const db = await getDatabase();
      const tenant = (db.tenants ?? []).find((t) => t.id === context.tenantId);
      ownerPinHash = tenant?.ownerPinHash;
    }
  } else {
    const { getDatabase } = await import("@/lib/db");
    const db = await getDatabase();
    const tenant = (db.tenants ?? []).find((t) => t.id === context.tenantId);
    ownerPinHash = tenant?.ownerPinHash;
  }

  if (!ownerPinHash) {
    return {
      granted: context.isOwnerOrAdmin,
      configured: false,
      error: context.isOwnerOrAdmin
        ? undefined
        : "Owner Security PIN must be configured in Settings before staff overrides can be approved.",
    };
  }

  if (options.overrideToken) {
    const verified = verifyOwnerOverrideToken(options.overrideToken, context.tenantId);
    if (verified) {
      return { granted: true, configured: true };
    }
    return {
      granted: false,
      configured: true,
      error: "Owner PIN override token expired or invalid. Re-enter Owner PIN.",
    };
  }

  if (options.ownerPin && /^\d{4,6}$/.test(options.ownerPin.trim())) {
    const matches = verifyPassword(options.ownerPin.trim(), ownerPinHash);
    if (matches) {
      return { granted: true, configured: true };
    }
    return {
      granted: false,
      configured: true,
      error: "Incorrect Owner Security PIN.",
    };
  }

  return {
    granted: false,
    configured: true,
    error: "Owner PIN authorization required for this sensitive action.",
  };
}
