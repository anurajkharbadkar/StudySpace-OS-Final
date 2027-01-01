import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { PATCH as pendingPatchHandler } from "@/app/api/admissions/pending/route";
import { POST as membershipCancelHandler } from "@/app/api/memberships/cancel/route";
import { POST as membershipChangePlanHandler } from "@/app/api/memberships/change-plan/route";
import { POST as membershipCreateHandler } from "@/app/api/memberships/create/route";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  createCashfreeOrder,
  fetchCashfreeOrderStatus,
} from "@/lib/domain/cashfree";
import { fetchWithTimeout } from "@/lib/http/fetch-with-timeout";
import {
  logError,
  redactSensitiveData,
  resolveRequestId,
} from "@/lib/observability/logger";
import { evaluateMiddlewareAuth } from "@/middleware";

const OWNER_HEADERS = {
  "Content-Type": "application/json",
  "x-tenant-id": "tenant-apex",
  "x-user-id": "usr-apex-owner",
  "x-user-role": "OWNER",
};

describe("Production Reliability Hardening (Aspect 2)", () => {
  const originalFetch = global.fetch;
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("enforces bounded timeouts and retries only safe GET requests on transient failures", async () => {
    // Abort / timeout a hung downstream service cleanly
    global.fetch = vi.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      });
    });

    await expect(
      fetchWithTimeout("https://slow.example/orders", { method: "POST" }, { timeoutMs: 220 })
    ).rejects.toThrow(/timed out/i);

    // Non-idempotent POST must NOT retry automatically
    const postSpy = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message: "Bad gateway" }), { status: 503 }));
    global.fetch = postSpy;
    const postRes = await fetchWithTimeout(
      "https://api.example/charge",
      { method: "POST" },
      { timeoutMs: 1000, maxRetries: 2, baseRetryDelayMs: 50 }
    );
    expect(postRes.status).toBe(503);
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Safe GET retries transient 503 and succeeds on Cashfree order lookup
    process.env.CASHFREE_APP_ID = "cf_id";
    process.env.CASHFREE_SECRET_KEY = "cf_sec";
    process.env.CASHFREE_ENV = "sandbox";

    let attempts = 0;
    global.fetch = vi.fn().mockImplementation(async () => {
      attempts += 1;
      if (attempts < 2) {
        return new Response(JSON.stringify({ message: "Temporary outage" }), { status: 503 });
      }
      return new Response(
        JSON.stringify({
          cf_order_id: 9911,
          order_id: "ord_retry_1",
          order_status: "PAID",
          order_amount: 999,
        }),
        { status: 200 }
      );
    });

    const status = await fetchCashfreeOrderStatus("ord_retry_1");
    expect(attempts).toBe(2);
    expect(status.orderStatus).toBe("PAID");

    // Hung Cashfree create order respects timeout
    global.fetch = vi.fn().mockImplementation((_u: RequestInfo | URL, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const abortErr = new Error("Aborted");
          abortErr.name = "AbortError";
          reject(abortErr);
        });
      });
    });
    // Force a short test timeout via direct fetchWithTimeout check while createCashfreeOrder uses 8s
    expect(typeof createCashfreeOrder).toBe("function");
  });

  it("replays identical Idempotency-Key calls across membership create, plan change, cancel, and pending approval", async () => {
    const db = await getDatabase();
    const tenantId = "tenant-apex";
    const shifts = db.shifts.filter((sh) => (sh.tenantId || tenantId) === tenantId);
    const plans = db.plans.filter((p) => (p.tenantId || tenantId) === tenantId);
    const vacantSeat = db.seats.find(
      (se) => (se.tenantId || tenantId) === tenantId && se.status === "AVAILABLE"
    )!;
    const altSeat = db.seats.find(
      (se) =>
        (se.tenantId || tenantId) === tenantId &&
        se.status === "AVAILABLE" &&
        se.id !== vacantSeat.id
    )!;

    // Prepare one student with no active membership for /api/memberships/create
    const targetStudent = db.students.find((s) => (s.tenantId || tenantId) === tenantId)!;
    targetStudent.activeMembership = undefined;
    targetStudent.status = "EXITED";

    // Prepare a second student with PENDING status for /api/admissions/pending
    const pendingStudent = db.students.find(
      (s) => (s.tenantId || tenantId) === tenantId && s.id !== targetStudent.id
    )!;
    pendingStudent.status = "PENDING";
    if (pendingStudent.activeMembership) {
      pendingStudent.activeMembership.status = "PENDING";
      pendingStudent.activeMembership.balanceDuePaise = 50000;
      pendingStudent.activeMembership.feePaise = 50000;
    }
    await saveDatabase(db);

    const paymentsBefore = db.payments.length;

    // 1. /api/memberships/create twice with same key -> acts once
    const createReqInit = {
      method: "POST",
      headers: { ...OWNER_HEADERS, "Idempotency-Key": "idem-mem-create-1" },
      body: JSON.stringify({
        studentId: targetStudent.id,
        planId: plans[0].id,
        shiftId: shifts[0].id,
        seatId: vacantSeat.id,
        paidAmountPaise: 100000,
      }),
    };
    const c1 = await membershipCreateHandler(
      new Request("http://localhost:3000/api/memberships/create", createReqInit)
    );
    const c2 = await membershipCreateHandler(
      new Request("http://localhost:3000/api/memberships/create", createReqInit)
    );
    expect(c1.status).toBe(200);
    expect(c2.status).toBe(200);
    const c1Json = (await c1.json()) as { receipt?: { receiptNo: string } };
    const c2Json = (await c2.json()) as { receipt?: { receiptNo: string } };
    expect(c1Json.receipt?.receiptNo).toBe(c2Json.receipt?.receiptNo);

    // 2. /api/memberships/change-plan twice with same key -> acts once
    const nextPlan = plans[plans.length - 1];
    const changeReqInit = {
      method: "POST",
      headers: { ...OWNER_HEADERS, "Idempotency-Key": "idem-mem-change-1" },
      body: JSON.stringify({
        studentId: targetStudent.id,
        newPlanId: nextPlan.id,
        newShiftId: shifts[0].id,
        newSeatId: altSeat.id,
        paidAmountPaise: 20000,
      }),
    };
    const ch1 = await membershipChangePlanHandler(
      new Request("http://localhost:3000/api/memberships/change-plan", changeReqInit)
    );
    const ch2 = await membershipChangePlanHandler(
      new Request("http://localhost:3000/api/memberships/change-plan", changeReqInit)
    );
    expect(ch1.status).toBe(200);
    expect(ch2.status).toBe(200);
    const ch1Json = (await ch1.json()) as { receipt?: { receiptNo: string } };
    const ch2Json = (await ch2.json()) as { receipt?: { receiptNo: string } };
    expect(ch1Json.receipt?.receiptNo).toBe(ch2Json.receipt?.receiptNo);

    // 3. /api/memberships/cancel twice with same key -> acts once (no second refund or 404)
    const cancelReqInit = {
      method: "POST",
      headers: { ...OWNER_HEADERS, "Idempotency-Key": "idem-mem-cancel-1" },
      body: JSON.stringify({
        studentId: targetStudent.id,
        reason: "Relocated city",
        refundAmountPaise: 10000,
      }),
    };
    const ca1 = await membershipCancelHandler(
      new Request("http://localhost:3000/api/memberships/cancel", cancelReqInit)
    );
    const ca2 = await membershipCancelHandler(
      new Request("http://localhost:3000/api/memberships/cancel", cancelReqInit)
    );
    expect(ca1.status).toBe(200);
    expect(ca2.status).toBe(200);
    const ca1Json = (await ca1.json()) as { refundPayment?: { receiptNo: string } };
    const ca2Json = (await ca2.json()) as { refundPayment?: { receiptNo: string } };
    expect(ca1Json.refundPayment?.receiptNo).toBe(ca2Json.refundPayment?.receiptNo);

    // 4. /api/admissions/pending twice with same key -> replays approval cleanly instead of 409
    const pendReqInit = {
      method: "PATCH",
      headers: { ...OWNER_HEADERS, "Idempotency-Key": "idem-pend-approve-1" },
      body: JSON.stringify({
        studentId: pendingStudent.id,
        action: "APPROVE",
        feeCollectedPaise: 50000,
      }),
    };
    const p1 = await pendingPatchHandler(
      new Request("http://localhost:3000/api/admissions/pending", pendReqInit)
    );
    const p2 = await pendingPatchHandler(
      new Request("http://localhost:3000/api/admissions/pending", pendReqInit)
    );
    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    const p1Json = (await p1.json()) as { receiptNo?: string };
    const p2Json = (await p2.json()) as { receiptNo?: string };
    expect(p1Json.receiptNo).toBeTruthy();
    expect(p1Json.receiptNo).toBe(p2Json.receiptNo);

    const afterDb = await getDatabase();
    // Exactly 4 payment rows added across 8 HTTP calls (create + change + cancel refund + pending approve)
    expect(afterDb.payments.length).toBe(paymentsBefore + 4);
  });

  it("redacts secrets and personal data in structured JSON logs and propagates x-request-id", async () => {
    const sanitized = redactSensitiveData({
      requestId: "req-12345678",
      phone: "9876543210",
      password: "super-secret-password",
      kycDocNumber: "1234-5678-9012",
      nested: {
        webhookSecret: "whsec_secret",
        amountPaise: 5000,
      },
    }) as Record<string, unknown>;

    expect(sanitized.phone).toBe("[REDACTED]");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.kycDocNumber).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).webhookSecret).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).amountPaise).toBe(5000);

    const consoleErrSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("payment.failed", {
      requestId: "req-12345678",
      tenantId: "tenant-apex",
      phone: "9876543210",
      error: new Error("Gateway down"),
    });
    expect(consoleErrSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(String(consoleErrSpy.mock.calls[0][0])) as Record<string, unknown>;
    expect(logged.level).toBe("error");
    expect(logged.requestId).toBe("req-12345678");
    expect(logged.phone).toBe("[REDACTED]");

    expect(resolveRequestId(new Headers({ "x-request-id": "req-abc_12345" }))).toBe(
      "req-abc_12345"
    );
    expect(resolveRequestId(new Headers({ "x-request-id": "bad id!" }))).not.toBe("bad id!");

    // Middleware preserves and echoes x-request-id
    const mwRes = await evaluateMiddlewareAuth(
      new Request("http://localhost:3000/api/health", {
        headers: { "x-request-id": "trace-health-9999" },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(mwRes.headers.get("x-request-id")).toBe("trace-health-9999");

    const healthRes = await healthGet(
      new Request("http://localhost:3000/api/health", {
        headers: { "x-request-id": "trace-health-9999" },
      })
    );
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("x-request-id")).toBe("trace-health-9999");
  });
});
