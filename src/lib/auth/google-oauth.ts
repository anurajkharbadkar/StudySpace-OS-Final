import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { isPostgresConfigured } from "@/lib/db/adapter";
import { normalizeCanonicalRole } from "@/lib/auth";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth/session";
import { resolveTenantBySlugOrCode } from "@/lib/domain/tenant-identifiers";
import { fetchWithTimeout } from "@/lib/http/fetch-with-timeout";
import type { BranchAccessMode, CanonicalUserRole, Tenant, UserRole } from "@/types";

export const GOOGLE_OAUTH_STATE_COOKIE = "studyspace_google_oauth";
export const GOOGLE_SIGNUP_CONTEXT_COOKIE = "studyspace_google_signup";
export const GOOGLE_TENANT_CHOICE_COOKIE = "studyspace_google_tenants";

const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes
const SIGNUP_CONTEXT_TTL_SECONDS = 60 * 20; // 20 minutes
const TENANT_CHOICE_TTL_SECONDS = 60 * 5; // 5 minutes
const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export interface GoogleOAuthConfig {
  configured: boolean;
  clientId: string;
  clientSecret: string;
}

export interface GoogleOAuthStatePayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  mode: "login" | "signup";
  tenantCode?: string;
  planInterest?: string;
  exp: number;
}

export interface GoogleSignupContextPayload {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  emailVerified: true;
  exp: number;
}

export interface GoogleTenantOption {
  tenantId: string;
  userId: string;
  libraryName: string;
  libraryCode: string;
  role: CanonicalUserRole;
}

export interface GoogleTenantChoicePayload {
  sub: string;
  email: string;
  name: string;
  tenants: GoogleTenantOption[];
  exp: number;
}

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

export interface MatchedStaffAccount {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: "ACTIVE" | "INACTIVE";
  tokenVersion: number;
  mustChangePassword: boolean;
  defaultBranchId: string | null;
  branchAccessMode?: BranchAccessMode;
  permissionOverrides?: Record<string, boolean>;
  tenantName: string;
  tenantCode: string;
}

function getOAuthSigningSecret(): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.ATTENDANCE_HMAC_SECRET;
  if (secret && secret.trim()) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET (or AUTH_SESSION_SECRET / QR_TOKEN_SECRET) must be configured in production."
    );
  }
  return "studyspace-dev-session-secret-change-in-production";
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
  };
}

/**
 * Resolves the canonical public origin behind reverse proxies (Vercel/Nginx) for OAuth callbacks.
 */
export function resolveOAuthAppOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const hostHeader = fwdHost || request.headers.get("host")?.trim() || "";
  if (
    configured &&
    (!configured.includes("localhost") || !hostHeader || hostHeader.includes("localhost"))
  ) {
    return configured;
  }
  if (hostHeader) {
    const isLocal =
      hostHeader.startsWith("localhost") || hostHeader.startsWith("127.0.0.1");
    const proto = fwdProto || (isLocal ? "http" : "https");
    return `${proto}://${hostHeader}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return configured || "http://localhost:3000";
  }
}

export function getGoogleRedirectUri(request: Request): string {
  const explicit = (process.env.GOOGLE_REDIRECT_URI || "").trim();
  if (explicit) return explicit;
  return `${resolveOAuthAppOrigin(request)}/api/auth/google/callback`;
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

function signScopedToken<T extends { exp: number }>(
  scope: string,
  payload: Omit<T, "exp">,
  ttlSeconds: number,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const fullPayload = {
    ...payload,
    exp: nowSeconds + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", `${getOAuthSigningSecret()}:${scope}`)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyScopedToken<T extends { exp: number }>(
  scope: string,
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", `${getOAuthSigningSecret()}:${scope}`)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as T;
    if (typeof parsed.exp !== "number" || parsed.exp < nowSeconds) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readCookieValue(request: Request, cookieName: string): string {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(cookieName.length + 1));
  } catch {
    return "";
  }
}

export function signGoogleOAuthState(
  payload: Omit<GoogleOAuthStatePayload, "exp">,
  nowSeconds?: number
): string {
  return signScopedToken<GoogleOAuthStatePayload>(
    "google-oauth-state",
    payload,
    OAUTH_STATE_TTL_SECONDS,
    nowSeconds
  );
}

export function verifyGoogleOAuthState(
  token: string,
  nowSeconds?: number
): GoogleOAuthStatePayload | null {
  const parsed = verifyScopedToken<GoogleOAuthStatePayload>(
    "google-oauth-state",
    token,
    nowSeconds
  );
  if (
    !parsed ||
    !parsed.state ||
    !parsed.nonce ||
    !parsed.codeVerifier ||
    (parsed.mode !== "login" && parsed.mode !== "signup")
  ) {
    return null;
  }
  return parsed;
}

export function signGoogleSignupContext(
  payload: Omit<GoogleSignupContextPayload, "exp">,
  nowSeconds?: number
): string {
  return signScopedToken<GoogleSignupContextPayload>(
    "google-signup-context",
    payload,
    SIGNUP_CONTEXT_TTL_SECONDS,
    nowSeconds
  );
}

export function verifyGoogleSignupContext(
  token: string,
  nowSeconds?: number
): GoogleSignupContextPayload | null {
  const parsed = verifyScopedToken<GoogleSignupContextPayload>(
    "google-signup-context",
    token,
    nowSeconds
  );
  if (!parsed || !parsed.sub || !parsed.email || parsed.emailVerified !== true) {
    return null;
  }
  return parsed;
}

export function readGoogleSignupContextFromRequest(
  request: Request
): GoogleSignupContextPayload | null {
  const raw = readCookieValue(request, GOOGLE_SIGNUP_CONTEXT_COOKIE);
  if (!raw) return null;
  return verifyGoogleSignupContext(raw);
}

export function signGoogleTenantChoice(
  payload: Omit<GoogleTenantChoicePayload, "exp">,
  nowSeconds?: number
): string {
  return signScopedToken<GoogleTenantChoicePayload>(
    "google-tenant-choice",
    payload,
    TENANT_CHOICE_TTL_SECONDS,
    nowSeconds
  );
}

export function verifyGoogleTenantChoice(
  token: string,
  nowSeconds?: number
): GoogleTenantChoicePayload | null {
  const parsed = verifyScopedToken<GoogleTenantChoicePayload>(
    "google-tenant-choice",
    token,
    nowSeconds
  );
  if (
    !parsed ||
    !parsed.sub ||
    !parsed.email ||
    !Array.isArray(parsed.tenants) ||
    parsed.tenants.length === 0
  ) {
    return null;
  }
  return parsed;
}

export function readGoogleTenantChoiceFromRequest(
  request: Request
): GoogleTenantChoicePayload | null {
  const raw = readCookieValue(request, GOOGLE_TENANT_CHOICE_COOKIE);
  if (!raw) return null;
  return verifyGoogleTenantChoice(raw);
}

export function buildGoogleAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function exchangeAndVerifyGoogleCode(params: {
  code: string;
  codeVerifier: string;
  expectedNonce: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<VerifiedGoogleIdentity> {
  const tokenRes = await fetchWithTimeout(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: params.clientId,
        client_secret: params.clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: "authorization_code",
        code_verifier: params.codeVerifier,
      }).toString(),
      cache: "no-store",
    },
    { timeoutMs: 7000 }
  );

  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    id_token?: string;
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenData.id_token) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        "Google token exchange failed."
    );
  }

  // Verify the ID token cryptographically via Google's tokeninfo endpoint
  const verifyUrl = new URL("https://oauth2.googleapis.com/tokeninfo");
  verifyUrl.searchParams.set("id_token", tokenData.id_token);
  const infoRes = await fetchWithTimeout(
    verifyUrl.toString(),
    { cache: "no-store" },
    { timeoutMs: 7000, maxRetries: 1 }
  );
  const info = (await infoRes.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;

  if (!infoRes.ok || info.error_description || info.error) {
    throw new Error("Unable to verify Google identity token.");
  }

  if (String(info.aud || "") !== params.clientId) {
    throw new Error("Google identity token audience mismatch.");
  }

  const iss = String(info.iss || "");
  if (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") {
    throw new Error("Google identity token issuer mismatch.");
  }

  const exp = Number(info.exp || 0);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Google identity token expired.");
  }

  // Check OIDC nonce from tokeninfo or verified id_token claims to bind login to PKCE state
  const jwtClaims = decodeJwtPayload(tokenData.id_token);
  const tokenNonce =
    typeof info.nonce === "string"
      ? info.nonce
      : typeof jwtClaims?.nonce === "string"
      ? jwtClaims.nonce
      : "";
  if (!tokenNonce || tokenNonce !== params.expectedNonce) {
    throw new Error("Google identity nonce validation failed.");
  }

  const emailVerified =
    info.email_verified === true || info.email_verified === "true";
  const email =
    typeof info.email === "string" ? info.email.trim().toLowerCase() : "";
  const sub = typeof info.sub === "string" ? info.sub.trim() : "";

  if (!emailVerified || !email || !sub) {
    throw new Error("Google account email must be verified to sign in.");
  }

  const rawName =
    typeof info.name === "string"
      ? info.name.trim()
      : typeof jwtClaims?.name === "string"
      ? jwtClaims.name.trim()
      : "";
  const rawPicture =
    typeof info.picture === "string"
      ? info.picture.trim()
      : typeof jwtClaims?.picture === "string"
      ? jwtClaims.picture.trim()
      : undefined;

  const fallbackName = email.split("@")[0] || "Library Owner";
  return {
    sub,
    email,
    emailVerified: true,
    name: rawName || fallbackName,
    picture: rawPicture,
  };
}

/**
 * Finds staff/owner accounts matching a Google-verified email across Postgres or JSON runtime.
 */
export async function findStaffAccountsByEmail(params: {
  email: string;
  tenantCode?: string;
  tenantId?: string;
}): Promise<{
  accounts: MatchedStaffAccount[];
  invalidTenantCode: boolean;
}> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedCode = params.tenantCode?.trim().toUpperCase() || "";
  const explicitTenantId = params.tenantId?.trim() || "";

  if (isPostgresConfigured()) {
    const { getPrismaClient, withPrismaRetry } = await import(
      "@/lib/db/prisma-tenant"
    );
    const prisma = getPrismaClient();

    let resolvedTenantId = explicitTenantId;
    if (!resolvedTenantId && normalizedCode) {
      const candidateTenants = await withPrismaRetry(() =>
        prisma.tenant.findMany({
          where: {
            OR: [
              { id: { equals: normalizedCode, mode: "insensitive" } },
              { slug: { equals: normalizedCode, mode: "insensitive" } },
              { code: { equals: normalizedCode, mode: "insensitive" } },
              { receiptPrefix: { equals: normalizedCode, mode: "insensitive" } },
            ],
          },
          select: {
            id: true,
            name: true,
            slug: true,
            code: true,
            receiptPrefix: true,
            status: true,
          },
        })
      );
      const resolved = resolveTenantBySlugOrCode(
        candidateTenants.map((t) => ({
          id: t.id,
          name: t.name,
          ...(t.slug ? { slug: t.slug } : {}),
          code: t.code,
          receiptPrefix: t.receiptPrefix,
          status: t.status as Tenant["status"],
          subscriptionPlan: "PRO",
          timezone: "Asia/Kolkata",
          createdAt: "",
        })),
        normalizedCode,
        { includeSuspended: true }
      );
      if (!resolved.tenant) {
        return { accounts: [], invalidTenantCode: true };
      }
      resolvedTenantId = resolved.tenant.id;
    }

    const pgUsers = await withPrismaRetry(() =>
      prisma.user.findMany({
        where: {
          email: { equals: normalizedEmail, mode: "insensitive" },
          ...(resolvedTenantId ? { tenantId: resolvedTenantId } : {}),
        },
        select: {
          id: true,
          tenantId: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          tokenVersion: true,
          defaultBranchId: true,
          branchAccessMode: true,
          permissionOverridesJson: true,
          dashboardPrefsJson: true,
        },
      })
    );

    if (pgUsers.length === 0) {
      return { accounts: [], invalidTenantCode: false };
    }

    const tenantIds = Array.from(new Set(pgUsers.map((u) => u.tenantId)));
    const tenants = await withPrismaRetry(() =>
      prisma.tenant.findMany({
        where: { id: { in: tenantIds } },
        select: { id: true, name: true, receiptPrefix: true, code: true },
      })
    );
    const tenantMap = new Map(tenants.map((t) => [t.id, t]));

    const accounts: MatchedStaffAccount[] = pgUsers
      .filter((u) => String(u.role) !== "PLATFORM_ADMIN")
      .map((u) => {
      const tenant = tenantMap.get(u.tenantId);
      let permissionOverrides: Record<string, boolean> | undefined;
      try {
        permissionOverrides = JSON.parse(u.permissionOverridesJson || "{}");
      } catch {
        permissionOverrides = undefined;
      }
      let mustChangePassword = false;
      try {
        const prefs = JSON.parse(u.dashboardPrefsJson || "{}") as Record<
          string,
          unknown
        >;
        mustChangePassword = prefs?._mustChangePassword === true;
      } catch {
        mustChangePassword = false;
      }
      return {
        id: u.id,
        tenantId: u.tenantId,
        fullName: u.name,
        email: u.email,
        role: u.role as UserRole,
        status: u.isActive ? "ACTIVE" : "INACTIVE",
        tokenVersion: u.tokenVersion ?? 0,
        mustChangePassword,
        defaultBranchId: u.defaultBranchId ?? null,
        branchAccessMode:
          u.branchAccessMode === "MULTI_BRANCH" ? "MULTI_BRANCH" : "LOCKED",
        permissionOverrides,
        tenantName: tenant?.name || "Study Library",
        tenantCode: tenant?.code || tenant?.receiptPrefix || u.tenantId,
      };
    });

    return { accounts, invalidTenantCode: false };
  }

  const db = await getDatabase({ readonly: true });
  let resolvedTenantId = explicitTenantId;
  if (!resolvedTenantId && normalizedCode) {
    const resolved = resolveTenantBySlugOrCode(
      db.tenants ?? [],
      normalizedCode,
      { includeSuspended: true }
    );
    if (!resolved.tenant) {
      return { accounts: [], invalidTenantCode: true };
    }
    resolvedTenantId = resolved.tenant.id;
  }

  const tenantMap = new Map((db.tenants ?? []).map((t) => [t.id, t]));
  const accounts: MatchedStaffAccount[] = (db.users ?? [])
    .filter(
      (u) =>
        u.email.toLowerCase() === normalizedEmail &&
        String(u.role) !== "PLATFORM_ADMIN" &&
        (!resolvedTenantId || u.tenantId === resolvedTenantId)
    )
    .map((u) => {
      const tenant = tenantMap.get(u.tenantId);
      return {
        id: u.id,
        tenantId: u.tenantId,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        status: u.status,
        tokenVersion: u.tokenVersion ?? 0,
        mustChangePassword: Boolean(u.mustChangePassword),
        defaultBranchId: u.defaultBranchId ?? null,
        branchAccessMode: u.branchAccessMode,
        permissionOverrides: u.permissionOverrides,
        tenantName: tenant?.name || "Study Library",
        tenantCode: tenant?.code || tenant?.receiptPrefix || u.tenantId,
      };
    });

  return { accounts, invalidTenantCode: false };
}

export function applyStaffSessionCookie(
  response: NextResponse,
  account: MatchedStaffAccount
): { canonicalRole: CanonicalUserRole; redirectTo: string } {
  const canonicalRole = normalizeCanonicalRole(account.role);
  const defaultBranchAccess: BranchAccessMode =
    canonicalRole === "LIBRARY_OWNER" || canonicalRole === "PLATFORM_ADMIN"
      ? "MULTI_BRANCH"
      : "LOCKED";
  const branchAccessMode = account.branchAccessMode ?? defaultBranchAccess;

  const token = signSessionToken({
    userId: account.id,
    tenantId: account.tenantId,
    role: canonicalRole,
    userName: account.fullName,
    tokenVersion: account.tokenVersion ?? 0,
    mustChangePassword: Boolean(account.mustChangePassword),
    defaultBranchId: account.defaultBranchId ?? null,
    branchAccessMode,
    permissionOverrides: account.permissionOverrides,
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });

  return {
    canonicalRole,
    redirectTo: "/dashboard",
  };
}
