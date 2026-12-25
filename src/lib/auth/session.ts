import crypto from "node:crypto";
import type { BranchAccessMode, CanonicalUserRole } from "@/types";
import {
  type PermissionAction,
  hasPermission,
  resolveEffectivePermissions,
} from "./permissions";

export type { PermissionAction };
export { hasPermission, resolveEffectivePermissions };

export const SESSION_COOKIE_NAME = "studyspace_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OWNER_OVERRIDE_TTL_SECONDS = 60 * 5; // 5 minutes

export interface SessionPayload {
  userId: string;
  tenantId: string;
  role: CanonicalUserRole;
  userName: string;
  tokenVersion?: number;
  mustChangePassword?: boolean;
  defaultBranchId?: string | null;
  branchAccessMode?: BranchAccessMode;
  permissionOverrides?: Record<string, boolean>;
  exp: number;
}

export interface OwnerOverridePayload {
  tenantId: string;
  grantedByUserId: string;
  scope: string;
  exp: number;
}

function getSessionSecret(): string {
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

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(
  payload: Omit<SessionPayload, "exp">,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      !parsed.userId ||
      !parsed.tenantId ||
      !parsed.role ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < nowSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signOwnerOverrideToken(
  payload: Omit<OwnerOverridePayload, "exp">,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const fullPayload: OwnerOverridePayload = {
    ...payload,
    exp: nowSeconds + OWNER_OVERRIDE_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${getSessionSecret()}:owner-override`)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOwnerOverrideToken(
  token: string,
  expectedTenantId: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): OwnerOverridePayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", `${getSessionSecret()}:owner-override`)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as OwnerOverridePayload;
    if (
      !parsed.tenantId ||
      parsed.tenantId !== expectedTenantId ||
      !parsed.grantedByUserId ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < nowSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateTemporaryPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(10);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}
