import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { getStudentAppSettings, upsertStudentAppSettings } from "@/lib/domain/tenant-meta";
import { encryptSecret } from "@/lib/security/secret-box";
import type { StudentAppSettings } from "@/types";

function sanitizeSettingsForStaff(s: StudentAppSettings) {
  return {
    ...s,
    paymentGateway: {
      enabled: s.paymentGateway.enabled,
      provider: s.paymentGateway.provider,
      keyId: s.paymentGateway.keyId || "",
      hasKeySecret: Boolean(s.paymentGateway.keySecretEnc),
      hasWebhookSecret: Boolean(s.paymentGateway.webhookSecretEnc),
      upiId: s.paymentGateway.upiId || "",
      upiQrDirectEnabled: s.paymentGateway.upiQrDirectEnabled,
      allowPartPayment: s.paymentGateway.allowPartPayment,
      highValueStepUpPaise: s.paymentGateway.highValueStepUpPaise,
      allowCouponStacking: s.paymentGateway.allowCouponStacking,
    },
  };
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  if (
    !contextHasPermission(sec, "STUDENT_APP_SETTINGS") &&
    !contextHasPermission(sec, "SETTINGS_MODIFY") &&
    !contextHasPermission(sec, "STUDENT_APP_VIEW")
  ) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  const db = await getDatabase({ readonly: true });
  const settings = getStudentAppSettings(db, sec.tenantId);

  // Adoption metrics for dashboard / settings overview (Section 8.4 — aggregate counts only)
  const tenantStudents = db.students.filter(
    (st) => (st.tenantId || "tenant-apex") === sec.tenantId && st.status !== "EXITED" && st.status !== "INACTIVE"
  );
  const activatedCount = tenantStudents.filter((st) => Boolean(st.lastActivatedAt)).length;
  const sevenDaysAgoMs = Date.now() - 7 * 86_400_000;
  const signedIn7dCount = tenantStudents.filter(
    (st) => st.lastSignedInAt && Date.parse(st.lastSignedInAt) >= sevenDaysAgoMs
  ).length;
  const pendingRequestsCount = (db.studentRequests || []).filter(
    (r) => r.tenantId === sec.tenantId && (r.status === "SENT" || r.status === "SEEN")
  ).length;

  return NextResponse.json({
    success: true,
    settings: sanitizeSettingsForStaff(settings),
    adoption: {
      totalStudents: tenantStudents.length,
      activatedCount,
      signedIn7dCount,
      notActivatedCount: Math.max(0, tenantStudents.length - activatedCount),
      pendingRequestsCount,
    },
  });
}

export async function PATCH(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "STUDENT_APP_SETTINGS");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;
    const body = (await request.json().catch(() => null)) as
      | (Partial<StudentAppSettings> & {
          paymentGateway?: Partial<StudentAppSettings["paymentGateway"]> & {
            keySecret?: string;
            webhookSecret?: string;
          };
        })
      | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Invalid payload." }, { status: 400 });
    }

    const db = await getDatabase();
    const existing = getStudentAppSettings(db, sec.tenantId);

    const patch: Partial<StudentAppSettings> = {
      ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
      ...(body.disabledMessage !== undefined
        ? { disabledMessage: String(body.disabledMessage).slice(0, 240) }
        : {}),
      ...(Array.isArray(body.allowedOtpChannels)
        ? {
            allowedOtpChannels: body.allowedOtpChannels.filter(
              (c): c is "WHATSAPP" | "SMS" => c === "WHATSAPP" || c === "SMS"
            ),
          }
        : {}),
      ...(typeof body.maxDevicesPerStudent === "number"
        ? { maxDevicesPerStudent: Math.min(5, Math.max(1, Math.round(body.maxDevicesPerStudent))) }
        : {}),
      ...(typeof body.sessionDaysRemembered === "number"
        ? { sessionDaysRemembered: Math.min(90, Math.max(1, Math.round(body.sessionDaysRemembered))) }
        : {}),
      ...(typeof body.requirePinOrPasskey === "boolean"
        ? { requirePinOrPasskey: body.requirePinOrPasskey }
        : {}),
      ...(body.qrCheckInMode === "LIVE_SCREEN" ||
      body.qrCheckInMode === "STATIC_POSTER" ||
      body.qrCheckInMode === "BOTH"
        ? { qrCheckInMode: body.qrCheckInMode }
        : {}),
      ...(body.secondCheckMode === "NONE" ||
      body.secondCheckMode === "WIFI" ||
      body.secondCheckMode === "LOCATION" ||
      body.secondCheckMode === "STAFF_CONFIRM"
        ? { secondCheckMode: body.secondCheckMode }
        : {}),
      ...(Array.isArray(body.allowedWifiSsids)
        ? { allowedWifiSsids: body.allowedWifiSsids.map((s) => String(s).trim()).filter(Boolean) }
        : {}),
      ...(body.branchLatLng &&
      typeof body.branchLatLng.lat === "number" &&
      typeof body.branchLatLng.lng === "number"
        ? { branchLatLng: { lat: body.branchLatLng.lat, lng: body.branchLatLng.lng } }
        : {}),
      ...(typeof body.geofenceRadiusMeters === "number"
        ? { geofenceRadiusMeters: Math.min(1000, Math.max(50, Math.round(body.geofenceRadiusMeters))) }
        : {}),
      ...(typeof body.autoCheckoutGraceMinutes === "number"
        ? { autoCheckoutGraceMinutes: Math.min(120, Math.max(0, Math.round(body.autoCheckoutGraceMinutes))) }
        : {}),
      ...(typeof body.requestSlaHours === "number"
        ? { requestSlaHours: Math.min(168, Math.max(1, Math.round(body.requestSlaHours))) }
        : {}),
      ...(body.features ? { features: { ...existing.features, ...body.features } } : {}),
      ...(body.approvalRules
        ? { approvalRules: { ...existing.approvalRules, ...body.approvalRules } }
        : {}),
      ...(body.quietHours ? { quietHours: { ...existing.quietHours, ...body.quietHours } } : {}),
      ...(body.branding ? { branding: { ...existing.branding, ...body.branding } } : {}),
      ...(body.languages ? { languages: { ...existing.languages, ...body.languages } } : {}),
      ...(body.retention
        ? {
            retention: {
              ...existing.retention,
              ...body.retention,
              idDocDeleteAfterDays: Math.min(
                365,
                Math.max(30, Math.round(body.retention.idDocDeleteAfterDays ?? existing.retention.idDocDeleteAfterDays))
              ),
            },
          }
        : {}),
      ...(body.paymentGateway
        ? (() => {
            const {
              keySecret: rawKeySecret,
              webhookSecret: rawWebhookSecret,
              ...safeGatewayPatch
            } = body.paymentGateway;
            return {
              paymentGateway: {
                ...existing.paymentGateway,
                ...safeGatewayPatch,
                keySecretEnc:
                  rawKeySecret && rawKeySecret.trim()
                    ? encryptSecret(rawKeySecret)
                    : existing.paymentGateway.keySecretEnc,
                webhookSecretEnc:
                  rawWebhookSecret && rawWebhookSecret.trim()
                    ? encryptSecret(rawWebhookSecret)
                    : existing.paymentGateway.webhookSecretEnc,
              },
            };
          })()
        : {}),
    };

    const updated = upsertStudentAppSettings(db, sec.tenantId, patch);
    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "STUDENT_APP_SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: sec.tenantId,
      details: `Updated Student App settings (enabled=${updated.enabled}, qrMode=${updated.qrCheckInMode}, secondCheck=${updated.secondCheckMode})`,
    });
    await saveDatabase(db);

    return NextResponse.json({ success: true, settings: sanitizeSettingsForStaff(updated) });
  });
}
