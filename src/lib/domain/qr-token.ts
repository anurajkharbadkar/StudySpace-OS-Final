import crypto from "node:crypto";

export const QR_WINDOW_SECONDS = 15;

const DEFAULT_DEV_QR_SECRET = "studyspace-os-server-qr-hmac-secret-v1";

export type QrRejectionReason =
  | "MALFORMED"
  | "TENANT_MISMATCH"
  | "EXPIRED"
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
  const envSecret = process.env.QR_TOKEN_SECRET;
  if (typeof envSecret === "string" && envSecret.length > 0) {
    return envSecret;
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
