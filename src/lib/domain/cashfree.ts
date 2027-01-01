import crypto from "crypto";
import { fetchWithTimeout } from "@/lib/http/fetch-with-timeout";
import { logWarn } from "@/lib/observability/logger";

export type CashfreeMode = "sandbox" | "production";

export interface CashfreeConfig {
  configured: boolean;
  mode: CashfreeMode;
  baseUrl: string;
  appId: string;
  secretKey: string;
  webhookSecret: string;
  apiVersion: string;
}

/**
 * Resolves the public HTTPS origin behind Vercel/Railway reverse proxies for Cashfree return & notify URLs.
 */
export function resolveCashfreeAppOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const hostHeader = fwdHost || request.headers.get("host")?.trim() || "";
  if (configured && (!configured.includes("localhost") || !hostHeader || hostHeader.includes("localhost"))) {
    return configured;
  }
  if (hostHeader) {
    const isLocal = hostHeader.startsWith("localhost") || hostHeader.startsWith("127.0.0.1");
    const proto = fwdProto || (isLocal ? "http" : "https");
    return `${proto}://${hostHeader}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return configured || "http://localhost:3000";
  }
}

export interface CreateCashfreeOrderInput {
  orderId: string;
  amountPaise: number;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl?: string;
  orderNote?: string;
  orderTags?: Record<string, string>;
}

export interface CreateCashfreeOrderResult {
  cfOrderId: string;
  orderId: string;
  paymentSessionId: string;
  orderStatus: string;
}

export interface CashfreeOrderStatusResult {
  orderId: string;
  cfOrderId: string;
  orderStatus: "ACTIVE" | "PAID" | "EXPIRED" | "TERMINATED" | "TERMINATION_REQUESTED" | string;
  orderAmountPaise: number;
  paymentRef?: string;
}

export interface NormalizedCashfreeWebhook {
  eventType: string;
  orderId: string;
  orderAmountPaise: number | null;
  paymentStatus: string;
  cfPaymentId?: string;
  paymentMethod?: string;
}

const SANDBOX_BASE_URL = "https://sandbox.cashfree.com/pg";
const PRODUCTION_BASE_URL = "https://api.cashfree.com/pg";
const DEFAULT_API_VERSION = "2025-01-01";
const DEFAULT_WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

/**
 * Reads Cashfree configuration from server environment variables.
 * Never returns hardcoded fallback credentials in production or sandbox.
 */
export function getCashfreeConfig(): CashfreeConfig {
  const rawMode = (process.env.CASHFREE_ENV || process.env.NEXT_PUBLIC_CASHFREE_MODE || "sandbox")
    .trim()
    .toLowerCase();
  const mode: CashfreeMode = rawMode === "production" || rawMode === "prod" ? "production" : "sandbox";
  const appId = (process.env.CASHFREE_APP_ID || "").trim();
  const secretKey = (process.env.CASHFREE_SECRET_KEY || "").trim();
  const webhookSecret = (process.env.CASHFREE_WEBHOOK_SECRET || secretKey).trim();
  const apiVersion = (process.env.CASHFREE_API_VERSION || DEFAULT_API_VERSION).trim();

  return {
    configured: Boolean(appId && secretKey),
    mode,
    baseUrl: mode === "production" ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL,
    appId,
    secretKey,
    webhookSecret,
    apiVersion,
  };
}

/**
 * Formats integer paise to INR decimal string strictly for the Cashfree REST boundary.
 */
export function formatPaiseForCashfree(amountPaise: number): number {
  const safe = Math.round(amountPaise);
  if (!Number.isFinite(safe) || safe <= 0) {
    throw new Error("Cashfree order amountPaise must be a positive integer.");
  }
  return Number((safe / 100).toFixed(2));
}

/**
 * Converts a Cashfree decimal rupee amount cleanly to integer paise.
 */
export function parseCashfreeRupeesToPaise(amountRupees: unknown): number | null {
  if (typeof amountRupees === "number" && Number.isFinite(amountRupees)) {
    return Math.round(amountRupees * 100);
  }
  if (typeof amountRupees === "string" && amountRupees.trim()) {
    const parsed = Number(amountRupees.trim());
    if (Number.isFinite(parsed)) {
      return Math.round(parsed * 100);
    }
  }
  return null;
}

/**
 * Sanitizes an arbitrary phone string into 10-digit Indian mobile format required by Cashfree.
 */
function normalizeCashfreePhone(rawPhone?: string): string {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return "9999999999";
}

/**
 * Calls Cashfree PG Create Order (`POST /orders`) and returns the `payment_session_id`.
 */
export async function createCashfreeOrder(
  input: CreateCashfreeOrderInput
): Promise<CreateCashfreeOrderResult> {
  const config = getCashfreeConfig();
  if (!config.configured) {
    throw new Error("Cashfree API credentials (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured.");
  }

  const orderAmount = formatPaiseForCashfree(input.amountPaise);
  const res = await fetchWithTimeout(
    `${config.baseUrl}/orders`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": config.apiVersion,
        "x-client-id": config.appId,
        "x-client-secret": config.secretKey,
      },
      body: JSON.stringify({
        order_id: input.orderId,
        order_amount: orderAmount,
        order_currency: "INR",
        customer_details: {
          customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "tenant_owner",
          customer_name: input.customerName.trim().slice(0, 100) || "Library Owner",
          customer_email: input.customerEmail.trim() || "billing@studyspace.in",
          customer_phone: normalizeCashfreePhone(input.customerPhone),
        },
        order_meta: {
          return_url: input.returnUrl,
          ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
        },
        ...(input.orderNote ? { order_note: input.orderNote.slice(0, 200) } : {}),
        ...(input.orderTags ? { order_tags: input.orderTags } : {}),
      }),
    },
    { timeoutMs: 8000 }
  );

  const payload = (await res.json().catch(() => ({}))) as {
    cf_order_id?: string | number;
    order_id?: string;
    payment_session_id?: string;
    order_status?: string;
    message?: string;
  };

  if (!res.ok || !payload.payment_session_id) {
    logWarn("cashfree.create_order_failed", {
      status: res.status,
      orderId: input.orderId,
      mode: config.mode,
    });
    throw new Error(
      payload.message || `Cashfree order creation failed (HTTP ${res.status}).`
    );
  }

  return {
    cfOrderId: String(payload.cf_order_id || ""),
    orderId: payload.order_id || input.orderId,
    paymentSessionId: payload.payment_session_id,
    orderStatus: payload.order_status || "ACTIVE",
  };
}

/**
 * Fetches authoritative order payment status directly from Cashfree (`GET /orders/{order_id}`).
 */
export async function fetchCashfreeOrderStatus(
  orderId: string
): Promise<CashfreeOrderStatusResult> {
  const config = getCashfreeConfig();
  if (!config.configured) {
    throw new Error("Cashfree API credentials (CASHFREE_APP_ID / CASHFREE_SECRET_KEY) are not configured.");
  }

  const res = await fetchWithTimeout(
    `${config.baseUrl}/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: {
        "x-api-version": config.apiVersion,
        "x-client-id": config.appId,
        "x-client-secret": config.secretKey,
      },
    },
    { timeoutMs: 8000, maxRetries: 2, baseRetryDelayMs: 250 }
  );

  const payload = (await res.json().catch(() => ({}))) as {
    cf_order_id?: string | number;
    order_id?: string;
    order_status?: string;
    order_amount?: number;
    message?: string;
  };

  if (!res.ok) {
    throw new Error(
      payload.message || `Could not verify Cashfree order status (HTTP ${res.status}).`
    );
  }

  const orderAmountPaise = parseCashfreeRupeesToPaise(payload.order_amount) ?? 0;
  return {
    orderId: payload.order_id || orderId,
    cfOrderId: String(payload.cf_order_id || ""),
    orderStatus: payload.order_status || "ACTIVE",
    orderAmountPaise,
    paymentRef: payload.cf_order_id ? `CF-${payload.cf_order_id}` : orderId,
  };
}

/**
 * Computes Cashfree's Base64-encoded HMAC-SHA256 webhook signature over `${timestamp}${rawBody}`.
 */
export function signCashfreeWebhookPayload(params: {
  rawBody: string;
  timestamp: string;
  secretKey: string;
}): string {
  const signedPayload = `${params.timestamp}${params.rawBody}`;
  return crypto
    .createHmac("sha256", params.secretKey)
    .update(signedPayload)
    .digest("base64");
}

/**
 * Verifies an incoming Cashfree webhook signature (`x-webhook-signature` + `x-webhook-timestamp`)
 * using constant-time comparison and anti-replay timestamp tolerance.
 */
export function verifyCashfreeWebhookSignature(params: {
  rawBody: string;
  signature: string | null | undefined;
  timestamp: string | null | undefined;
  secretKey?: string;
  nowMs?: number;
  maxAgeMs?: number;
}): boolean {
  const sig = params.signature?.trim();
  const ts = params.timestamp?.trim();
  const key = (params.secretKey ?? getCashfreeConfig().webhookSecret).trim();

  if (!sig || !ts || !key) {
    return false;
  }

  const parsedTsRaw = Number(ts);
  if (!Number.isFinite(parsedTsRaw) || parsedTsRaw <= 0) {
    return false;
  }
  // Support both 13-digit ms and 10-digit s timestamps while preserving signedPayload exact string.
  const parsedTs = parsedTsRaw < 1e12 ? parsedTsRaw * 1000 : parsedTsRaw;
  const nowMs = params.nowMs ?? Date.now();
  const maxAgeMs = params.maxAgeMs ?? DEFAULT_WEBHOOK_TOLERANCE_MS;
  if (Math.abs(nowMs - parsedTs) > maxAgeMs) {
    return false;
  }

  const expected = signCashfreeWebhookPayload({
    rawBody: params.rawBody,
    timestamp: ts,
    secretKey: key,
  });

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

/**
 * Extracts normalized order/payment details from Cashfree v2023/v2025 webhook payloads.
 */
export function parseCashfreeWebhookEvent(
  rawJson: unknown
): NormalizedCashfreeWebhook | null {
  if (!rawJson || typeof rawJson !== "object") return null;
  const obj = rawJson as {
    type?: string;
    event_time?: string;
    data?: {
      order?: {
        order_id?: string;
        order_amount?: number | string;
        order_currency?: string;
      };
      payment?: {
        cf_payment_id?: string | number;
        payment_status?: string;
        payment_amount?: number | string;
        payment_group?: string;
      };
    };
  };

  const orderId = obj.data?.order?.order_id?.trim();
  if (!orderId) return null;

  const orderAmountPaise =
    parseCashfreeRupeesToPaise(obj.data?.order?.order_amount) ??
    parseCashfreeRupeesToPaise(obj.data?.payment?.payment_amount);

  return {
    eventType: (obj.type || "").toUpperCase(),
    orderId,
    orderAmountPaise,
    paymentStatus: (obj.data?.payment?.payment_status || "").toUpperCase(),
    cfPaymentId: obj.data?.payment?.cf_payment_id
      ? String(obj.data.payment.cf_payment_id)
      : undefined,
    paymentMethod: obj.data?.payment?.payment_group,
  };
}
