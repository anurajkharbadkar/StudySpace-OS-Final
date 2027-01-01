import crypto from "crypto";
import type { NotificationLog, OtpChannel } from "@/types";

export interface SendOtpInput {
  phone: string; // 10-digit Indian mobile
  code: string;
  channel: OtpChannel;
  libraryName?: string;
  locale?: "en" | "hi" | "mr";
}

export interface SendMessageInput {
  phone: string;
  channel: "WHATSAPP" | "SMS";
  template: string;
  params: Record<string, string>;
  locale: "en" | "hi" | "mr";
  bodyText: string;
}

export interface ProviderDeliveryResult {
  ok: boolean;
  provider: string;
  providerId?: string;
  error?: string;
  simulated?: boolean;
}

export interface OtpAndMessageProvider {
  readonly id: string;
  sendOtp(input: SendOtpInput): Promise<ProviderDeliveryResult>;
  sendTemplateMessage(input: SendMessageInput): Promise<ProviderDeliveryResult>;
}

export interface MessagingReadinessStatus {
  provider: "META_CLOUD_API";
  senderMode: "PLATFORM_WABA";
  whatsappConfigured: boolean;
  smsFallbackConfigured: boolean;
  webhookVerificationConfigured: boolean;
}

const DEFAULT_META_GRAPH_VERSION = "v21.0";

/**
 * Resolves the Meta WhatsApp Cloud API messages URL from explicit `WHATSAPP_API_URL`
 * or `WHATSAPP_PHONE_NUMBER_ID` + `WHATSAPP_GRAPH_VERSION`.
 */
export function resolveWhatsAppEndpointUrl(): string {
  const direct = process.env.WHATSAPP_API_URL?.trim();
  if (direct) return direct;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (phoneNumberId) {
    const version = (process.env.WHATSAPP_GRAPH_VERSION || DEFAULT_META_GRAPH_VERSION).trim();
    return `https://graph.facebook.com/${version}/${encodeURIComponent(phoneNumberId)}/messages`;
  }
  return "";
}

/**
 * Returns non-secret readiness flags for WhatsApp Cloud API, MSG91 SMS fallback, and webhook security.
 */
export function getMessagingReadinessStatus(): MessagingReadinessStatus {
  const whatsappConfigured = Boolean(
    resolveWhatsAppEndpointUrl() && process.env.WHATSAPP_API_TOKEN?.trim()
  );
  const smsFallbackConfigured = Boolean(
    process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_OTP_TEMPLATE_ID?.trim()
  );
  const webhookVerificationConfigured = Boolean(
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() &&
      process.env.META_APP_SECRET?.trim()
  );

  return {
    provider: "META_CLOUD_API",
    senderMode: "PLATFORM_WABA",
    whatsappConfigured,
    smsFallbackConfigured,
    webhookVerificationConfigured,
  };
}

/**
 * Normalizes a phone number into Meta Cloud API `to` digits (`91<10-digit>` for India).
 */
export function normalizeMetaWhatsAppRecipient(phone: string): string | null {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15 && !digits.startsWith("0")) return digits;
  return null;
}

/**
 * Builds deterministic Meta Graph API template payloads for StudySpace OS Platform Sender WABA.
 * - `OTP_LOGIN`: Meta Authentication template format (body code + URL copy-code button parameter).
 * - Utility templates: ordered parameters starting with Platform Sender library identifier when applicable.
 */
export function buildMetaTemplatePayload(input: SendMessageInput): {
  messaging_product: "whatsapp";
  recipient_type: "individual";
  to: string;
  type: "template";
  template: {
    name: string;
    language: { code: string };
    components: Array<Record<string, unknown>>;
  };
} {
  const to =
    normalizeMetaWhatsAppRecipient(input.phone) ||
    `91${input.phone.replace(/\D/g, "").slice(-10)}`;
  const normalizedTemplate = input.template.trim().toUpperCase();
  const templateName = normalizedTemplate.toLowerCase();

  if (normalizedTemplate === "OTP_LOGIN") {
    const code = String(input.params.code || "000000");
    return {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: input.locale || "en" },
        components: [
          {
            type: "body",
            parameters: [{ type: "text", text: code }],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: code }],
          },
        ],
      },
    };
  }

  let orderedValues: string[];
  if (normalizedTemplate === "PAYMENT_RECEIPT") {
    orderedValues = [
      input.params.library || "StudySpace Library",
      input.params.amount || "₹0",
      input.params.receiptNo || "",
    ];
  } else if (normalizedTemplate === "PASS_EXPIRING") {
    orderedValues = [
      input.params.library || "StudySpace Library",
      input.params.endDate || "",
      input.params.daysLeft || "0",
    ];
  } else if (normalizedTemplate === "DUES_REMINDER") {
    orderedValues = [
      input.params.library || "StudySpace Library",
      input.params.amount || "₹0",
      input.params.seat || input.params.dueDate || "desk",
    ];
  } else if (normalizedTemplate === "OVERSTAY_ALERT") {
    orderedValues = [
      input.params.library || "StudySpace Library",
      input.params.shiftName || "Shift",
      input.params.overstayMinutes || "0",
    ];
  } else if (normalizedTemplate === "GENERAL_REMINDER") {
    orderedValues = [
      input.params.library || "StudySpace Library",
      input.params.body || input.bodyText || "Notice from your library",
    ];
  } else {
    const vals = Object.values(input.params).filter((v) => String(v).trim() !== "");
    orderedValues = vals.length > 0 ? vals.map(String) : [input.bodyText || "Notice"];
  }

  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: input.locale || "en" },
      components: [
        {
          type: "body",
          parameters: orderedValues.map((val) => ({
            type: "text",
            text: String(val),
          })),
        },
      ],
    },
  };
}

/**
 * Signs raw Meta webhook JSON with `sha256=<hex>` using `META_APP_SECRET` (for verification & tests).
 */
export function signMetaWebhookPayload(params: {
  rawBody: string;
  appSecret: string;
}): string {
  const digest = crypto
    .createHmac("sha256", params.appSecret)
    .update(params.rawBody, "utf8")
    .digest("hex");
  return `sha256=${digest}`;
}

/**
 * Verifies Meta Graph API `x-hub-signature-256` header using constant-time comparison.
 */
export function verifyMetaWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null | undefined;
  appSecret?: string;
}): boolean {
  const secret = (params.appSecret ?? process.env.META_APP_SECRET ?? "").trim();
  const header = (params.signatureHeader ?? "").trim();
  if (!secret || !header.startsWith("sha256=")) {
    return false;
  }

  const expected = signMetaWebhookPayload({ rawBody: params.rawBody, appSecret: secret });
  const a = Buffer.from(header, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Approved multi-language notification & OTP text templates (English / Hindi / Marathi).
 */
export function renderNotificationTemplateText(params: {
  template: string;
  locale: "en" | "hi" | "mr";
  fields: Record<string, string>;
}): string {
  const { template, locale, fields } = params;
  const lib = fields.library || "StudySpace Library";

  if (template === "OTP_LOGIN") {
    const code = fields.code || "000000";
    if (locale === "hi") {
      return `${lib}: आपका लॉगिन OTP ${code} है (5 मिनट के लिए मान्य)। इसे किसी से साझा न करें।`;
    }
    if (locale === "mr") {
      return `${lib}: तुमचा लॉगिन OTP ${code} आहे (5 मिनिटांसाठी वैध). कोणाशीही शेअर करू नका.`;
    }
    return `${lib}: Your login code is ${code}. Valid for 5 minutes. Do not share it.`;
  }

  if (template === "PASS_EXPIRING") {
    const days = fields.daysLeft || "0";
    const endDate = fields.endDate || "";
    if (locale === "hi") {
      return `${lib}: आपका पास ${endDate} को समाप्त होगा (${days} दिन शेष)। ऐप से नवीनीकरण करें।`;
    }
    if (locale === "mr") {
      return `${lib}: तुमचा पास ${endDate} रोजी संपेल (${days} दिवस बाकी). अ‍ॅपवरून नूतनीकरण करा.`;
    }
    return `${lib}: Your pass ends on ${endDate} (${days} days left). Renew from the Student App.`;
  }

  if (template === "PAYMENT_RECEIPT") {
    const amount = fields.amount || "₹0";
    const receipt = fields.receiptNo || "";
    if (locale === "hi") {
      return `${lib}: ${amount} का भुगतान प्राप्त हुआ। रसीद ${receipt} ऐप में सहेजी गई है।`;
    }
    if (locale === "mr") {
      return `${lib}: ${amount} पेमेंट प्राप्त झाले. पावती ${receipt} अ‍ॅपमध्ये जतन केली आहे।`;
    }
    return `${lib}: Payment of ${amount} received. Receipt ${receipt} is saved in your app.`;
  }

  return fields.body || `${lib}: ${template}`;
}

class WhatsAppBusinessProvider implements OtpAndMessageProvider {
  readonly id = "whatsapp-cloud";

  async sendOtp(input: SendOtpInput): Promise<ProviderDeliveryResult> {
    return this.sendTemplateMessage({
      phone: input.phone,
      channel: "WHATSAPP",
      template: "OTP_LOGIN",
      params: {
        code: input.code,
        library: input.libraryName || "StudySpace Library",
      },
      locale: input.locale || "en",
      bodyText: renderNotificationTemplateText({
        template: "OTP_LOGIN",
        locale: input.locale || "en",
        fields: { code: input.code, library: input.libraryName || "StudySpace Library" },
      }),
    });
  }

  async sendTemplateMessage(input: SendMessageInput): Promise<ProviderDeliveryResult> {
    const apiUrl = resolveWhatsAppEndpointUrl();
    const apiToken = process.env.WHATSAPP_API_TOKEN?.trim();
    if (!apiUrl || !apiToken) {
      return {
        ok: false,
        provider: this.id,
        error: "WhatsApp Business Cloud API credentials not configured.",
      };
    }

    const payload = buildMetaTemplatePayload(input);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        id?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          ok: false,
          provider: this.id,
          error: data.error?.message || `HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        provider: this.id,
        providerId:
          data.messages?.[0]?.id || data.id || `wa_${crypto.randomUUID().slice(0, 8)}`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: this.id,
        error: err instanceof Error ? err.message : "WhatsApp delivery failed",
      };
    }
  }
}

class Msg91SmsProvider implements OtpAndMessageProvider {
  readonly id = "msg91-sms";

  async sendOtp(input: SendOtpInput): Promise<ProviderDeliveryResult> {
    return this.sendTemplateMessage({
      phone: input.phone,
      channel: "SMS",
      template: "OTP_LOGIN",
      params: {
        code: input.code,
        library: input.libraryName || "StudySpace Library",
      },
      locale: input.locale || "en",
      bodyText: renderNotificationTemplateText({
        template: "OTP_LOGIN",
        locale: input.locale || "en",
        fields: { code: input.code, library: input.libraryName || "StudySpace Library" },
      }),
    });
  }

  async sendTemplateMessage(input: SendMessageInput): Promise<ProviderDeliveryResult> {
    const authKey = process.env.MSG91_AUTH_KEY?.trim();
    const senderId = process.env.MSG91_SENDER_ID?.trim() || "STDYSP";
    const templateId =
      input.template === "OTP_LOGIN"
        ? process.env.MSG91_OTP_TEMPLATE_ID?.trim()
        : process.env.MSG91_SERVICE_TEMPLATE_ID?.trim();

    if (!authKey || !templateId) {
      return {
        ok: false,
        provider: this.id,
        error: "MSG91 DLT SMS credentials not configured.",
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authkey: authKey,
        },
        body: JSON.stringify({
          template_id: templateId,
          sender: senderId,
          short_url: "0",
          mobiles: `91${input.phone.replace(/\D/g, "").slice(-10)}`,
          ...input.params,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = (await res.json().catch(() => ({}))) as {
        type?: string;
        request_id?: string;
        message?: string;
      };
      if (!res.ok || data.type === "error") {
        return {
          ok: false,
          provider: this.id,
          error: data.message || `HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        provider: this.id,
        providerId: data.request_id || `sms_${crypto.randomUUID().slice(0, 8)}`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: this.id,
        error: err instanceof Error ? err.message : "SMS delivery failed",
      };
    }
  }
}

class OutboxFallbackProvider implements OtpAndMessageProvider {
  readonly id = "outbox-sandbox";

  async sendOtp(input: SendOtpInput): Promise<ProviderDeliveryResult> {
    return {
      ok: true,
      provider: this.id,
      providerId: `outbox_${input.channel.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`,
      simulated: true,
    };
  }

  async sendTemplateMessage(input: SendMessageInput): Promise<ProviderDeliveryResult> {
    return {
      ok: true,
      provider: this.id,
      providerId: `outbox_${input.channel.toLowerCase()}_${crypto.randomUUID().slice(0, 8)}`,
      simulated: true,
    };
  }
}

const whatsAppProvider = new WhatsAppBusinessProvider();
const smsProvider = new Msg91SmsProvider();
const outboxProvider = new OutboxFallbackProvider();

export function isLiveOtpConfigured(): boolean {
  if (process.env.NODE_ENV !== "production" || Boolean(process.env.VITEST)) {
    return true;
  }
  const status = getMessagingReadinessStatus();
  return status.whatsappConfigured || status.smsFallbackConfigured;
}

export function resolveMessageProvider(channel: "WHATSAPP" | "SMS"): OtpAndMessageProvider {
  if (channel === "WHATSAPP" && resolveWhatsAppEndpointUrl() && process.env.WHATSAPP_API_TOKEN?.trim()) {
    return whatsAppProvider;
  }
  if (channel === "SMS" && process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_OTP_TEMPLATE_ID?.trim()) {
    return smsProvider;
  }
  return outboxProvider;
}

export async function dispatchOtpWithChannelFallback(input: {
  phone: string;
  code: string;
  preferredChannel: OtpChannel;
  allowedChannels: OtpChannel[];
  libraryName?: string;
  locale?: "en" | "hi" | "mr";
}): Promise<ProviderDeliveryResult & { channelUsed: OtpChannel }> {
  const ordered: OtpChannel[] = input.allowedChannels.includes(input.preferredChannel)
    ? [input.preferredChannel, ...input.allowedChannels.filter((c) => c !== input.preferredChannel)]
    : input.allowedChannels.length > 0
      ? input.allowedChannels
      : ["WHATSAPP", "SMS"];

  let lastResult: ProviderDeliveryResult = {
    ok: false,
    provider: "none",
    error: "No OTP channel available.",
  };

  for (const ch of ordered) {
    const provider = resolveMessageProvider(ch);
    const res = await provider.sendOtp({
      phone: input.phone,
      code: input.code,
      channel: ch,
      libraryName: input.libraryName,
      locale: input.locale,
    });
    if (res.ok) {
      return { ...res, channelUsed: ch };
    }
    lastResult = res;
  }

  // In non-production or sandbox mode, always record clean outbox delivery instead of hard failure
  if (process.env.NODE_ENV !== "production" || process.env.VITEST) {
    const fallbackCh = ordered[0] || "WHATSAPP";
    const outbox = await outboxProvider.sendOtp({
      phone: input.phone,
      code: input.code,
      channel: fallbackCh,
      libraryName: input.libraryName,
      locale: input.locale,
    });
    return { ...outbox, channelUsed: fallbackCh };
  }

  return { ...lastResult, channelUsed: ordered[0] || "WHATSAPP" };
}

export function maskPhoneForLog(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `******${digits.slice(-4)}`;
}

export function buildNotificationLogEntry(params: {
  tenantId: string;
  studentId: string;
  phone: string;
  event: string;
  channel: NotificationLog["channel"];
  locale: "en" | "hi" | "mr";
  template: string;
  title: string;
  body: string;
  status: NotificationLog["status"];
  isServiceEvent?: boolean;
  providerId?: string;
  errorReason?: string;
}): NotificationLog {
  return {
    id: `nlog-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
    tenantId: params.tenantId,
    studentId: params.studentId,
    recipientPhoneMasked: maskPhoneForLog(params.phone),
    event: params.event,
    channel: params.channel,
    locale: params.locale,
    template: params.template,
    title: params.title,
    body: params.body,
    status: params.status,
    isServiceEvent: params.isServiceEvent,
    providerId: params.providerId,
    errorReason: params.errorReason,
    sentAt: new Date().toISOString(),
  };
}
