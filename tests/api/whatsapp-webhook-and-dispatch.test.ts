import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  buildMetaTemplatePayload,
  dispatchOtpWithChannelFallback,
  getMessagingReadinessStatus,
  signMetaWebhookPayload,
  verifyMetaWebhookSignature,
} from "@/lib/providers/messaging";
import {
  GET as whatsappWebhookGet,
  POST as whatsappWebhookPost,
} from "@/app/api/whatsapp/webhook/route";
import { POST as remindersPost } from "@/app/api/reminders/route";
import {
  GET as messagingGet,
  POST as messagingPost,
} from "@/app/api/messaging/dispatch/route";

describe("Meta WhatsApp Cloud API, SMS Fallback & Webhook Integration", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(async () => {
    await resetDatabase();
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1029384756";
    process.env.WHATSAPP_API_TOKEN = "meta_permanent_sys_token";
    process.env.META_APP_SECRET = "meta_app_secret_test_key";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "studyspace_verify_token_123";
    process.env.MSG91_AUTH_KEY = "msg91_auth_key_test";
    process.env.MSG91_OTP_TEMPLATE_ID = "msg91_otp_tpl_1";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("builds Meta Authentication & Utility template payloads and reports non-secret readiness", () => {
    const status = getMessagingReadinessStatus();
    expect(status.provider).toBe("META_CLOUD_API");
    expect(status.senderMode).toBe("PLATFORM_WABA");
    expect(status.whatsappConfigured).toBe(true);
    expect(status.smsFallbackConfigured).toBe(true);
    expect(status.webhookVerificationConfigured).toBe(true);

    const otpPayload = buildMetaTemplatePayload({
      phone: "9876543210",
      channel: "WHATSAPP",
      template: "OTP_LOGIN",
      params: { code: "482910", library: "Apex Library" },
      locale: "en",
      bodyText: "Code 482910",
    });
    expect(otpPayload.to).toBe("919876543210");
    expect(otpPayload.template.name).toBe("otp_login");
    expect(otpPayload.template.components).toHaveLength(2);
    expect(otpPayload.template.components[1]).toEqual({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: "482910" }],
    });

    const receiptPayload = buildMetaTemplatePayload({
      phone: "09876543210",
      channel: "WHATSAPP",
      template: "PAYMENT_RECEIPT",
      params: { library: "Apex Library", amount: "₹1,200.00", receiptNo: "APX-0012" },
      locale: "hi",
      bodyText: "Receipt",
    });
    expect(receiptPayload.to).toBe("919876543210");
    expect(receiptPayload.template.language.code).toBe("hi");
    expect(receiptPayload.template.components[0]).toEqual({
      type: "body",
      parameters: [
        { type: "text", text: "Apex Library" },
        { type: "text", text: "₹1,200.00" },
        { type: "text", text: "APX-0012" },
      ],
    });
  });

  it("falls back automatically to MSG91 SMS OTP when Meta WhatsApp fails", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("graph.facebook.com")) {
        return new Response(JSON.stringify({ error: { message: "Meta rate limit" } }), {
          status: 429,
        });
      }
      if (url.includes("control.msg91.com")) {
        return new Response(JSON.stringify({ type: "success", request_id: "msg91_req_99" }), {
          status: 200,
        });
      }
      return new Response("Not Found", { status: 404 });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await dispatchOtpWithChannelFallback({
      phone: "9876543210",
      code: "739201",
      preferredChannel: "WHATSAPP",
      allowedChannels: ["WHATSAPP", "SMS"],
      libraryName: "Apex Library",
      locale: "en",
    });

    expect(result.ok).toBe(true);
    expect(result.channelUsed).toBe("SMS");
    expect(result.provider).toBe("msg91-sms");
    expect(result.providerId).toBe("msg91_req_99");
  });

  it("verifies Meta GET challenge, validates x-hub-signature-256, updates NotificationLog statuses, and records STOP opt-out", async () => {
    // 1. GET webhook challenge check
    const badChallengeRes = await whatsappWebhookGet(
      new Request(
        "https://app.studyspace.in/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=CHAL99"
      )
    );
    expect(badChallengeRes.status).toBe(403);

    const goodChallengeRes = await whatsappWebhookGet(
      new Request(
        "https://app.studyspace.in/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=studyspace_verify_token_123&hub.challenge=CHAL99"
      )
    );
    expect(goodChallengeRes.status).toBe(200);
    expect(await goodChallengeRes.text()).toBe("CHAL99");

    // 2. Seed NotificationLog with Meta wamid
    const db = await getDatabase();
    const targetStudent = db.students.find((s) => (s.tenantId || "tenant-apex") === "tenant-apex")!;
    db.notificationLogs = [
      {
        id: "nlog-wa-1",
        tenantId: "tenant-apex",
        studentId: targetStudent.id,
        recipientPhoneMasked: "******0000",
        event: "DUES_REMINDER",
        channel: "WHATSAPP",
        locale: "en",
        template: "DUES_REMINDER",
        title: "DUES Reminder",
        body: "Dues due",
        status: "SENT",
        isServiceEvent: true,
        providerId: "wamid.HBgMOTE5ODc2NTQzMjEwAA==",
        sentAt: new Date().toISOString(),
      },
    ];
    await saveDatabase(db);

    const webhookBody = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  {
                    id: "wamid.HBgMOTE5ODc2NTQzMjEwAA==",
                    status: "delivered",
                  },
                ],
                messages: [
                  {
                    id: "wamid.inbound1",
                    from: `91${targetStudent.phone.replace(/\D/g, "").slice(-10)}`,
                    type: "text",
                    text: { body: "STOP" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    // Reject forged signature
    expect(verifyMetaWebhookSignature({ rawBody: webhookBody, signatureHeader: "sha256=bad" })).toBe(false);
    const badSigRes = await whatsappWebhookPost(
      new Request("https://app.studyspace.in/api/whatsapp/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": "sha256=000000",
        },
        body: webhookBody,
      })
    );
    expect(badSigRes.status).toBe(401);

    // Accept valid HMAC-SHA256 signature
    const validSig = signMetaWebhookPayload({
      rawBody: webhookBody,
      appSecret: "meta_app_secret_test_key",
    });
    const okRes = await whatsappWebhookPost(
      new Request("https://app.studyspace.in/api/whatsapp/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": validSig,
        },
        body: webhookBody,
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      updatedStatuses: number;
      optOutsProcessed: number;
    };
    expect(okJson.updatedStatuses).toBe(1);
    expect(okJson.optOutsProcessed).toBeGreaterThanOrEqual(1);

    const dbAfter = await getDatabase();
    const updatedLog = dbAfter.notificationLogs?.find((l) => l.id === "nlog-wa-1");
    expect(updatedLog?.status).toBe("DELIVERED");
    expect(
      (dbAfter.consentRecords ?? []).some(
        (c) =>
          c.studentId === targetStudent.id &&
          c.purpose === "WHATSAPP_SERVICE" &&
          Boolean(c.withdrawnAt)
      )
    ).toBe(true);
  });

  it("dispatches real Meta Cloud API calls from /api/reminders and /api/messaging/dispatch and saves wamid", async () => {
    let sentCount = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("graph.facebook.com")) {
        sentCount++;
        return new Response(
          JSON.stringify({ messages: [{ id: `wamid.live_${sentCount}` }] }),
          { status: 200 }
        );
      }
      return new Response("Not Found", { status: 404 });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const db = await getDatabase();
    const student = db.students.find((s) => (s.tenantId || "tenant-apex") === "tenant-apex")!;

    const remRes = await remindersPost(
      new Request("http://localhost:3000/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({
          entries: [
            {
              studentId: student.id,
              studentName: student.fullName,
              kind: "DUES",
              locale: "en",
            },
          ],
        }),
      })
    );
    expect(remRes.status).toBe(200);
    const remJson = (await remRes.json()) as {
      logs: Array<{ providerId?: string }>;
    };
    expect(remJson.logs[0]?.providerId).toBe("wamid.live_1");

    const msgGetRes = await messagingGet(
      new Request("http://localhost:3000/api/messaging/dispatch", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(msgGetRes.status).toBe(200);
    const msgGetJson = (await msgGetRes.json()) as {
      gateway: { whatsappConfigured: boolean; smsFallbackConfigured: boolean };
    };
    expect(msgGetJson.gateway.whatsappConfigured).toBe(true);
    expect(msgGetJson.gateway.smsFallbackConfigured).toBe(true);

    const msgPostRes = await messagingPost(
      new Request("http://localhost:3000/api/messaging/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({
          action: "DISPATCH",
          studentIds: [student.id],
          channel: "WHATSAPP_API",
          templateKey: "DUES_REMINDER",
        }),
      })
    );
    expect(msgPostRes.status).toBe(200);
    const msgPostJson = (await msgPostRes.json()) as {
      providerIds: string[];
      costPaise: number;
    };
    expect(msgPostJson.providerIds).toContain("wamid.live_2");
    expect(msgPostJson.costPaise).toBe(100);
  });
});
