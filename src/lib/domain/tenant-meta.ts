import type { StudentAppSettings, StudySpaceDatabase } from "@/types";

export interface HoldAbuseCounter {
  dateIst: string;
  count: number;
  abandonedCount: number;
  blockedUntil?: string;
}

export interface TenantExtensionMeta {
  seatHolds?: import("./seat-holds").SeatHoldRecord[];
  holdAbuseCounters?: Record<string, HoldAbuseCounter>;
  coupons?: import("./coupons").PromoCoupon[];
  periodLockDate?: string; // YYYY-MM-DD
  settlements?: Array<{
    id: string;
    date: string;
    method: "UPI" | "CARD" | "BANK_TRANSFER";
    amountPaise: number;
    utrNumber: string;
    reconciledBy: string;
    reconciledAt: string;
  }>;
  cashHandovers?: Array<{
    id: string;
    date: string;
    amountPaise: number;
    fromStaff: string;
    toOwner: string;
    notes?: string;
    createdAt: string;
  }>;
  helpdeskTickets?: Array<{
    id: string;
    studentId?: string;
    studentName: string;
    category: string;
    subject: string;
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
    createdAt: string;
  }>;
  referrals?: Array<{
    id: string;
    referrerStudentId: string;
    referredPhone: string;
    rewardPaise: number;
    status: "PENDING" | "CREDITED";
    createdAt: string;
  }>;
  creditWalletPaise?: number;
  featureFlags?: Record<string, boolean>;
}

export function getTenantExtensionMeta(
  db: StudySpaceDatabase,
  tenantId: string
): TenantExtensionMeta {
  const branch =
    (db.branches || []).find((b) => b.tenantId === tenantId && b.isDefault) ||
    (db.branches || []).find((b) => b.tenantId === tenantId);
  const cfg = branch?.focusRulesConfig as (Record<string, unknown> | undefined);
  const raw = cfg?._extMeta;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as TenantExtensionMeta;
  }
  return {};
}

export function setTenantExtensionMeta(
  db: StudySpaceDatabase,
  tenantId: string,
  updater: (prev: TenantExtensionMeta) => TenantExtensionMeta
): TenantExtensionMeta {
  const branches = db.branches || [];
  let idx = branches.findIndex((b) => b.tenantId === tenantId && b.isDefault);
  if (idx === -1) idx = branches.findIndex((b) => b.tenantId === tenantId);
  const prev = getTenantExtensionMeta(db, tenantId);
  const next = updater(prev);
  if (idx !== -1) {
    const b = branches[idx];
    const cfg = (b.focusRulesConfig ?? {}) as Record<string, unknown>;
    branches[idx] = {
      ...b,
      focusRulesConfig: {
        ...cfg,
        _extMeta: next,
      } as never,
    };
    db.branches = branches;
  }
  return next;
}

export function buildDefaultStudentAppSettings(
  db: StudySpaceDatabase,
  tenantId: string
): StudentAppSettings {
  const tenant = (db.tenants || []).find((t) => t.id === tenantId);
  const branch =
    (db.branches || []).find((b) => b.tenantId === tenantId && b.isDefault) ||
    (db.branches || []).find((b) => b.tenantId === tenantId);

  return {
    tenantId,
    enabled: true,
    allowedOtpChannels: ["WHATSAPP", "SMS"],
    maxDevicesPerStudent: 1,
    sessionDaysRemembered: 30,
    requirePinOrPasskey: false,
    qrCheckInMode: "BOTH",
    secondCheckMode: "NONE",
    geofenceRadiusMeters: 150,
    autoCheckoutGraceMinutes: 15,
    features: {
      onlinePayment: false,
      upiQrFallback: true,
      coupons: false,
      referrals: false,
      seatChange: true,
      pausePass: true,
      shiftChange: true,
      lockerRequests: true,
      documentsUpload: false,
      studyTimer: true,
      streaks: false,
      seatView: false,
      notices: true,
    },
    approvalRules: {
      pauseMaxAutoDays: 0,
      autoApprovePause: false,
      autoApproveSeatChange: false,
      frontDeskMaxRefundPaise: 0,
    },
    requestSlaHours: 24,
    quietHours: {
      startHourIst: 21,
      endHourIst: 7,
      weeklyNonServiceCap: 2,
      absentDaysTrigger: null,
    },
    branding: {
      displayName: tenant?.name || branch?.name || "StudySpace Library",
      deskPhone: branch?.phone || tenant?.phone || "",
      whatsappNumber: branch?.phone || tenant?.phone || "",
    },
    languages: {
      defaultLocale: "en",
      enabled: ["en", "hi", "mr"],
    },
    paymentGateway: {
      enabled: false,
      provider: "RAZORPAY",
      upiQrDirectEnabled: true,
      allowPartPayment: false,
      highValueStepUpPaise: 250000, // ₹2,500
      allowCouponStacking: false,
    },
    retention: {
      idDocDeleteAfterDays: 90,
      dataFiduciaryName: tenant?.name || "Study Library",
      grievanceContact: branch?.phone || tenant?.phone || tenant?.email || "",
    },
  };
}

export function getStudentAppSettings(
  db: StudySpaceDatabase,
  tenantId: string
): StudentAppSettings {
  const defaults = buildDefaultStudentAppSettings(db, tenantId);
  const stored = (db.studentAppSettings || []).find((s) => s.tenantId === tenantId);
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    tenantId,
    features: { ...defaults.features, ...(stored.features || {}) },
    approvalRules: { ...defaults.approvalRules, ...(stored.approvalRules || {}) },
    quietHours: { ...defaults.quietHours, ...(stored.quietHours || {}) },
    branding: { ...defaults.branding, ...(stored.branding || {}) },
    languages: { ...defaults.languages, ...(stored.languages || {}) },
    paymentGateway: { ...defaults.paymentGateway, ...(stored.paymentGateway || {}) },
    retention: { ...defaults.retention, ...(stored.retention || {}) },
  };
}

export function upsertStudentAppSettings(
  db: StudySpaceDatabase,
  tenantId: string,
  patch: Partial<StudentAppSettings>
): StudentAppSettings {
  const current = getStudentAppSettings(db, tenantId);
  const next: StudentAppSettings = {
    ...current,
    ...patch,
    tenantId,
    features: { ...current.features, ...(patch.features || {}) },
    approvalRules: { ...current.approvalRules, ...(patch.approvalRules || {}) },
    quietHours: { ...current.quietHours, ...(patch.quietHours || {}) },
    branding: { ...current.branding, ...(patch.branding || {}) },
    languages: { ...current.languages, ...(patch.languages || {}) },
    paymentGateway: { ...current.paymentGateway, ...(patch.paymentGateway || {}) },
    retention: { ...current.retention, ...(patch.retention || {}) },
    updatedAt: new Date().toISOString(),
  };
  const rest = (db.studentAppSettings || []).filter((s) => s.tenantId !== tenantId);
  db.studentAppSettings = [next, ...rest];
  return next;
}
