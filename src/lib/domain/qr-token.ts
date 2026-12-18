import crypto from "node:crypto";

export const QR_WINDOW_SECONDS = 15;
export const CHECKIN_CODE_WINDOW_SECONDS = 90;

const DEFAULT_DEV_QR_SECRET = "studyspace-os-server-qr-hmac-secret-v1";
const CHECKIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous chars (no 0/O/1/I)

export type QrRejectionReason =
  | "MALFORMED"
  | "TENANT_MISMATCH"
  | "BRANCH_MISMATCH"
  | "EXPIRED"
  | "WRONG_DAY"
  | "FUTURE_WINDOW"
  | "INVALID_SIGNATURE";

export interface GeneratedQrToken {
  token: string;
  tenantId: string;
  windowIndex: number;
  expiresInSeconds: number;
  windowSeconds: number;
}

export interface VerifyQrTokenResult {
  valid: boolean;
  reason?: QrRejectionReason;
  windowUsed?: number;
  tenantId?: string;
}

/**
 * Returns the server-side HMAC signing secret.
 * Never reads any NEXT_PUBLIC_* environment variable.
 */
export function getQrSigningSecret(explicitSecret?: string): string {
  if (typeof explicitSecret === "string" && explicitSecret.length > 0) {
    return explicitSecret;
  }
  const envSecret =
    process.env.QR_TOKEN_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET;
  if (typeof envSecret === "string" && envSecret.trim().length > 0) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production" && !process.env.VITEST) {
    throw new Error("QR_TOKEN_SECRET or SESSION_SECRET must be configured in production.");
  }
  return DEFAULT_DEV_QR_SECRET;
}

export function computeQrWindowIndex(nowMs: number = Date.now()): number {
  const unixSec = Math.floor(nowMs / 1000);
  return Math.floor(unixSec / QR_WINDOW_SECONDS);
}

/**
 * Generates a tenant-scoped HMAC-SHA256 rotating QR token (`${tenantId}:${windowIndex}:${hmacHex}`)
 * valid for the current 15-second window (plus 1 prior window tolerance on verification).
 */
export function generateQrToken(
  tenantId: string,
  nowMs: number = Date.now(),
  secret?: string
): GeneratedQrToken {
  if (
    typeof tenantId !== "string" ||
    tenantId.trim().length === 0 ||
    tenantId.includes(":")
  ) {
    throw new Error("Valid tenantId without ':' is required to generate a QR token.");
  }
  if (!Number.isFinite(nowMs)) {
    throw new Error("nowMs must be a finite timestamp.");
  }

  const cleanTenantId = tenantId.trim();
  const unixSec = Math.floor(nowMs / 1000);
  const windowIndex = Math.floor(unixSec / QR_WINDOW_SECONDS);
  const elapsedInWindow =
    ((unixSec % QR_WINDOW_SECONDS) + QR_WINDOW_SECONDS) % QR_WINDOW_SECONDS;
  const expiresInSeconds = QR_WINDOW_SECONDS - elapsedInWindow;

  const payload = `${cleanTenantId}:${windowIndex}`;
  const signature = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(payload)
    .digest("hex");

  return {
    token: `${payload}:${signature}`,
    tenantId: cleanTenantId,
    windowIndex,
    expiresInSeconds,
    windowSeconds: QR_WINDOW_SECONDS,
  };
}

/**
 * Verifies a rotating QR token against an expected tenant ID using constant-time HMAC comparison.
 * Accepts window `W` (current) and `W - 1` (15s grace window tolerance).
 */
export function verifyQrToken(
  token: string,
  expectedTenantId: string,
  nowMs: number = Date.now(),
  secret?: string
): VerifyQrTokenResult {
  if (
    typeof token !== "string" ||
    typeof expectedTenantId !== "string" ||
    expectedTenantId.trim().length === 0
  ) {
    return { valid: false, reason: "MALFORMED" };
  }

  const parts = token.trim().split(":");
  if (parts.length !== 3) {
    return { valid: false, reason: "MALFORMED" };
  }

  const [tokenTenantId, windowStr, sigHex] = parts;
  if (
    tokenTenantId.length === 0 ||
    !/^\d+$/.test(windowStr) ||
    !/^[0-9a-f]{64}$/i.test(sigHex)
  ) {
    return { valid: false, reason: "MALFORMED" };
  }

  if (tokenTenantId !== expectedTenantId.trim()) {
    return { valid: false, reason: "TENANT_MISMATCH" };
  }

  const expectedSig = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(`${tokenTenantId}:${windowStr}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSig, "hex");
  const actualBuf = Buffer.from(sigHex.toLowerCase(), "hex");

  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return { valid: false, reason: "INVALID_SIGNATURE" };
  }

  const windowIndex = Number(windowStr);
  const currentWindow = computeQrWindowIndex(nowMs);

  if (windowIndex > currentWindow) {
    return { valid: false, reason: "FUTURE_WINDOW" };
  }

  if (windowIndex < currentWindow - 1) {
    return { valid: false, reason: "EXPIRED" };
  }

  return {
    valid: true,
    windowUsed: windowIndex,
    tenantId: tokenTenantId,
  };
}

/**
 * Generates a rotating 6-character alphanumeric reception check-in fallback code (90s window).
 */
export function generateReceptionCheckInCode(
  tenantId: string,
  branchId: string = "DEFAULT",
  nowMs: number = Date.now(),
  secret?: string
): { code: string; windowIndex: number; expiresInSeconds: number } {
  const unixSec = Math.floor(nowMs / 1000);
  const windowIndex = Math.floor(unixSec / CHECKIN_CODE_WINDOW_SECONDS);
  const elapsed =
    ((unixSec % CHECKIN_CODE_WINDOW_SECONDS) + CHECKIN_CODE_WINDOW_SECONDS) %
    CHECKIN_CODE_WINDOW_SECONDS;
  const expiresInSeconds = CHECKIN_CODE_WINDOW_SECONDS - elapsed;

  const digest = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(`CODE:${tenantId.trim()}:${branchId.trim()}:${windowIndex}`)
    .digest();

  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CHECKIN_ALPHABET[digest[i] % CHECKIN_ALPHABET.length];
  }
  return { code, windowIndex, expiresInSeconds };
}

export function verifyReceptionCheckInCode(
  rawCode: string,
  expectedTenantId: string,
  expectedBranchId?: string,
  nowMs: number = Date.now(),
  secret?: string
): { valid: boolean; reason?: QrRejectionReason } {
  const normalized = typeof rawCode === "string" ? rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  if (normalized.length !== 6) {
    return { valid: false, reason: "MALFORMED" };
  }
  const branchCandidates = Array.from(
    new Set([expectedBranchId?.trim(), "DEFAULT"].filter((b): b is string => Boolean(b)))
  );
  const unixSec = Math.floor(nowMs / 1000);
  const currentWindow = Math.floor(unixSec / CHECKIN_CODE_WINDOW_SECONDS);
  const candidateWindows = [currentWindow, currentWindow - 1];

  for (const branchKey of branchCandidates) {
    for (const w of candidateWindows) {
      const digest = crypto
        .createHmac("sha256", getQrSigningSecret(secret))
        .update(`CODE:${expectedTenantId.trim()}:${branchKey}:${w}`)
        .digest();
      let candidate = "";
      for (let i = 0; i < 6; i++) {
        candidate += CHECKIN_ALPHABET[digest[i] % CHECKIN_ALPHABET.length];
      }
      if (crypto.timingSafeEqual(Buffer.from(normalized, "utf8"), Buffer.from(candidate, "utf8"))) {
        return { valid: true };
      }
    }
  }
  return { valid: false, reason: "INVALID_SIGNATURE" };
}

/**
 * Generates a daily signed reception/branch QR payload (`SSDAY:tenantId:branchId:YYYY-MM-DD:sig`).
 */
export function generateDailyBranchQrToken(
  tenantId: string,
  branchId: string,
  istDate: string,
  secret?: string
): string {
  const base = `SSDAY:${tenantId.trim()}:${branchId.trim()}:${istDate.trim()}`;
  const sig = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(base)
    .digest("hex")
    .slice(0, 32);
  return `${base}:${sig}`;
}

export function verifyDailyBranchQrToken(
  token: string,
  expectedTenantId: string,
  expectedIstDate: string,
  expectedBranchId?: string,
  secret?: string
): { valid: boolean; reason?: QrRejectionReason; branchId?: string } {
  const parts = token.trim().split(":");
  if (parts.length !== 5 || parts[0] !== "SSDAY") {
    return { valid: false, reason: "MALFORMED" };
  }
  const [, tokTenantId, tokBranchId, tokDate, tokSig] = parts;
  if (!tokTenantId || !tokBranchId || !/^\d{4}-\d{2}-\d{2}$/.test(tokDate) || !/^[0-9a-f]{32}$/i.test(tokSig)) {
    return { valid: false, reason: "MALFORMED" };
  }
  if (tokTenantId !== expectedTenantId.trim()) {
    return { valid: false, reason: "TENANT_MISMATCH" };
  }
  if (expectedBranchId && tokBranchId !== expectedBranchId.trim()) {
    return { valid: false, reason: "BRANCH_MISMATCH" };
  }
  const expectedSig = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(`SSDAY:${tokTenantId}:${tokBranchId}:${tokDate}`)
    .digest("hex")
    .slice(0, 32);
  if (!crypto.timingSafeEqual(Buffer.from(tokSig.toLowerCase()), Buffer.from(expectedSig))) {
    return { valid: false, reason: "INVALID_SIGNATURE" };
  }
  if (tokDate !== expectedIstDate.trim()) {
    return { valid: false, reason: "WRONG_DAY" };
  }
  return { valid: true, branchId: tokBranchId };
}

/**
 * Generates a static signed branch/desk sticker token (`SSBR:tenantId:branchId:seatOrWildcard:sig`).
 */
export function generateStaticBranchQrToken(
  tenantId: string,
  branchId: string,
  seatCode?: string,
  secret?: string
): string {
  const seatPart = seatCode?.trim() || "*";
  const base = `SSBR:${tenantId.trim()}:${branchId.trim()}:${seatPart}`;
  const sig = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(base)
    .digest("hex")
    .slice(0, 32);
  return `${base}:${sig}`;
}

export function verifyStaticBranchQrToken(
  token: string,
  expectedTenantId: string,
  expectedBranchId?: string,
  secret?: string
): { valid: boolean; reason?: QrRejectionReason; branchId?: string; seatCode?: string } {
  const parts = token.trim().split(":");
  if (parts.length !== 5 || parts[0] !== "SSBR") {
    return { valid: false, reason: "MALFORMED" };
  }
  const [, tokTenantId, tokBranchId, tokSeat, tokSig] = parts;
  if (!tokTenantId || !tokBranchId || !tokSeat || !/^[0-9a-f]{32}$/i.test(tokSig)) {
    return { valid: false, reason: "MALFORMED" };
  }
  if (tokTenantId !== expectedTenantId.trim()) {
    return { valid: false, reason: "TENANT_MISMATCH" };
  }
  if (expectedBranchId && tokBranchId !== expectedBranchId.trim()) {
    return { valid: false, reason: "BRANCH_MISMATCH" };
  }
  const expectedSig = crypto
    .createHmac("sha256", getQrSigningSecret(secret))
    .update(`SSBR:${tokTenantId}:${tokBranchId}:${tokSeat}`)
    .digest("hex")
    .slice(0, 32);
  if (!crypto.timingSafeEqual(Buffer.from(tokSig.toLowerCase()), Buffer.from(expectedSig))) {
    return { valid: false, reason: "INVALID_SIGNATURE" };
  }
  return {
    valid: true,
    branchId: tokBranchId,
    seatCode: tokSeat === "*" ? undefined : tokSeat,
  };
}
