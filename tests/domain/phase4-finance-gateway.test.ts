import { describe, expect, it, beforeEach } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { createSeatHoldRecord, isSeatHeldForShift } from "@/lib/domain/seat-holds";
import { signGatewayWebhookPayload, verifyGatewayWebhookSignature } from "@/lib/domain/payment-gateway";
import { evaluateCouponDiscountPaise } from "@/lib/domain/coupons";
import { computeGstBreakupPaise } from "@/lib/domain/gst-invoice";
import { POST as holdPostHandler } from "@/app/api/seats/hold/route";
import { POST as webhookPostHandler } from "@/app/api/payments/online/webhook/route";
import { POST as accountingPostHandler } from "@/app/api/accounting/route";

describe("Phase 4: Seat Holds, Payment Gateway Webhooks, Coupons, GST & Period Lock", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("SEAT-04 / BR-04: creates 10-min seat holds and blocks concurrent holders", async () => {
    const hold = createSeatHoldRecord({
      tenantId: "tenant-apex",
      seatId: "seat-1",
      shiftId: "shift-mrn",
      holderRef: "user-1",
      holdMinutes: 10,
      nowMs: 1_000_000,
    });
    expect(isSeatHeldForShift([hold], "seat-1", "shift-mrn", "user-2", 1_000_500)).not.toBeNull();
    expect(isSeatHeldForShift([hold], "seat-1", "shift-mrn", "user-2", 1_700_000)).toBeNull();

    const first = await holdPostHandler(
      new Request("http://localhost:3000/api/seats/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ seatId: "seat-1", shiftId: "shift-mrn", holderRef: "stu-a" }),
      })
    );
    expect(first.status).toBe(201);

    const conflict = await holdPostHandler(
      new Request("http://localhost:3000/api/seats/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ seatId: "seat-1", shiftId: "shift-mrn", holderRef: "stu-b" }),
      })
    );
    expect(conflict.status).toBe(409);
  });

  it("PAY-02: verifies signed gateway webhook HMAC and enforces idempotency", async () => {
    const db = await getDatabase();
    const stu = db.students[0];
    expect(stu).toBeDefined();

    const payload = JSON.stringify({
      event: "payment.captured",
      tenantId: stu.tenantId || "tenant-apex",
      studentId: stu.id,
      paymentId: "pay_rzp_test_001",
      amountPaise: 50000,
      method: "UPI",
    });

    const bad = await webhookPostHandler(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-razorpay-signature": "bad-sig" },
        body: payload,
      })
    );
    expect(bad.status).toBe(401);

    const sig = signGatewayWebhookPayload(payload);
    expect(verifyGatewayWebhookSignature(payload, sig)).toBe(true);

    const ok = await webhookPostHandler(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
        body: payload,
      })
    );
    expect(ok.status).toBe(201);

    const replay = await webhookPostHandler(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-razorpay-signature": sig },
        body: payload,
      })
    );
    expect(replay.status).toBe(200);
    const replayJson = (await replay.json()) as { idempotentReplay?: boolean };
    expect(replayJson.idempotentReplay).toBe(true);
  });

  it("FEE-03 / ACC-04 / ACC-07: evaluates coupons, GST integer-paise tax split, and period lock", async () => {
    const disc = evaluateCouponDiscountPaise({
      coupon: {
        code: "STUDY20",
        tenantId: "tenant-apex",
        discountType: "PERCENT",
        value: 20,
        usedCount: 0,
        isActive: true,
      },
      feePaise: 150000,
    });
    expect(disc.valid).toBe(true);
    expect(disc.discountPaise).toBe(30000);
    expect(disc.finalFeePaise).toBe(120000);

    const gst = computeGstBreakupPaise({
      grossTotalPaise: 118000,
      gstin: "27ABCDE1234F1Z5",
    });
    expect(gst.taxableValuePaise).toBe(100000);
    expect(gst.cgstPaise).toBe(9000);
    expect(gst.sgstPaise).toBe(9000);
    expect(gst.totalTaxPaise).toBe(18000);

    const lockRes = await accountingPostHandler(
      new Request("http://localhost:3000/api/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({ action: "LOCK_PERIOD", lockDate: "2026-11-30" }),
      })
    );
    expect(lockRes.status).toBe(200);
  });
});

void saveDatabase;
