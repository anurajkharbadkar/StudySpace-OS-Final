import type { StudentAppSettings, StudySpaceDatabase } from "@/types";
import {
  DEFAULT_TENANT_MODULES,
  VALID_MODULE_KEYS,
  WORKSPACE_MODULE_CATALOG,
  resolveTenantModulesConfig,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "./workspace-modules";

export type { TenantModulesConfig, ToggleableModuleKey };
export { DEFAULT_TENANT_MODULES, WORKSPACE_MODULE_CATALOG };

export interface HoldAbuseCounter {
  dateIst: string;
  count: number;
  abandonedCount: number;
  blockedUntil?: string;
}

export interface GuideProgressRecord {
  guideId: string;
  version: number;
  status: "seen" | "completed" | "skipped";
  updatedAt: string;
}

export interface SampleBatchMeta {
  id: string;
  createdAt: string;
  recordCounts: {
    students: number;
    payments: number;
    attendance: number;
    leads: number;
  };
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
  shiftsEnabled?: boolean;
  modules?: Partial<TenantModulesConfig>;
  featureFlags?: Record<string, boolean>;
  onboardingState?: TenantOnboardingState;
  guideProgressByUser?: Record<string, Record<string, GuideProgressRecord>>;
  sampleBatch?: SampleBatchMeta;
  subscriptionBilling?: import("./subscription-plans").TenantSubscriptionState;
  communicationTemplates?: import("./communication").CommunicationTemplate[];
  communicationAutomation?: import("./communication").CommunicationAutomationConfig;
}

export interface TenantOnboardingState {
  seatCountPreset?: string;
  shiftPattern?: string;
  customShiftText?: string;
  branchCountPreset?: string;
  currentSystem?: string;
  launchStepsConfirmed?: {
    branchDetails?: boolean;
    shiftsAndFees?: boolean;
  };
  checklistDismissedUntil?: string;
  gateQrOpenedAt?: string;
  remindersConfiguredAt?: string;
  featuresReviewedAt?: string;
  launchCompletedAt?: string;
  startedAt: string;
  updatedAt: string;
}

export function getTenantSubscriptionState(
  db: StudySpaceDatabase,
  tenantId: string
): import("./subscription-plans").TenantSubscriptionState | undefined {
  return getTenantExtensionMeta(db, tenantId).subscriptionBilling;
}

export function setTenantSubscriptionState(
  db: StudySpaceDatabase,
  tenantId: string,
  updater: (
    prev: import("./subscription-plans").TenantSubscriptionState | undefined
  ) => import("./subscription-plans").TenantSubscriptionState
): import("./subscription-plans").TenantSubscriptionState {
  const nextMeta = setTenantExtensionMeta(db, tenantId, (prev) => ({
    ...prev,
    subscriptionBilling: updater(prev.subscriptionBilling),
  }));
  return nextMeta.subscriptionBilling!;
}

export function getOnboardingState(
  db: StudySpaceDatabase,
  tenantId: string
): TenantOnboardingState | undefined {
  return getTenantExtensionMeta(db, tenantId).onboardingState;
}

export function setOnboardingState(
  db: StudySpaceDatabase,
  tenantId: string,
  updater: (prev?: TenantOnboardingState) => TenantOnboardingState
): TenantOnboardingState {
  let saved: TenantOnboardingState | undefined;
  setTenantExtensionMeta(db, tenantId, (meta) => {
    const next = updater(meta.onboardingState);
    saved = next;
    return {
      ...meta,
      onboardingState: next,
    };
  });
  return (
    saved || {
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  );
}

export function getUserGuideProgress(
  db: StudySpaceDatabase,
  tenantId: string,
  userId: string
): Record<string, GuideProgressRecord> {
  return getTenantExtensionMeta(db, tenantId).guideProgressByUser?.[userId] ?? {};
}

export function setUserGuideProgress(
  db: StudySpaceDatabase,
  tenantId: string,
  userId: string,
  record: GuideProgressRecord
): Record<string, GuideProgressRecord> {
  let out: Record<string, GuideProgressRecord> = {};
  setTenantExtensionMeta(db, tenantId, (meta) => {
    const byUser = { ...(meta.guideProgressByUser ?? {}) };
    const prevUser = { ...(byUser[userId] ?? {}) };
    prevUser[record.guideId] = record;
    byUser[userId] = prevUser;
    out = prevUser;
    return {
      ...meta,
      guideProgressByUser: byUser,
    };
  });
  return out;
}

export function getSampleBatchMeta(
  db: StudySpaceDatabase,
  tenantId: string
): SampleBatchMeta | undefined {
  return getTenantExtensionMeta(db, tenantId).sampleBatch;
}

export function setSampleBatchMeta(
  db: StudySpaceDatabase,
  tenantId: string,
  batch: SampleBatchMeta | undefined
): void {
  setTenantExtensionMeta(db, tenantId, (meta) => {
    const next = { ...meta };
    if (batch) {
      next.sampleBatch = batch;
    } else {
      delete next.sampleBatch;
    }
    return next;
  });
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

/**
 * Returns normalized per-tenant module toggles (defaults every module to true when unset).
 */
export function getTenantModules(
  db: StudySpaceDatabase,
  tenantId: string
): TenantModulesConfig {
  const meta = getTenantExtensionMeta(db, tenantId);
  return resolveTenantModulesConfig(meta.modules, meta.shiftsEnabled);
}

/**
 * Persists a partial patch of workspace module toggles and keeps shiftsEnabled synchronized.
 */
export function setTenantModules(
  db: StudySpaceDatabase,
  tenantId: string,
  patch: Partial<Record<string, unknown>>
): TenantModulesConfig {
  const cleanPatch: Partial<TenantModulesConfig> = {};
  for (const key of VALID_MODULE_KEYS) {
    if (typeof patch[key] === "boolean") {
      cleanPatch[key] = patch[key] as boolean;
    }
  }

  let resolved: TenantModulesConfig = { ...DEFAULT_TENANT_MODULES };
  setTenantExtensionMeta(db, tenantId, (prev) => {
    const current = resolveTenantModulesConfig(prev.modules, prev.shiftsEnabled);
    resolved = { ...current, ...cleanPatch };
    return {
      ...prev,
      shiftsEnabled: resolved.shifts,
      modules: resolved,
    };
  });

  if (cleanPatch.shifts === false) {
    ensureFullDayShiftForTenant(db, tenantId);
  }
  return resolved;
}

/**
 * Returns whether a specific optional workspace module is currently enabled for the tenant.
 */
export function isModuleEnabled(
  db: StudySpaceDatabase,
  tenantId: string,
  key: ToggleableModuleKey
): boolean {
  return getTenantModules(db, tenantId)[key];
}

/**
 * Returns whether shift-based seating is enabled for the given tenant (defaults to true).
 */
export function isShiftsEnabled(
  db: StudySpaceDatabase,
  tenantId: string
): boolean {
  return getTenantModules(db, tenantId).shifts;
}

/**
 * Persists the shift-based seating flag for a tenant in TenantExtensionMeta.
 */
export function setShiftsEnabled(
  db: StudySpaceDatabase,
  tenantId: string,
  enabled: boolean
): boolean {
  return setTenantModules(db, tenantId, { shifts: enabled }).shifts;
}

/**
 * Ensures a canonical Full Day shift exists for non-shift (all-day) seating operations.
 */
export function ensureFullDayShiftForTenant(
  db: StudySpaceDatabase,
  tenantId: string
): import("@/types").Shift {
  const existing = (db.shifts ?? []).find(
    (s) =>
      (!s.tenantId || s.tenantId === tenantId) &&
      s.isActive !== false &&
      (s.code.toUpperCase() === "FULL" ||
        s.code.toUpperCase() === "ALL24" ||
        s.id.toLowerCase().includes("fullday"))
  );
  if (existing) return existing;

  const fallback: import("@/types").Shift = {
    id: `shift-${tenantId}-fullday`,
    tenantId,
    name: "Full Day Pass",
    code: "FULL",
    startTime: "06:00 AM",
    endTime: "10:00 PM",
    isActive: true,
  };
  db.shifts = [...(db.shifts ?? []), fallback];
  return fallback;
}
