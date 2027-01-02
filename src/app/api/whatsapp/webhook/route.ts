import crypto from "crypto";
import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { verifyMetaWebhookSignature } from "@/lib/providers/messaging";
import type { ConsentRecord } from "@/types";

const OPT_OUT_KEYWORD_REGEX = /^(STOP|UNSUBSCRIBE|OPT\s*OUT)$/i;
const OPT_IN_KEYWORD_REGEX = /^(START|SUBSCRIBE|OPT\s*IN)$/i;

function timingSafeTokenMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Meta WhatsApp Cloud API webhook verification challenge (`hub.mode=subscribe`).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode") || "";
  const token = url.searchParams.get("hub.verify_token") || "";
  const challenge = url.searchParams.get("hub.challenge") || "";
  const expectedToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "").trim();

  if (!expectedToken) {
    return NextResponse.json(
      { success: false, error: "WhatsApp webhook verify token is not configured." },
      { status: 503 }
    );
  }

  if (mode === "subscribe" && timingSafeTokenMatch(token, expectedToken)) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json(
    { success: false, error: "Invalid WhatsApp webhook verification token." },
    { status: 403 }
  );
}

interface MetaWebhookBody {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        statuses?: Array<{
          id?: string;
          status?: string;
          timestamp?: string;
          recipient_id?: string;
          errors?: Array<{ code?: number; title?: string; message?: string }>;
        }>;
        messages?: Array<{
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
        }>;
      };
    }>;
  }>;
}

/**
 * Meta WhatsApp Cloud API delivery status & inbound opt-out webhook.
 * Always verifies `x-hub-signature-256` against `META_APP_SECRET`.
 */
export async function POST(request: Request) {
  return withRouteMutex(async () => {
    try {
      const appSecret = (process.env.META_APP_SECRET || "").trim();
      if (!appSecret) {
        return NextResponse.json(
          { success: false, error: "META_APP_SECRET is not configured." },
          { status: 503 }
        );
      }

      const rawBody = await request.text();
      const sigHeader = request.headers.get("x-hub-signature-256");
      if (!verifyMetaWebhookSignature({ rawBody, signatureHeader: sigHeader, appSecret })) {
        return NextResponse.json(
          { success: false, error: "Invalid Meta webhook signature." },
          { status: 401 }
        );
      }

      let payload: MetaWebhookBody;
      try {
        payload = JSON.parse(rawBody) as MetaWebhookBody;
      } catch {
        return NextResponse.json(
          { success: false, error: "Invalid webhook JSON body." },
          { status: 400 }
        );
      }

      const db = await getDatabase();
      if (!db.notificationLogs) db.notificationLogs = [];
      if (!db.consentRecords) db.consentRecords = [];

      let updatedStatuses = 0;
      let optOutsProcessed = 0;
      let optInsProcessed = 0;
      const nowIso = new Date().toISOString();

      for (const entry of payload.entry ?? []) {
        for (const change of entry.changes ?? []) {
          const val = change.value;
          if (!val) continue;

          // 1. Update delivery & read statuses on NotificationLog entries by Meta message wamid
          for (const st of val.statuses ?? []) {
            if (!st.id || !st.status) continue;
            const upper = st.status.toUpperCase();
            const matchedLogs = db.notificationLogs.filter(
              (l) => l.providerId === st.id
            );
            for (const log of matchedLogs) {
              if (upper === "READ") {
                if (log.status !== "DELIVERED" || !log.readAt) {
                  log.status = "DELIVERED";
                  log.readAt = nowIso;
                  updatedStatuses++;
                }
              } else if (upper === "DELIVERED") {
                if (log.status !== "DELIVERED") {
                  log.status = "DELIVERED";
                  updatedStatuses++;
                }
              } else if (upper === "FAILED") {
                const errText =
                  st.errors?.[0]?.message ||
                  st.errors?.[0]?.title ||
                  "Delivery failed by Meta Cloud API";
                log.status = "FAILED";
                log.errorReason = errText;
                updatedStatuses++;
              }
            }
          }

          // 2. Process inbound STOP / START keywords per DPDP compliance
          for (const msg of val.messages ?? []) {
            const textBody = (msg.text?.body || "").trim();
            const isOptOut = OPT_OUT_KEYWORD_REGEX.test(textBody);
            const isOptIn = OPT_IN_KEYWORD_REGEX.test(textBody);
            if ((!isOptOut && !isOptIn) || !msg.from) continue;

            const tail10 = msg.from.replace(/\D/g, "").slice(-10);
            if (tail10.length < 10) continue;

            const matchingStudents = db.students.filter(
              (s) => s.phone.replace(/\D/g, "").slice(-10) === tail10
            );

            for (const student of matchingStudents) {
              const tenantId = student.tenantId || "tenant-apex";
              if (isOptOut) {
                for (const purpose of ["WHATSAPP_SERVICE", "WHATSAPP_MARKETING"] as const) {
                  const record: ConsentRecord = {
                    id: `con-optout-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
                    tenantId,
                    studentId: student.id,
                    purpose,
                    noticeVersion: "v1.0",
                    givenBy: `${student.fullName} (WhatsApp Reply)`,
                    isGuardian: false,
                    givenAt: nowIso,
                    withdrawnAt: nowIso,
                  };
                  db.consentRecords.unshift(record);
                }
                appendAuditLog(db, {
                  tenantId,
                  actorId: "meta-whatsapp-webhook",
                  actorName: "WhatsApp Webhook",
                  actorRole: "PLATFORM_ADMIN",
                  action: "SETTINGS_UPDATE",
                  entityType: "STUDENT",
                  entityId: student.id,
                  details: `Student replied "${textBody}" via WhatsApp; opted out of automated reminders.`,
                });
                optOutsProcessed++;
              } else if (isOptIn) {
                const record: ConsentRecord = {
                  id: `con-optin-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
                  tenantId,
                  studentId: student.id,
                  purpose: "WHATSAPP_SERVICE",
                  noticeVersion: "v1.0",
                  givenBy: `${student.fullName} (WhatsApp Reply)`,
                  isGuardian: false,
                  givenAt: nowIso,
                };
                db.consentRecords.unshift(record);
                appendAuditLog(db, {
                  tenantId,
                  actorId: "meta-whatsapp-webhook",
                  actorName: "WhatsApp Webhook",
                  actorRole: "PLATFORM_ADMIN",
                  action: "SETTINGS_UPDATE",
                  entityType: "STUDENT",
                  entityId: student.id,
                  details: `Student replied "${textBody}" via WhatsApp; opted back in to WhatsApp service reminders.`,
                });
                optInsProcessed++;
              }
            }
          }
        }
      }

      if (updatedStatuses > 0 || optOutsProcessed > 0 || optInsProcessed > 0) {
        await saveDatabase(db);
      }

      return NextResponse.json(
        {
          success: true,
          updatedStatuses,
          optOutsProcessed,
          optInsProcessed,
        },
        { status: 200 }
      );
    } catch (err) {
      console.error("POST /api/whatsapp/webhook error:", err);
      return NextResponse.json(
        { success: false, error: "WhatsApp webhook processing failed." },
        { status: 500 }
      );
    }
  });
}
