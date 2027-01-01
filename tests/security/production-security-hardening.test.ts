import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";
import { POST as doorWebhookPost } from "@/app/api/door-access/webhook/route";
import { POST as joinHoldPost } from "@/app/api/join/[branchCode]/hold/route";
import { PATCH as studentAppSettingsPatch } from "@/app/api/settings/student-app/route";
import { POST as onlineWebhookPost } from "@/app/api/payments/online/webhook/route";
import { GET as activateGet } from "@/app/api/student/auth/activate/route";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { signGatewayWebhookPayload } from "@/lib/domain/payment-gateway";
import { clearRateLimit } from "@/lib/domain/rate-limit";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { decryptSecret, encryptSecret } from "@/lib/security/secret-box";
import { evaluateMiddlewareAuth } from "@/middleware";

describe("Production Security Hardening (Aspect 1)", () => {
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    clearRateLimit();
    await resetDatabase();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("encrypts and decrypts tenant payment gateway secrets with AES-256-GCM while supporting legacy base64", () => {
    const plain = "rzp_live_secret_998877";
    const encrypted = encryptSecret(plain);
    expect(encrypted.startsWith("enc:v1:")).toBe(true);
    expect(encrypted).not.toContain(plain);
    expect(decryptSecret(encrypted)).toBe(plain);

    // Tampered ciphertext fails integrity tag verification
    const broken = `${encrypted.slice(0, -4)}zzzz`;
    expect(() => decryptSecret(broken)).toThrow();

    // Legacy base64 still decodes transparently for zero-downtime secret rotation
    const legacyB64 = Buffer.from("legacy_webhook_secret", "utf8").toString("base64");
    expect(decryptSecret(legacyB64)).toBe("legacy_webhook_secret");
  });

  it("strips plaintext secrets and stores AES-256-GCM encrypted secrets when saving Student App payment settings", async () => {
    const res = await studentAppSettingsPatch(
      new Request("http://localhost:3000/api/settings/student-app", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          paymentGateway: {
            enabled: true,
            provider: "RAZORPAY",
            keyId: "rzp_test_123",
            keySecret: "super_secret_key_val",
            webhookSecret: "whsec_tenant_xyz_99",
          },
        }),
      })
    );
    expect(res.status).toBe(200);

    const db = await getDatabase();
    const saved = getStudentAppSettings(db, "tenant-apex");
    const gwRaw = saved.paymentGateway as Record<string, unknown>;
    expect(gwRaw.keySecret).toBeUndefined();
    expect(gwRaw.webhookSecret).toBeUndefined();
    expect(String(gwRaw.keySecretEnc || "")).toMatch(/^enc:v1:/);
    expect(String(gwRaw.webhookSecretEnc || "")).toMatch(/^enc:v1:/);
    expect(decryptSecret(String(gwRaw.webhookSecretEnc))).toBe("whsec_tenant_xyz_99");

    // Verify online webhook validates HMAC against the encrypted tenant secret
    const activeStudent = db.students.find(
      (s) => (s.tenantId || "tenant-apex") === "tenant-apex" && s.activeMembership
    )!;
    const payload = JSON.stringify({
      event: "payment.captured",
      tenantId: "tenant-apex",
      studentId: activeStudent.id,
      paymentId: "pay_gw_sec_1",
      amountPaise: 50000,
      method: "UPI",
    });
    const badSigRes = await onlineWebhookPost(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": "bad_sig",
        },
        body: payload,
      })
    );
    expect(badSigRes.status).toBe(401);

    const goodSig = signGatewayWebhookPayload(payload, "whsec_tenant_xyz_99");
    const goodSigRes = await onlineWebhookPost(
      new Request("http://localhost:3000/api/payments/online/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": goodSig,
        },
        body: payload,
      })
    );
    expect(goodSigRes.status).toBe(201);
  });

  it("blocks cross-site cookie-authenticated mutations in middleware while allowing same-origin, Capacitor, and signed webhooks/cron", async () => {
    const token = signSessionToken({
      userId: "usr-apex-owner",
      tenantId: "tenant-apex",
      role: "LIBRARY_OWNER",
      userName: "Anuraj",
    });
    const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;

    // Cross-site Origin blocked with 403
    const crossSiteRes = await evaluateMiddlewareAuth(
      new Request("https://studyspace-os-final.vercel.app/api/admissions", {
        method: "POST",
        headers: {
          cookie,
          origin: "https://evil-attacker.example",
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(crossSiteRes.status).toBe(403);

    // Sandbox/null Origin blocked with 403
    const nullOriginRes = await evaluateMiddlewareAuth(
      new Request("https://studyspace-os-final.vercel.app/api/admissions", {
        method: "POST",
        headers: {
          cookie,
          origin: "null",
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(nullOriginRes.status).toBe(403);

    // Sec-Fetch-Site: cross-site without Origin blocked with 403
    const secFetchRes = await evaluateMiddlewareAuth(
      new Request("https://studyspace-os-final.vercel.app/api/admissions", {
        method: "POST",
        headers: {
          cookie,
          "sec-fetch-site": "cross-site",
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(secFetchRes.status).toBe(403);

    // Same-origin passes
    const sameOriginRes = await evaluateMiddlewareAuth(
      new Request("https://studyspace-os-final.vercel.app/api/admissions", {
        method: "POST",
        headers: {
          cookie,
          origin: "https://studyspace-os-final.vercel.app",
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(sameOriginRes.status).toBe(200);

    // Capacitor WebView origin passes
    const capRes = await evaluateMiddlewareAuth(
      new Request("https://studyspace-os-final.vercel.app/api/admissions", {
        method: "POST",
        headers: {
          cookie,
          origin: "capacitor://localhost",
        },
      }),
      { nodeEnv: "production", enforceAuth: true }
    );
    expect(capRes.status).toBe(200);

    // Cron & Webhooks pass through middleware (route handler verifies signature/secret)
    for (const path of [
      "/api/cron/lifecycle",
      "/api/payments/online/webhook",
      "/api/door-access/webhook",
    ]) {
      const publicHookRes = await evaluateMiddlewareAuth(
        new Request(`https://studyspace-os-final.vercel.app${path}`, {
          method: "POST",
        }),
        { nodeEnv: "production", enforceAuth: true }
      );
      expect(publicHookRes.status).toBe(200);
    }
  });

  it("fails closed on /api/door-access/webhook when secret is missing in production or invalid", async () => {
    const db = await getDatabase();
    const active = db.students.find((s) => s.activeMembership)!;
    const fullShift = db.shifts.find(
      (sh) => (sh.tenantId || "tenant-apex") === (active.tenantId || "tenant-apex") && sh.code === "FULL"
    );
    active.activeMembership!.endDate = "2099-12-31";
    if (fullShift) {
      active.activeMembership!.shiftId = fullShift.id;
      active.activeMembership!.shiftName = fullShift.name;
    }
    await saveDatabase(db);

    const payload = JSON.stringify({
      tenantId: active.tenantId || "tenant-apex",
      studentCode: active.studentCode,
    });

    // Missing secret in production -> 503 fail-closed
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.DOOR_ACCESS_WEBHOOK_SECRET;
    const unconfiguredProd = await doorWebhookPost(
      new Request("http://localhost:3000/api/door-access/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      })
    );
    expect(unconfiguredProd.status).toBe(503);

    // Configured secret with wrong/missing header -> 401
    process.env.DOOR_ACCESS_WEBHOOK_SECRET = "door_secret_test_123";
    const missingSig = await doorWebhookPost(
      new Request("http://localhost:3000/api/door-access/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      })
    );
    expect(missingSig.status).toBe(401);

    // Valid HMAC-SHA256 signature -> 200
    const hmac = crypto
      .createHmac("sha256", "door_secret_test_123")
      .update(payload)
      .digest("hex");
    const validSigRes = await doorWebhookPost(
      new Request("http://localhost:3000/api/door-access/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-door-signature": `sha256=${hmac}`,
        },
        body: payload,
      })
    );
    expect(validSigRes.status).toBe(200);
    const json = (await validSigRes.json()) as { granted: boolean };
    expect(json.granted).toBe(true);
  });

  it("rate-limits activation link brute forcing and public seat holds with HTTP 429", async () => {
    for (let i = 0; i < 30; i++) {
      const r = await activateGet(
        new Request("http://localhost:3000/api/student/auth/activate?token=bad_tok", {
          headers: { "x-forwarded-for": "198.51.100.77" },
        })
      );
      expect(r.status).not.toBe(429);
    }
    const blockedActivate = await activateGet(
      new Request("http://localhost:3000/api/student/auth/activate?token=bad_tok", {
        headers: { "x-forwarded-for": "198.51.100.77" },
      })
    );
    expect(blockedActivate.status).toBe(429);

    for (let i = 0; i < 25; i++) {
      const r = await joinHoldPost(
        new Request("http://localhost:3000/api/join/APX-01/hold", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "198.51.100.88",
          },
          body: JSON.stringify({}),
        }),
        { params: Promise.resolve({ branchCode: "APX-01" }) }
      );
      expect(r.status).not.toBe(429);
    }
    const blockedHold = await joinHoldPost(
      new Request("http://localhost:3000/api/join/APX-01/hold", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "198.51.100.88",
        },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ branchCode: "APX-01" }) }
    );
    expect(blockedHold.status).toBe(429);
  });

  it("configures defensive HTTP security headers on all routes", async () => {
    const headerRules = await nextConfig.headers!();
    expect(headerRules.length).toBeGreaterThan(0);
    const map = new Map(headerRules[0].headers.map((h) => [h.key, h.value]));
    expect(map.get("X-Content-Type-Options")).toBe("nosniff");
    expect(map.get("X-Frame-Options")).toBe("DENY");
    expect(map.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(map.get("Permissions-Policy")).toContain("camera=(self)");
    expect(map.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
});
