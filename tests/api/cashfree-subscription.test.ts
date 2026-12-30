import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  formatPaiseForCashfree,
  parseCashfreeRupeesToPaise,
  signCashfreeWebhookPayload,
  verifyCashfreeWebhookSignature,
} from "@/lib/domain/cashfree";
import { POST as checkoutPostHandler } from "@/app/api/subscription/checkout/route";
import { POST as verifyPostHandler } from "@/app/api/subscription/verify/route";
import {
  GET as webhookGetHandler,
  POST as webhookPostHandler,
} from "@/app/api/subscription/webhook/route";
import { PATCH as subscriptionPatchHandler } from "@/app/api/subscription/route";
import { POST as branchesPostHandler } from "@/app/api/branches/route";
import { checkSeatQuotaLimit } from "@/lib/domain/subscription-plans";

describe("Cashfree Subscription Payment Gateway Integration", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    await resetDatabase();
    process.env.CASHFREE_ENV = "sandbox";
    process.env.CASHFREE_APP_ID = "TEST_CF_APP_ID";
    process.env.CASHFREE_SECRET_KEY = "test_cf_secret_key_for_hmac";
    process.env.CASHFREE_WEBHOOK_SECRET = "test_cf_secret_key_for_hmac";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.studyspace.in";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("verifies Cashfree Base64 HMAC-SHA256 webhook signatures and rejects stale or tampered payloads", () => {
    const rawBody = JSON.stringify({
      type: "PAYMENT_SUCCESS_WEBHOOK",
      data: { order: { order_id: "cfsub_123", order_amount: 1178.82 } },
    });
    const nowMs = Date.UTC(2026, 11, 22, 10, 0, 0);
    const ts = String(nowMs);
    const sig = signCashfreeWebhookPayload({
      rawBody,
      timestamp: ts,
      secretKey: "test_cf_secret_key_for_hmac",
    });

    expect(
      verifyCashfreeWebhookSignature({
        rawBody,
        signature: sig,
        timestamp: ts,
        secretKey: "test_cf_secret_key_for_hmac",
        nowMs: nowMs + 10_000,
      })
    ).toBe(true);

    // Tampered body fails
    expect(
      verifyCashfreeWebhookSignature({
        rawBody: rawBody.replace("1178.82", "1.00"),
        signature: sig,
        timestamp: ts,
        secretKey: "test_cf_secret_key_for_hmac",
        nowMs: nowMs + 10_000,
      })
    ).toBe(false);

    // Stale replay (>5 min) fails
    expect(
      verifyCashfreeWebhookSignature({
        rawBody,
        signature: sig,
        timestamp: ts,
        secretKey: "test_cf_secret_key_for_hmac",
        nowMs: nowMs + 6 * 60 * 1000,
      })
    ).toBe(false);

    expect(formatPaiseForCashfree(153164)).toBe(1531.64);
    expect(parseCashfreeRupeesToPaise(1531.64)).toBe(153164);
  });

  it("fails closed with 503 when Cashfree keys are missing and enforces RBAC + quota", async () => {
    delete process.env.CASHFREE_APP_ID;
    delete process.env.CASHFREE_SECRET_KEY;

    const missingKeysRes = await checkoutPostHandler(
      new Request("http://localhost:3000/api/subscription/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          intent: "CHANGE_PLAN",
          planTier: "ENTERPRISE",
          billingCycle: "MONTHLY",
        }),
      })
    );
    expect(missingKeysRes.status).toBe(503);

    process.env.CASHFREE_APP_ID = "TEST_CF_APP_ID";
    process.env.CASHFREE_SECRET_KEY = "test_cf_secret_key_for_hmac";

    const blockedRoleRes = await checkoutPostHandler(
      new Request("http://localhost:3000/api/subscription/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
        },
        body: JSON.stringify({
          intent: "CHANGE_PLAN",
          planTier: "ENTERPRISE",
        }),
      })
    );
    expect(blockedRoleRes.status).toBe(403);

    // Extra branch blocks downgrade to BASIC
    const db = await getDatabase();
    const baseBranch = (db.branches ?? [])[0];
    db.branches = [
      ...(db.branches ?? []),
      {
        ...baseBranch,
        id: "branch-cf-quota",
        tenantId: "tenant-apex",
        name: "Annex",
        code: "ANX",
        receiptPrefix: "ANX",
        isDefault: false,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ];
    await saveDatabase(db);

    const quotaRes = await checkoutPostHandler(
      new Request("http://localhost:3000/api/subscription/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          intent: "CHANGE_PLAN",
          planTier: "BASIC",
        }),
      })
    );
    expect(quotaRes.status).toBe(409);
  });

  it("creates Cashfree checkout order, verifies PAID status idempotently, and settles signed webhooks", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/pg/orders") && init?.method === "POST") {
        const parsedBody = JSON.parse(String(init.body)) as {
          order_id: string;
          order_amount: number;
          order_meta: { notify_url?: string };
        };
        expect(parsedBody.order_amount).toBe(1999); // Scale monthly is ₹1,999 inclusive of 18% GST
        expect(parsedBody.order_meta.notify_url).toBe(
          "https://app.studyspace.in/api/subscription/webhook"
        );
        return new Response(
          JSON.stringify({
            cf_order_id: 987654321,
            order_id: parsedBody.order_id,
            payment_session_id: "session_cf_test_abc123",
            order_status: "ACTIVE",
          }),
          { status: 200 }
        );
      }
      if (url.includes("/pg/orders/")) {
        const orderId = url.split("/").pop() || "";
        return new Response(
          JSON.stringify({
            cf_order_id: 987654321,
            order_id: orderId,
            order_amount: 1999,
            order_status: "PAID",
          }),
          { status: 200 }
        );
      }
      return new Response("Not Found", { status: 404 });
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const checkoutRes = await checkoutPostHandler(
      new Request("https://app.studyspace.in/api/subscription/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          intent: "CHANGE_PLAN",
          planTier: "ENTERPRISE",
          billingCycle: "MONTHLY",
        }),
      })
    );
    expect(checkoutRes.status).toBe(201);
    const checkoutJson = (await checkoutRes.json()) as {
      orderId: string;
      paymentSessionId: string;
      totalPaise: number;
    };
    expect(checkoutJson.paymentSessionId).toBe("session_cf_test_abc123");
    expect(checkoutJson.totalPaise).toBe(199900);

    // Cross-tenant verify blocked
    const wrongTenantVerify = await verifyPostHandler(
      new Request("https://app.studyspace.in/api/subscription/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-other",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ orderId: checkoutJson.orderId }),
      })
    );
    expect(wrongTenantVerify.status).toBe(404);

    // Signed webhook settles plan & invoice atomically
    const webhookBody = JSON.stringify({
      type: "PAYMENT_SUCCESS_WEBHOOK",
      data: {
        order: { order_id: checkoutJson.orderId, order_amount: 1999 },
        payment: { cf_payment_id: "55443322", payment_status: "SUCCESS" },
      },
    });
    const ts = String(Date.now());
    const validSig = signCashfreeWebhookPayload({
      rawBody: webhookBody,
      timestamp: ts,
      secretKey: "test_cf_secret_key_for_hmac",
    });

    // Reject invalid signature
    const badWebhookRes = await webhookPostHandler(
      new Request("https://app.studyspace.in/api/subscription/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": "invalid-signature",
          "x-webhook-timestamp": ts,
        },
        body: webhookBody,
      })
    );
    expect(badWebhookRes.status).toBe(401);

    // Reject tampered amount even with valid signature
    const tamperedBody = webhookBody.replace('"order_amount":1999', '"order_amount":1');
    const tamperedSig = signCashfreeWebhookPayload({
      rawBody: tamperedBody,
      timestamp: ts,
      secretKey: "test_cf_secret_key_for_hmac",
    });
    const tamperedRes = await webhookPostHandler(
      new Request("https://app.studyspace.in/api/subscription/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": tamperedSig,
          "x-webhook-timestamp": ts,
        },
        body: tamperedBody,
      })
    );
    expect(tamperedRes.status).toBe(400);

    // Valid signed webhook settles order
    const okWebhookRes = await webhookPostHandler(
      new Request("https://app.studyspace.in/api/subscription/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": validSig,
          "x-webhook-timestamp": ts,
        },
        body: webhookBody,
      })
    );
    expect(okWebhookRes.status).toBe(200);
    const okWebhookJson = (await okWebhookRes.json()) as {
      settled: boolean;
      alreadySettled: boolean;
    };
    expect(okWebhookJson.settled).toBe(true);
    expect(okWebhookJson.alreadySettled).toBe(false);

    // Idempotent duplicate verify returns alreadySettled without creating 2nd invoice
    const verifyRes = await verifyPostHandler(
      new Request("https://app.studyspace.in/api/subscription/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({ orderId: checkoutJson.orderId }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as {
      settled: boolean;
      tenant: { subscriptionPlan: string };
      subscription: { invoices: Array<{ paymentRef?: string; totalPaise: number }> };
    };
    expect(verifyJson.settled).toBe(true);
    expect(verifyJson.tenant.subscriptionPlan).toBe("ENTERPRISE");
    const matchingInvoices = verifyJson.subscription.invoices.filter(
      (i) => i.paymentRef === "CF-55443322"
    );
    expect(matchingInvoices.length).toBe(1);
    expect(matchingInvoices[0].totalPaise).toBe(199900);
  });

  it("blocks unpaid plan upgrades/add-ons when Cashfree is live and enforces branch + seat plan quotas", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "OWNER",
    };

    const unpaidUpgrade = await subscriptionPatchHandler(
      new Request("https://app.studyspace.in/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "CHANGE_PLAN", planTier: "ENTERPRISE" }),
      })
    );
    expect(unpaidUpgrade.status).toBe(402);

    const unpaidAddon = await subscriptionPatchHandler(
      new Request("https://app.studyspace.in/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "TOGGLE_ADDON",
          addonId: "WHATSAPP_PACK",
          enabled: true,
        }),
      })
    );
    expect(unpaidAddon.status).toBe(402);

    // PRO plan allows 1 branch -> 2nd branch blocked with 402 PLAN_QUOTA_EXCEEDED when Cashfree is live
    const blockedBranch = await branchesPostHandler(
      new Request("https://app.studyspace.in/api/branches", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          name: "Overflow Branch",
          code: "OVF-02",
        }),
      })
    );
    expect(blockedBranch.status).toBe(402);

    // Signed Cashfree test_object ping + external order return 200 without mutating state
    const getProbe = await webhookGetHandler();
    expect(getProbe.status).toBe(200);

    const testPingBody = JSON.stringify({
      type: "WEBHOOK",
      data: { test_object: { test_key: "test_value" } },
    });
    const secTs = String(Math.floor(Date.now() / 1000));
    const pingSig = signCashfreeWebhookPayload({
      rawBody: testPingBody,
      timestamp: secTs,
      secretKey: "test_cf_secret_key_for_hmac",
    });
    const pingRes = await webhookPostHandler(
      new Request("https://app.studyspace.in/api/subscription/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": pingSig,
          "x-webhook-timestamp": secTs,
        },
        body: testPingBody,
      })
    );
    expect(pingRes.status).toBe(200);

    const otherProductBody = JSON.stringify({
      type: "PAYMENT_SUCCESS_WEBHOOK",
      data: {
        order: { order_id: "epavtibook_external_999", order_amount: 500 },
        payment: { cf_payment_id: "9988", payment_status: "SUCCESS" },
      },
    });
    const otherSig = signCashfreeWebhookPayload({
      rawBody: otherProductBody,
      timestamp: secTs,
      secretKey: "test_cf_secret_key_for_hmac",
    });
    const otherRes = await webhookPostHandler(
      new Request("https://app.studyspace.in/api/subscription/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-signature": otherSig,
          "x-webhook-timestamp": secTs,
        },
        body: otherProductBody,
      })
    );
    expect(otherRes.status).toBe(200);

    expect(
      checkSeatQuotaLimit({ tier: "BASIC", projectedActiveSeatsCount: 70 }).allowed
    ).toBe(true);
    expect(
      checkSeatQuotaLimit({ tier: "BASIC", projectedActiveSeatsCount: 71 }).allowed
    ).toBe(false);
    expect(
      checkSeatQuotaLimit({ tier: "PRO", projectedActiveSeatsCount: 120 }).allowed
    ).toBe(true);
    expect(
      checkSeatQuotaLimit({ tier: "PRO", projectedActiveSeatsCount: 121 }).allowed
    ).toBe(false);
    expect(
      checkSeatQuotaLimit({ tier: "PRO", extraSeats: 20, projectedActiveSeatsCount: 140 }).allowed
    ).toBe(true);
    expect(
      checkSeatQuotaLimit({ tier: "ENTERPRISE", projectedActiveSeatsCount: 350 }).allowed
    ).toBe(true);
    expect(
      checkSeatQuotaLimit({ tier: "ENTERPRISE", projectedActiveSeatsCount: 351 }).allowed
    ).toBe(false);
  });

  it("requires Cashfree checkout on new library signup when Cashfree is configured and unlocks after verify", async () => {
    process.env.CASHFREE_APP_ID = "cf_test_app_id";
    process.env.CASHFREE_SECRET_KEY = "cf_test_secret_key";
    process.env.CASHFREE_ENV = "SANDBOX";

    const uniqueSlug = `PaidSign${Date.now().toString().slice(-5)}`;
    let requestedOrderId = `cfsub_${uniqueSlug}`;
    let requestedOrderAmount = 499;
    let cashfreeVerifyStatus = "ACTIVE";

    const fetchSpy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/pg/orders") && init?.method === "POST") {
        const parsed = typeof init.body === "string" ? JSON.parse(init.body) : {};
        if (parsed.order_id) requestedOrderId = parsed.order_id;
        if (typeof parsed.order_amount === "number") requestedOrderAmount = parsed.order_amount;
        return new Response(
          JSON.stringify({
            cf_order_id: 987654322,
            order_id: requestedOrderId,
            payment_session_id: "session_paid_signup_123",
            order_status: "ACTIVE",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/pg/orders/")) {
        return new Response(
          JSON.stringify({
            order_id: requestedOrderId,
            order_status: cashfreeVerifyStatus,
            order_amount: requestedOrderAmount,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    const { POST: signupPostHandler } = await import("@/app/api/auth/signup-trial/route");
    const { GET: subscriptionGetHandler } = await import("@/app/api/subscription/route");

    const signupRes = await signupPostHandler(
      new Request("https://app.studyspace.in/api/auth/signup-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: "Asha Rao",
          libraryName: "Paid Test Library",
          branchName: "Main Hall",
          branchCode: uniqueSlug.slice(0, 6).toUpperCase(),
          city: "Pune",
          seatCount: "51-150",
          email: `${uniqueSlug.toLowerCase()}@example.com`,
          phone: "9876501234",
          password: "Password@123",
          planInterest: "STARTER_499",
          billingCycle: "MONTHLY",
        }),
      })
    );

    expect(signupRes.status).toBe(201);
    const signupJson = await signupRes.json();
    expect(signupJson.requiresPayment).toBe(true);
    expect(signupJson.orderId).toBeTruthy();
    expect(signupJson.paymentSessionId).toBe("session_paid_signup_123");
    expect(signupJson.totalPaise).toBe(49900);

    const cookieHeader = signupRes.headers.get("set-cookie") ?? "";
    const sessionCookieMatch = cookieHeader.match(/studyspace_session=[^;]+/);
    expect(sessionCookieMatch).not.toBeNull();
    const sessionCookie = sessionCookieMatch![0];

    const dbAfterSignup = await getDatabase();
    const createdTenant = (dbAfterSignup.tenants ?? []).find((t) => t.name === "Paid Test Library");
    expect(createdTenant).toBeDefined();
    expect(createdTenant?.trialEndsAt).toBeUndefined();
    expect(createdTenant?.subscriptionPlan).toBe("BASIC");

    const subBeforeRes = await subscriptionGetHandler(
      new Request("https://app.studyspace.in/api/subscription", {
        headers: { Cookie: sessionCookie },
      })
    );
    expect(subBeforeRes.status).toBe(200);
    const subBeforeJson = await subBeforeRes.json();
    expect(subBeforeJson.subscription?.requiresInitialPayment).toBe(true);
    expect(subBeforeJson.tenant?.subscriptionPlan).toBe("BASIC");
    expect(subBeforeJson.trial?.isTrial).toBe(false);
    expect(subBeforeJson.subscription?.invoices?.length).toBe(0);

    cashfreeVerifyStatus = "PAID";
    const verifyRes = await verifyPostHandler(
      new Request("https://app.studyspace.in/api/subscription/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: sessionCookie,
        },
        body: JSON.stringify({ orderId: signupJson.orderId }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = await verifyRes.json();
    expect(verifyJson.settled).toBe(true);

    const subAfterRes = await subscriptionGetHandler(
      new Request("https://app.studyspace.in/api/subscription", {
        headers: { Cookie: sessionCookie },
      })
    );
    expect(subAfterRes.status).toBe(200);
    const subAfterJson = await subAfterRes.json();
    expect(subAfterJson.subscription?.requiresInitialPayment).toBe(false);
    expect(subAfterJson.subscription?.invoices?.length).toBe(1);
    expect(subAfterJson.usage?.maxSeats).toBe(70);

    // Purchasing +20 extra seats via Cashfree on Starter (Monthly): ₹200.00 (20000 paise)
    const seatCheckoutRes = await checkoutPostHandler(
      new Request("https://app.studyspace.in/api/subscription/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          intent: "SET_EXTRA_SEATS",
          extraSeats: 20,
        }),
      })
    );
    expect(seatCheckoutRes.status).toBe(201);
    const seatCheckoutJson = (await seatCheckoutRes.json()) as {
      orderId: string;
      totalPaise: number;
    };
    expect(seatCheckoutJson.totalPaise).toBe(20000);

    const seatVerifyRes = await verifyPostHandler(
      new Request("https://app.studyspace.in/api/subscription/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: sessionCookie,
        },
        body: JSON.stringify({ orderId: seatCheckoutJson.orderId }),
      })
    );
    expect(seatVerifyRes.status).toBe(200);

    const subExpandedRes = await subscriptionGetHandler(
      new Request("https://app.studyspace.in/api/subscription", {
        headers: { Cookie: sessionCookie },
      })
    );
    const subExpandedJson = await subExpandedRes.json();
    expect(subExpandedJson.usage?.baseMaxSeats).toBe(70);
    expect(subExpandedJson.usage?.extraSeats).toBe(20);
    expect(subExpandedJson.usage?.maxSeats).toBe(90);
    expect(fetchSpy).toHaveBeenCalled();
  });
});
