import crypto from "node:crypto";
import type { CanonicalUserRole } from "@/types";

export const SESSION_COOKIE_NAME = "studyspace_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  tenantId: string;
  role: CanonicalUserRole;
  userName: string;
  tokenVersion?: number;
  exp: number;
}

export type PermissionAction =
  | "SEAT_ALLOCATE"
  | "ADMISSION_CREATE"
  | "ATTENDANCE_PUNCH"
  | "PAYMENT_COLLECT"
  | "DAILY_CLOSING_BLIND"
  | "DAILY_CASH_TOTAL_VIEW"
  | "DUES_WAIVE"
  | "REFUND_ISSUE"
  | "SETTINGS_MODIFY"
  | "AUDIT_VIEW"
  | "TENANT_MANAGE";

const ROLE_PERMISSIONS: Record<CanonicalUserRole, ReadonlySet<PermissionAction>> = {
  PLATFORM_ADMIN: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "ADMISSION_CREATE",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
    "DAILY_CASH_TOTAL_VIEW",
    "DUES_WAIVE",
    "REFUND_ISSUE",
    "SETTINGS_MODIFY",
    "AUDIT_VIEW",
    "TENANT_MANAGE",
  ]),
  LIBRARY_OWNER: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "ADMISSION_CREATE",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
    "DAILY_CASH_TOTAL_VIEW",
    "DUES_WAIVE",
    "REFUND_ISSUE",
    "SETTINGS_MODIFY",
    "AUDIT_VIEW",
  ]),
  LIBRARY_MANAGER: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "ADMISSION_CREATE",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
    "DAILY_CASH_TOTAL_VIEW",
    "REFUND_ISSUE",
    "AUDIT_VIEW",
  ]),
  FRONT_DESK_OPERATOR: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "ADMISSION_CREATE",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
  ]),
};

export function hasPermission(
  role: CanonicalUserRole,
  action: PermissionAction
): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.QR_TOKEN_SECRET;
  if (secret && secret.trim()) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET (or QR_TOKEN_SECRET) must be configured in production."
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
