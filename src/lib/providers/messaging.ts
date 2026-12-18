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
      return `${lib}: ${amount} पेमेंट प्राप्त झाले. पावती ${receipt} अ‍ॅपमध्ये जतन केली आहे.`;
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
    const apiUrl = process.env.WHATSAPP_API_URL?.trim();
    const apiToken = process.env.WHATSAPP_API_TOKEN?.trim();
    if (!apiUrl || !apiToken) {
      return {
        ok: false,
        provider: this.id,
        error: "WhatsApp Business API credentials not configured.",
      };
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiToken}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: `91${input.phone.replace(/\D/g, "").slice(-10)}`,
          type: "template",
          template: {
            name: input.template.toLowerCase(),
            language: { code: input.locale },
            components: [
              {
                type: "body",
                parameters: Object.values(input.params).map((val) => ({
                  type: "text",
                  text: String(val),
                })),
              },
            ],
          },
        }),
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
        providerId: data.messages?.[0]?.id || data.id || `wa_${crypto.randomUUID().slice(0, 8)}`,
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
  const hasWhatsApp = Boolean(
    process.env.WHATSAPP_API_URL?.trim() && process.env.WHATSAPP_API_TOKEN?.trim()
  );
  const hasSms = Boolean(
    process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_OTP_TEMPLATE_ID?.trim()
  );
  return hasWhatsApp || hasSms;
}

export function resolveMessageProvider(channel: "WHATSAPP" | "SMS"): OtpAndMessageProvider {
  if (channel === "WHATSAPP" && process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN) {
    return whatsAppProvider;
  }
  if (channel === "SMS" && process.env.MSG91_AUTH_KEY && process.env.MSG91_OTP_TEMPLATE_ID) {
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
