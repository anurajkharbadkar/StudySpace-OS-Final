import crypto from "crypto";

export interface GatewayOrderRequest {
  tenantId: string;
  studentId: string;
  amountPaise: number;
  currency?: "INR";
  receipt: string;
}

export interface GatewayOrder {
  orderId: string;
  provider: "RAZORPAY" | "SANDBOX";
  amountPaise: number;
  currency: "INR";
  receipt: string;
  createdAt: string;
}

export function getPaymentGatewaySecret(): string {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
  if (secret && secret.trim()) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("RAZORPAY_WEBHOOK_SECRET must be configured in production.");
  }
  return "studyspace-dev-gateway-webhook-secret";
}

export function createGatewayOrder(req: GatewayOrderRequest): GatewayOrder {
  const amountPaise = Math.round(req.amountPaise);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw new Error("Order amountPaise must be a positive integer.");
  }
  return {
    orderId: `order_${crypto.randomBytes(8).toString("hex")}`,
    provider: process.env.RAZORPAY_KEY_ID ? "RAZORPAY" : "SANDBOX",
    amountPaise,
    currency: req.currency ?? "INR",
    receipt: req.receipt,
    createdAt: new Date().toISOString(),
  };
}

export function signGatewayWebhookPayload(rawBody: string, secret?: string): string {
  const key = secret || getPaymentGatewaySecret();
  return crypto.createHmac("sha256", key).update(rawBody).digest("hex");
}

export function verifyGatewayWebhookSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret?: string
): boolean {
  if (!signature || !signature.trim()) return false;
  const expected = signGatewayWebhookPayload(rawBody, secret);
  const a = Buffer.from(signature.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
