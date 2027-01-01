import type { Prisma } from "@prisma/client";
import type {
  ActiveMembership,
  ActiveSession,
  AttendanceRecord,
  AuditAction,
  AuditLog,
  Branch,
  CashDenominations,
  ConsentRecord,
  DailyBranchSummary,
  DailyClosing,
  Expense,
  ExpenseCategory,
  FocusEvent,
  FocusRuleId,
  FocusRulesConfig,
  IdempotencyRecord,
  LeadActivity,
  LeadActivityType,
  LeadOutcome,
  LeadPriority,
  LeadRequest,
  LeadTask,
  LeadTaskKind,
  LeadTaskStatus,
  LeadsConfig,
  OtpChallenge,
  StudentSession,
  StudentDevice,
  ActivationLink,
  StudentRequest,
  Notice,
  NotificationLog,
  PaymentOrder,
  GuardianLink,
  WebAuthnCredential,
  ErasureRequest,
  StudentAppSettings,
  Locker,
  LockerKeyStatus,
  LockerStatus,
  MembershipPlan,
  OverstayStatus,
  PauseRecord,
  PaymentMethod,
  PaymentTransaction,
  PaymentTransactionType,
  RoomLayout,
  RoomLayoutCell,
  Seat,
  SeatAssignment,
  SeatStatus,
  SeatZone,
  SequenceCounters,
  Shift,
  Student,
  StudentLead,
  StudentStatus,
  StudySpaceDatabase,
  Tenant,
  User,
  UserDashboardPrefs,
  UserRole,
  WaitlistEntry,
  WaitlistStatus,
} from "@/types";
import { getPrismaClient } from "@/lib/db/prisma-tenant";
import { paiseToRupees, rupeesToPaise } from "../money";
import { sortShiftsChronologically } from "../domain/shift-collision";

const VALID_ROLES = new Set<string>([
  "PLATFORM_ADMIN",
  "LIBRARY_OWNER",
  "LIBRARY_MANAGER",
  "FRONT_DESK_OPERATOR",
]);

const VALID_SEAT_STATUSES = new Set<SeatStatus>([
  "AVAILABLE",
  "OCCUPIED",
  "EXPIRING",
  "BLOCKED",
]);

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  "CASH",
  "UPI",
  "CARD",
  "BANK_TRANSFER",
]);

const VALID_MEMBERSHIP_STATUSES = new Set<string>([
  "ENQUIRY",
  "PENDING",
  "ACTIVE",
  "EXPIRING",
  "GRACE",
  "EXPIRED",
  "FROZEN",
  "PAUSED",
  "EXITED",
  "BLOCKED",
  "CANCELLED",
  "COMPLETED",
]);

type TableName =
  | "tenants"
  | "users"
  | "branches"
  | "shifts"
  | "plans"
  | "seats"
  | "roomLayouts"
  | "students"
  | "memberships"
  | "payments"
  | "attendances"
  | "expenses"
  | "dailyClosings"
  | "lockers"
  | "waitlist"
  | "consentRecords"
  | "auditLogs"
  | "idempotencyRecords"
  | "leads"
  | "seatAssignments"
  | "pauseRecords"
  | "activeSessions"
  | "counters"
  | "dailySummaries"
  | "focusEvents"
  | "studentLeads"
  | "leadActivities"
  | "leadTasks";

type TableSnapshot = Record<TableName, Map<string, string>>;

function createEmptySnapshot(): TableSnapshot {
  return {
    tenants: new Map(),
    users: new Map(),
    branches: new Map(),
    shifts: new Map(),
    plans: new Map(),
    seats: new Map(),
    roomLayouts: new Map(),
    students: new Map(),
    memberships: new Map(),
    payments: new Map(),
    attendances: new Map(),
    expenses: new Map(),
    dailyClosings: new Map(),
    lockers: new Map(),
    waitlist: new Map(),
    consentRecords: new Map(),
    auditLogs: new Map(),
    idempotencyRecords: new Map(),
    leads: new Map(),
    seatAssignments: new Map(),
    pauseRecords: new Map(),
    activeSessions: new Map(),
    counters: new Map(),
    dailySummaries: new Map(),
    focusEvents: new Map(),
    studentLeads: new Map(),
    leadActivities: new Map(),
    leadTasks: new Map(),
  };
}

let baselineSnapshot: TableSnapshot = createEmptySnapshot();
let hasLoadedBaseline = false;
let confirmedEmptyDb = false;
let hasPostgresLeadTables = false;
let lastLoadedPgWatermark: string | null = null;
let supportsUnifiedWatermarkQuery = true;
let prismaOverrideForTest: ReturnType<typeof getPrismaClient> | null = null;

const HOT_AUDIT_LOG_WINDOW = 60;

export function getLastLoadedPostgresWatermark(): string | null {
  return lastLoadedPgWatermark;
}

export function setLastLoadedPostgresWatermark(wm: string | null): void {
  lastLoadedPgWatermark = wm;
}

export async function fetchPostgresDbWatermark(): Promise<string | null> {
  if (prismaOverrideForTest) return null;
  const prisma = getRepoPrisma();
  if (typeof (prisma as { $queryRaw?: unknown }).$queryRaw !== "function") {
    return null;
  }
  try {
    // Execute base + lead watermark tables in a single SQL round-trip when lead tables exist
    if (hasPostgresLeadTables && supportsUnifiedWatermarkQuery) {
      try {
        const unified = await prisma.$queryRaw<Array<{ wm: string }>>`
          SELECT concat_ws('|',
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Tenant"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Branch"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "User"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Student"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Membership"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Seat"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Plan"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Shift"),
            (SELECT COALESCE(MAX("recordedAt")::text, '') FROM "Payment"),
            (SELECT COALESCE(MAX("timestamp")::text, '') FROM "Attendance"),
            (SELECT COALESCE(MAX("timestamp")::text, '') FROM "AuditLog"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "RoomLayout"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Locker"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "WaitlistEntry"),
            (SELECT COALESCE(MAX("createdAt")::text, '') FROM "Expense"),
            (SELECT COALESCE(MAX("createdAt")::text, '') FROM "DailyClosing"),
            (SELECT COALESCE(MAX("createdAt")::text, '') FROM "IdempotencyRecord"),
            (SELECT COUNT(*)::text FROM "ActiveSession"),
            (SELECT COUNT(*)::text FROM "PauseRecord"),
            (SELECT COUNT(*)::text FROM "LeadRequest"),
            (SELECT COUNT(*)::text FROM "ConsentRecord"),
            (SELECT COALESCE(SUM("value")::text, '0') FROM "TenantCounter"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "StudentLead"),
            (SELECT COUNT(*)::text FROM "LeadActivity"),
            (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "LeadTask")
          ) AS wm
        `;
        if (unified?.[0]?.wm) {
          return unified[0].wm;
        }
      } catch {
        supportsUnifiedWatermarkQuery = false;
      }
    }

    const res = await prisma.$queryRaw<Array<{ wm: string }>>`
      SELECT concat_ws('|',
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Tenant"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Branch"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "User"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Student"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Membership"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Seat"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Plan"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Shift"),
        (SELECT COALESCE(MAX("recordedAt")::text, '') FROM "Payment"),
        (SELECT COALESCE(MAX("timestamp")::text, '') FROM "Attendance"),
        (SELECT COALESCE(MAX("timestamp")::text, '') FROM "AuditLog"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "RoomLayout"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Locker"),
        (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "WaitlistEntry"),
        (SELECT COALESCE(MAX("createdAt")::text, '') FROM "Expense"),
        (SELECT COALESCE(MAX("createdAt")::text, '') FROM "DailyClosing"),
        (SELECT COALESCE(MAX("createdAt")::text, '') FROM "IdempotencyRecord"),
        (SELECT COUNT(*)::text FROM "ActiveSession"),
        (SELECT COUNT(*)::text FROM "PauseRecord"),
        (SELECT COUNT(*)::text FROM "LeadRequest"),
        (SELECT COUNT(*)::text FROM "ConsentRecord"),
        (SELECT COALESCE(SUM("value")::text, '0') FROM "TenantCounter")
      ) AS wm
    `;
    return res?.[0]?.wm ?? null;
  } catch {
    return null;
  }
}

export function resetPrismaRepoBaselineForTest(): void {
  baselineSnapshot = createEmptySnapshot();
  hasLoadedBaseline = false;
  confirmedEmptyDb = false;
  lastLoadedPgWatermark = null;
}

export function hasPrismaBaseline(): boolean {
  return hasLoadedBaseline;
}

export function setPrismaClientForTest(
  client: ReturnType<typeof getPrismaClient> | null
): void {
  prismaOverrideForTest = client;
}

function getRepoPrisma() {
  return prismaOverrideForTest ?? getPrismaClient();
}

function toDateOrNow(value?: string | Date | null): Date {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date() : value;
  }
  if (typeof value === "string" && value.trim()) {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const iso = new Date(`${trimmed}T00:00:00.000Z`);
      if (!Number.isNaN(iso.getTime())) return iso;
    }
    // PostgreSQL json_agg serializes TIMESTAMP(3) without timezone suffix ('2026-12-20T20:10:10.800').
    // Prisma writes all DateTime values as UTC, so interpret naive ISO/SQL timestamps as UTC ('Z').
    const normalized =
      /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(trimmed)
        ? `${trimmed.replace(" ", "T")}Z`
        : trimmed;
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function toIsoString(value?: string | Date | null): string {
  return toDateOrNow(value).toISOString();
}

function safeParseJson<T>(raw?: string | null): T | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function safeParseJsonArray<T>(raw?: string | null): T[] {
  const parsed = safeParseJson<T[]>(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function safeParseJsonRecord(raw?: string | null): Record<string, boolean> | undefined {
  const parsed = safeParseJson<Record<string, boolean>>(raw);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
}

function normalizePrismaRole(role?: string): "PLATFORM_ADMIN" | "LIBRARY_OWNER" | "LIBRARY_MANAGER" | "FRONT_DESK_OPERATOR" {
  if (role === "OWNER") return "LIBRARY_OWNER";
  if (role === "RECEPTIONIST") return "FRONT_DESK_OPERATOR";
  if (role && VALID_ROLES.has(role)) {
    return role as "PLATFORM_ADMIN" | "LIBRARY_OWNER" | "LIBRARY_MANAGER" | "FRONT_DESK_OPERATOR";
  }
  return "FRONT_DESK_OPERATOR";
}

function normalizeSeatStatus(status?: string): SeatStatus {
  if (status && VALID_SEAT_STATUSES.has(status as SeatStatus)) {
    return status as SeatStatus;
  }
  return "AVAILABLE";
}

function normalizePaymentMethod(method?: string): PaymentMethod {
  if (method && VALID_PAYMENT_METHODS.has(method as PaymentMethod)) {
    return method as PaymentMethod;
  }
  return "CASH";
}

function normalizeMembershipStatus(
  status?: string
):
  | "ENQUIRY"
  | "PENDING"
  | "ACTIVE"
  | "EXPIRING"
  | "GRACE"
  | "EXPIRED"
  | "FROZEN"
  | "PAUSED"
  | "EXITED"
  | "BLOCKED"
  | "CANCELLED"
  | "COMPLETED" {
  if (status === "OVERDUE") return "EXPIRED";
  if (status && VALID_MEMBERSHIP_STATUSES.has(status)) {
    return status as "ACTIVE";
  }
  return "ACTIVE";
}

function buildTenantPayload(t: Tenant) {
  return {
    id: t.id,
    name: t.name,
    slug: t.slug?.trim().toLowerCase() || t.id,
    code: t.code || "",
    address: t.address || "",
    phone: t.phone || "",
    email: t.email || "",
    status: t.status || "ACTIVE",
    subscriptionPlan: t.subscriptionPlan || "PRO",
    timezone: t.timezone || "Asia/Kolkata",
    receiptPrefix: t.receiptPrefix || t.code || "LIB",
    ownerPinHash: t.ownerPinHash ?? null,
    trialEndsAt: t.trialEndsAt ?? null,
    activeSubscription: t.status !== "SUSPENDED",
    createdAt: toDateOrNow(t.createdAt),
  };
}

function buildUserPayload(u: User) {
  return {
    id: u.id,
    tenantId: u.tenantId || "platform",
    defaultBranchId: u.defaultBranchId ?? null,
    email: u.email,
    phone: u.phone || "",
    name: u.fullName,
    passwordHash: u.passwordHash || "",
    role: normalizePrismaRole(u.role),
    branchAccessMode: u.branchAccessMode || "LOCKED",
    permissionOverridesJson: JSON.stringify(u.permissionOverrides ?? {}),
    isActive: u.status !== "INACTIVE",
    tokenVersion: u.tokenVersion ?? 0,
    dashboardPrefsJson: JSON.stringify({
      ...(u.dashboardPrefs ?? {}),
      ...(u.avatarUrl ? { _avatarUrl: u.avatarUrl } : {}),
      ...(u.mustChangePassword ? { _mustChangePassword: true } : {}),
    }),
  };
}

function buildBranchPayload(b: Branch) {
  return {
    id: b.id,
    tenantId: b.tenantId,
    name: b.name,
    code: b.code,
    slug: b.slug?.trim().toLowerCase() || null,
    address: b.address || "",
    phone: b.phone || "",
    mapUrl: b.mapUrl || "",
    amenitiesJson: JSON.stringify(b.amenities ?? []),
    openingHours: b.openingHours || "06:00 AM - 11:00 PM",
    receiptPrefix: b.receiptPrefix || "LIB",
    receiptFooter: b.receiptFooter || "",
    gstin: b.gstin || "",
    gracePeriodDays: b.gracePeriodDays ?? 3,
    expiringWindowDays: b.expiringWindowDays ?? 7,
    seatHoldMinutes: b.seatHoldMinutes ?? 10,
    dailyClosingCutoffTime: b.dailyClosingCutoffTime || "22:00",
    focusRulesConfigJson: JSON.stringify({
      ...(b.focusRulesConfig ?? {}),
      ...(b.renewalStartPolicy ? { _renewalStartPolicy: b.renewalStartPolicy } : {}),
      ...(b.pauseSeatPolicy ? { _pauseSeatPolicy: b.pauseSeatPolicy } : {}),
      ...((b.slug ||
        b.previousSlugs?.length ||
        b.publicStatus ||
        b.reopeningDate ||
        b.selfAdmissionMode ||
        b.availabilityDisplay ||
        typeof b.pendingAdmissionHours === "number" ||
        b.ownerPhoneVerified ||
        b.mapPinConfirmed ||
        b.safetyAccuracyConfirmedAt ||
        (b.safetyProofs && Object.keys(b.safetyProofs).length > 0) ||
        b.publicBio ||
        b.safetyBadges?.length ||
        b.acousticZones?.length ||
        b.publicRules?.length ||
        b.photos?.length)
        ? {
            _publicConfig: {
              ...(b.slug ? { slug: b.slug } : {}),
              ...(b.previousSlugs?.length ? { previousSlugs: b.previousSlugs } : {}),
              ...(b.publicStatus ? { publicStatus: b.publicStatus } : {}),
              ...(b.reopeningDate ? { reopeningDate: b.reopeningDate } : {}),
              ...(b.selfAdmissionMode ? { selfAdmissionMode: b.selfAdmissionMode } : {}),
              ...(b.availabilityDisplay ? { availabilityDisplay: b.availabilityDisplay } : {}),
              ...(typeof b.pendingAdmissionHours === "number"
                ? { pendingAdmissionHours: b.pendingAdmissionHours }
                : {}),
              ...(b.ownerPhoneVerified ? { ownerPhoneVerified: true } : {}),
              ...(b.mapPinConfirmed ? { mapPinConfirmed: true } : {}),
              ...(b.safetyAccuracyConfirmedAt
                ? { safetyAccuracyConfirmedAt: b.safetyAccuracyConfirmedAt }
                : {}),
              ...(b.safetyProofs && Object.keys(b.safetyProofs).length > 0
                ? { safetyProofs: b.safetyProofs }
                : {}),
              ...(b.publicBio ? { publicBio: b.publicBio } : {}),
              ...(b.safetyBadges?.length ? { safetyBadges: b.safetyBadges } : {}),
              ...(b.acousticZones?.length ? { acousticZones: b.acousticZones } : {}),
              ...(b.publicRules?.length ? { publicRules: b.publicRules } : {}),
              ...(b.photos?.length ? { photos: b.photos } : {}),
            },
          }
        : {}),
    }),
    refundPolicy: b.refundPolicy || "",
    isDefault: Boolean(b.isDefault),
    isActive: b.isActive !== false,
    createdAt: toDateOrNow(b.createdAt),
  };
}

function buildShiftPayload(s: Shift, fallbackTenantId: string) {
  return {
    id: s.id,
    tenantId: s.tenantId || fallbackTenantId,
    branchId: (s as Shift & { branchId?: string }).branchId ?? null,
    code: s.code,
    name: s.name,
    startTime: s.startTime,
    endTime: s.endTime,
    crossesMidnight: Boolean(s.crossesMidnight),
  };
}

function buildPlanPayload(p: MembershipPlan, fallbackTenantId: string) {
  return {
    id: p.id,
    tenantId: p.tenantId || fallbackTenantId,
    branchId: (p as MembershipPlan & { branchId?: string }).branchId ?? null,
    name: p.name,
    durationDays: p.durationDays,
    basePricePaise: p.basePricePaise ?? rupeesToPaise(p.basePrice || 0),
    savePercent: p.savePercent ?? null,
    popular: Boolean(p.popular),
    isActive: p.isActive !== false,
  };
}

function buildSeatPayload(s: Seat, fallbackTenantId: string) {
  return {
    id: s.id,
    tenantId: s.tenantId || fallbackTenantId,
    branchId: (s as Seat & { branchId?: string }).branchId ?? null,
    roomId: s.roomId ?? null,
    seatCode: s.seatCode,
    floor: s.floor ?? 1,
    zone: s.zone || "AC_SILENT",
    rowIndex: s.rowIndex ?? null,
    colIndex: s.colIndex ?? null,
    rowLabel: s.rowLabel ?? null,
    type: s.type === "ROTATIONAL" ? ("ROTATIONAL" as const) : ("RESERVED" as const),
    status: normalizeSeatStatus(s.status),
    currentStudentId: s.currentStudentId ?? null,
    currentStudentName: s.currentStudentName ?? null,
    currentStudentPhone: s.currentStudentPhone ?? null,
    currentShiftId: s.currentShiftId ?? null,
    expiryDate: s.expiryDate ?? null,
    balanceDuePaise: s.balanceDuePaise ?? rupeesToPaise(s.balanceDue ?? 0),
    blockedReason: s.blockedReason ?? null,
    isActive: s.isActive !== false,
  };
}

function buildRoomLayoutPayload(r: RoomLayout, fallbackTenantId: string) {
  return {
    id: r.id,
    tenantId: r.tenantId || fallbackTenantId,
    branchId: r.branchId ?? null,
    name: r.name,
    floor: r.floor ?? 1,
    zone: r.zone || "AC_SILENT",
    doorPosition: r.doorPosition ?? null,
    displayOrder: r.displayOrder ?? 0,
    rows: r.rows ?? 4,
    cols: r.cols ?? 6,
    aisleAfterColsJson: JSON.stringify(r.aisleAfterCols ?? []),
    cellsJson: JSON.stringify(r.cells ?? []),
  };
}

function buildStudentPayload(s: Student, fallbackTenantId: string) {
  return {
    id: s.id,
    tenantId: s.tenantId || fallbackTenantId,
    branchId: s.branchId ?? null,
    studentCode: s.studentCode,
    fullName: s.fullName,
    phone: s.phone,
    email: s.email || "",
    avatarUrl: s.avatarUrl ?? null,
    status: s.status || "ACTIVE",
    kycDocType: s.kycDocType || "Aadhaar Card",
    emergencyContact: s.emergencyContact || "",
    dateOfBirth: s.dateOfBirth ?? null,
    gender: s.gender ?? null,
    address: s.address || "",
    examTarget: s.examTarget || "",
    guardianName: s.guardianName ?? null,
    guardianPhone: s.guardianPhone ?? null,
    isMinor: Boolean(s.isMinor),
    notes: s.notes || "",
    depositPaise: s.depositPaise ?? rupeesToPaise(s.deposit ?? 0),
    activeMembershipJson: s.activeMembership ? JSON.stringify(s.activeMembership) : null,
    pastMembershipsJson: JSON.stringify(s.pastMemberships ?? []),
    isActive: s.status !== "INACTIVE" && s.status !== "EXITED",
    joinDate: s.joinDate || "",
  };
}

function buildMembershipPayload(
  m: ActiveMembership,
  studentTenantId: string,
  studentBranchId: string | null
) {
  return {
    id: m.id,
    tenantId: studentTenantId,
    branchId: studentBranchId,
    studentId: m.studentId!,
    planId: m.planId,
    shiftId: m.shiftId,
    seatId: m.seatId,
    startDate: m.startDate,
    endDate: m.endDate,
    feePaise: m.feePaise ?? rupeesToPaise(m.fee ?? 0),
    depositPaise: 0,
    paidAmountPaise: m.paidAmountPaise ?? rupeesToPaise(m.paidAmount ?? 0),
    balanceDuePaise: m.balanceDuePaise ?? rupeesToPaise(m.balanceDue ?? 0),
    status: normalizeMembershipStatus(m.status),
    pauseReason: null,
    pausedAt: null,
  };
}

function buildPaymentPayload(p: PaymentTransaction, tenantId: string) {
  return {
    id: p.id,
    tenantId,
    branchId: null,
    studentId: p.studentId,
    studentName: p.studentName || "",
    studentPhone: p.studentPhone || "",
    receiptNo: p.receiptNo,
    amountPaise: p.amountPaise ?? rupeesToPaise(p.amount ?? 0),
    balanceRemainingPaise: p.balanceRemainingPaise ?? rupeesToPaise(p.balanceRemaining ?? 0),
    method: normalizePaymentMethod(p.method),
    transactionType: p.transactionType || "ADMISSION",
    refId: p.refId ?? null,
    isRefund: p.transactionType === "REFUND" || (p.amount ?? 0) < 0,
    originalPaymentId: p.originalPaymentId ?? null,
    idempotencyKey: p.idempotencyKey ?? null,
    planName: p.planName || "",
    seatCode: p.seatCode || "",
    notes: p.notes || "",
    recordedAt: toDateOrNow(p.date),
  };
}

function buildAttendancePayload(a: AttendanceRecord, tenantId: string) {
  return {
    id: a.id,
    tenantId,
    branchId: a.branchId ?? null,
    studentId: a.studentId,
    studentName: a.studentName || "",
    studentPhone: a.studentPhone || "",
    seatId: null,
    seatCode: a.seatCode || "",
    shiftId: a.shiftId || null,
    shiftName: a.shiftName || "",
    type: a.type === "CHECK_OUT" ? ("CHECK_OUT" as const) : ("CHECK_IN" as const),
    source: a.source || "MANUAL",
    date: a.date || "",
    timeLabel: a.timestamp || "",
    durationMinutes:
      typeof a.durationMinutes === "number" && Number.isFinite(a.durationMinutes)
        ? Math.max(0, Math.round(a.durationMinutes))
        : null,
    overstayStatus: a.overstayStatus ?? null,
    overstayMinutes: a.overstayMinutes ?? null,
    idempotencyKey: a.idempotencyKey ?? null,
    timestamp: toDateOrNow(a.date),
  };
}

function buildExpensePayload(e: Expense, fallbackTenantId: string) {
  return {
    id: e.id,
    tenantId: e.tenantId || fallbackTenantId,
    branchId: null,
    category: e.category || "OTHER",
    description: e.description || "",
    amountPaise: e.amountPaise ?? rupeesToPaise(e.amount ?? 0),
    expenseDate: e.date,
    reference: e.reference ?? null,
    recordedBy: e.recordedBy || "Staff",
  };
}

function buildDailyClosingPayload(c: DailyClosing, fallbackTenantId: string) {
  const scopedClosingDate =
    c.scope === "STAFF"
      ? `${c.date}#STAFF:${c.closedByUserId || c.closedBy || "staff"}`
      : c.branchId
      ? `${c.date}#BRANCH:${c.branchId}`
      : c.date;
  return {
    id: c.id,
    tenantId: c.tenantId || fallbackTenantId,
    branchId: c.branchId ?? null,
    closingDate: scopedClosingDate,
    systemCashPaise: c.systemCashPaise ?? rupeesToPaise(c.systemCash ?? 0),
    countedCashPaise: c.countedCashPaise ?? rupeesToPaise(c.countedCash ?? 0),
    variancePaise: c.variancePaise ?? rupeesToPaise(c.variance ?? 0),
    cashAdmissionsPaise: c.cashAdmissionsPaise ?? 0,
    cashDuesPaise: c.cashDuesPaise ?? 0,
    cashRefundsPaise: c.cashRefundsPaise ?? 0,
    denominationsJson: JSON.stringify(c.denominations ?? {}),
    reason: c.reason ?? null,
    operatorId: c.closedByUserId || c.closedBy || "system",
    closedBy: c.closedBy || "",
    closedByRole: c.closedByRole ?? null,
    status: c.status || "RECONCILED",
    idempotencyKey: c.idempotencyKey ?? null,
    createdAt: toDateOrNow(c.timestamp || c.createdAt),
  };
}

function buildLockerPayload(l: Locker, fallbackTenantId: string) {
  return {
    id: l.id,
    tenantId: l.tenantId || fallbackTenantId,
    branchId: l.branchId ?? null,
    lockerCode: l.lockerCode,
    floor: l.floor ?? 1,
    rentPaise: l.rentPaise ?? 15000,
    depositPaise: l.depositPaise ?? 20000,
    status: l.status || "AVAILABLE",
    keyStatus: l.keyStatus || "AT_DESK",
    studentId: l.assignedStudentId ?? null,
    assignedStudentName: l.assignedStudentName ?? null,
    assignedAt: l.assignedAt ? toDateOrNow(l.assignedAt) : null,
  };
}

function buildWaitlistPayload(w: WaitlistEntry, fallbackTenantId: string) {
  return {
    id: w.id,
    tenantId: w.tenantId || fallbackTenantId,
    branchId: w.branchId ?? null,
    studentName: w.studentName,
    phone: w.phone,
    preferredShiftId: w.preferredShiftId,
    preferredFloor: w.preferredFloor ?? null,
    preferredZone: w.preferredZone ?? null,
    status: w.status || "WAITING",
    notes: w.notes || "",
    offeredAt: w.offeredAt ?? null,
    leadId: w.leadId ?? null,
    createdAt: toDateOrNow(w.createdAt),
  };
}

function buildConsentPayload(c: ConsentRecord, fallbackTenantId: string) {
  return {
    id: c.id,
    tenantId: c.tenantId || fallbackTenantId,
    studentId: c.studentId,
    purpose: c.purpose,
    noticeVersion: c.noticeVersion,
    givenBy: c.givenBy,
    isGuardian: Boolean(c.isGuardian),
    guardianPhone: c.guardianPhone ?? null,
    givenAt: toDateOrNow(c.givenAt),
    withdrawnAt: c.withdrawnAt ? toDateOrNow(c.withdrawnAt) : null,
  };
}

function buildAuditLogPayload(a: AuditLog, validUserIds: Set<string>) {
  const detailsReason =
    a.reason && a.details && a.reason !== a.details
      ? JSON.stringify({ details: a.details, reason: a.reason })
      : a.details || a.reason || null;
  return {
    id: a.id,
    tenantId: a.tenantId || "platform",
    userId: a.actorId && validUserIds.has(a.actorId) ? a.actorId : null,
    actorName: a.actorName || "",
    actorRole: a.actorRole || "LIBRARY_OWNER",
    action: a.action,
    entityName: a.entityType,
    entityId: a.entityId,
    beforeState: a.beforeState ? JSON.stringify(a.beforeState) : null,
    afterState: a.afterState ? JSON.stringify(a.afterState) : null,
    reason: detailsReason,
    ipAddress: null,
    timestamp: toDateOrNow(a.timestamp),
  };
}

function buildIdempotencyPayload(rec: IdempotencyRecord) {
  const id = `${rec.tenantId}:${rec.scope}:${rec.key}`;
  return {
    id,
    tenantId: rec.tenantId,
    operation: rec.scope,
    key: rec.key,
    requestHash: rec.requestHash ?? null,
    statusCode: rec.statusCode,
    responseJson: JSON.stringify(rec.responseBody ?? {}),
    expiresAt: toDateOrNow(rec.expiresAt),
    createdAt: toDateOrNow(rec.createdAt),
  };
}

function buildLeadPayload(l: LeadRequest) {
  return {
    id: l.id,
    type: l.type,
    status: l.status || "NEW",
    fullName: l.fullName,
    libraryName: l.libraryName,
    city: l.city,
    phone: l.phone,
    email: l.email || "",
    seatCount: l.seatCount,
    planInterest: l.planInterest,
    notes: l.notes || "",
    tenantId: l.tenantId ?? null,
    createdAt: toDateOrNow(l.createdAt),
  };
}

function buildSeatAssignmentPayload(sa: SeatAssignment, fallbackTenantId: string) {
  return {
    id: sa.id,
    tenantId: sa.tenantId || fallbackTenantId,
    seatId: sa.seatId,
    seatCode: sa.seatCode,
    studentId: sa.studentId,
    studentName: sa.studentName,
    membershipId: sa.membershipId,
    shiftId: sa.shiftId,
    shiftCode: sa.shiftCode,
    startDate: sa.startDate,
    endDate: sa.endDate,
    status: sa.status || "ACTIVE",
    assignedAt: sa.assignedAt,
    releasedAt: sa.releasedAt ?? null,
    reassignedToSeatId: sa.reassignedToSeatId ?? null,
  };
}

function buildPauseRecordPayload(pr: PauseRecord, fallbackTenantId: string) {
  return {
    id: pr.id,
    tenantId: pr.tenantId || fallbackTenantId,
    membershipId: pr.membershipId,
    studentId: pr.studentId,
    studentName: pr.studentName ?? null,
    pauseStartDate: pr.pauseStartDate,
    expectedResumeDate: pr.expectedResumeDate,
    actualResumeDate: pr.actualResumeDate ?? null,
    reason: pr.reason,
    remainingDaysAtPause: pr.remainingDaysAtPause ?? 0,
    status: pr.status || "ACTIVE",
    approvedBy: pr.approvedBy,
    createdAt: pr.createdAt,
  };
}

function buildActiveSessionPayload(as: ActiveSession, fallbackTenantId: string) {
  const tenantId = as.tenantId || fallbackTenantId;
  return {
    id: `${tenantId}:${as.studentId}`,
    tenantId,
    studentId: as.studentId,
    studentName: as.studentName,
    seatCode: as.seatCode,
    shiftId: as.shiftId ?? null,
    shiftName: as.shiftName,
    shiftEndTime: as.shiftEndTime ?? null,
    scheduledEndIso: as.scheduledEndIso ?? null,
    checkInTime: as.checkInTime,
    date: as.date,
    elapsedMinutes: as.elapsedMinutes ?? null,
    isOverstaying: Boolean(as.isOverstaying),
    overstayStatus: as.overstayStatus ?? null,
    overstayMinutes: as.overstayMinutes ?? null,
  };
}

function buildStudentLeadPayload(l: StudentLead) {
  return {
    id: l.id,
    tenantId: l.tenantId,
    branchId: l.branchId ?? null,
    leadCode: l.leadCode,
    fullName: l.fullName,
    phone: l.phone,
    rawPhone: l.rawPhone || l.phone,
    altPhone: l.altPhone ?? null,
    email: l.email ?? null,
    stage: l.stage || "new",
    outcome: l.outcome || "OPEN",
    lostReason: l.lostReason ?? null,
    source: l.source || "walk_in",
    sourceCampaign: l.sourceCampaign ?? null,
    referrerStudentId: l.referrerStudentId ?? null,
    priority: l.priority || "WARM",
    score: l.score ?? 50,
    preferredShiftId: l.preferredShiftId ?? null,
    preferredShiftName: l.preferredShiftName ?? null,
    preferredSeatType: l.preferredSeatType ?? null,
    preferredZone: l.preferredZone ?? null,
    preferredPlanId: l.preferredPlanId ?? null,
    examGoal: l.examGoal ?? null,
    expectedJoinDate: l.expectedJoinDate ?? null,
    budgetPaise: l.budgetPaise ?? null,
    assignedStaffId: l.assignedStaffId ?? null,
    assignedStaffName: l.assignedStaffName ?? null,
    nextActionType: l.nextActionType ?? null,
    nextActionAt: l.nextActionAt ?? null,
    lastContactedAt: l.lastContactedAt ?? null,
    visitScheduledAt: l.visitScheduledAt ?? null,
    visitedAt: l.visitedAt ?? null,
    seatHoldId: l.seatHoldId ?? null,
    waitlistEntryId: l.waitlistEntryId ?? null,
    convertedStudentId: l.convertedStudentId ?? null,
    convertedAt: l.convertedAt ?? null,
    notes: l.notes || "",
    customFieldsJson: JSON.stringify(l.customFields ?? {}),
    whatsappOptIn: l.whatsappOptIn !== false,
    consentGivenAt: l.consentGivenAt ?? null,
    privacyNoticeVersion: l.privacyNoticeVersion ?? null,
    isMinorSuspected: Boolean(l.isMinorSuspected),
    guardianPhone: l.guardianPhone ?? null,
    isArchived: Boolean(l.isArchived),
    archivedAt: l.archivedAt ?? null,
    createdByUserId: l.createdByUserId ?? null,
    createdByName: l.createdByName || "",
    createdAt: toDateOrNow(l.createdAt),
  };
}

function buildLeadActivityPayload(a: LeadActivity) {
  return {
    id: a.id,
    tenantId: a.tenantId,
    branchId: a.branchId ?? null,
    leadId: a.leadId,
    type: a.type,
    outcome: a.outcome ?? null,
    summary: a.summary,
    metadataJson: JSON.stringify(a.metadata ?? {}),
    actorUserId: a.actorUserId ?? null,
    actorName: a.actorName || "",
    createdAt: toDateOrNow(a.createdAt),
  };
}

function buildLeadTaskPayload(lt: LeadTask) {
  return {
    id: lt.id,
    tenantId: lt.tenantId,
    branchId: lt.branchId ?? null,
    leadId: lt.leadId,
    title: lt.title,
    kind: lt.kind || "CALL",
    dueAt: lt.dueAt,
    assignedStaffId: lt.assignedStaffId ?? null,
    assignedStaffName: lt.assignedStaffName ?? null,
    status: lt.status || "OPEN",
    completedAt: lt.completedAt ?? null,
    completedBy: lt.completedBy ?? null,
    notes: lt.notes || "",
    createdAt: toDateOrNow(lt.createdAt),
  };
}

function canonicalString(obj: unknown): string {
  return JSON.stringify(obj);
}

const globalForRepoFlags = globalThis as unknown as {
  __studyspaceRepoFlags?: { supportsUnifiedSnapshotQuery: boolean };
};

function getRepoFlags() {
  if (!globalForRepoFlags.__studyspaceRepoFlags) {
    globalForRepoFlags.__studyspaceRepoFlags = {
      supportsUnifiedSnapshotQuery: true,
    };
  }
  return globalForRepoFlags.__studyspaceRepoFlags;
}

/**
 * Loads the full normalized database state from PostgreSQL via Prisma.
 * Returns null if PostgreSQL has never been initialized (zero tenants and zero users).
 */
export async function loadDatabaseFromPrisma(): Promise<StudySpaceDatabase | null> {
  const prisma = getRepoPrisma();

  const canUseSingleSnapshotQuery =
    !prismaOverrideForTest &&
    typeof (prisma as { $queryRaw?: unknown }).$queryRaw === "function";

  let tenantRows,
    userRows,
    branchRows,
    shiftRows,
    planRows,
    seatRows,
    roomLayoutRows,
    studentRows,
    membershipRows,
    paymentRows,
    attendanceRows,
    expenseRows,
    closingRows,
    lockerRows,
    waitlistRows,
    consentRows,
    auditLogRows,
    idempotencyRows,
    leadRows,
    counterRows,
    seatAssignmentRows,
    pauseRecordRows,
    activeSessionRows,
    dailySummaryRows: Array<{
      id: string;
      tenantId: string;
      branchId: string | null;
      businessDate: string;
      totalCollectionPaise: number;
      cashPaise: number;
      upiPaise: number;
      cardPaise: number;
      bankPaise: number;
      expensesPaise: number;
      activeStudentsCount: number;
      checkInsCount: number;
      occupiedSeatsCount: number;
      totalSeatsCount: number;
      occupancyPercent: number;
      updatedAt: Date | string;
    }> = [],
    focusEventRows: Array<{
      id: string;
      tenantId: string;
      branchId: string | null;
      userId: string;
      ruleId: string;
      eventType: string;
      countAtTime: number;
      createdAt: Date | string;
    }> = [],
    studentLeadRows: Array<{
      id: string;
      tenantId: string;
      branchId: string | null;
      leadCode: string;
      fullName: string;
      phone: string;
      rawPhone: string;
      altPhone: string | null;
      email: string | null;
      stage: string;
      outcome: string;
      lostReason: string | null;
      source: string;
      sourceCampaign: string | null;
      referrerStudentId: string | null;
      priority: string;
      score: number;
      preferredShiftId: string | null;
      preferredShiftName: string | null;
      preferredSeatType: string | null;
      preferredZone: string | null;
      preferredPlanId: string | null;
      examGoal: string | null;
      expectedJoinDate: string | null;
      budgetPaise: number | null;
      assignedStaffId: string | null;
      assignedStaffName: string | null;
      nextActionType: string | null;
      nextActionAt: string | null;
      lastContactedAt: string | null;
      visitScheduledAt: string | null;
      visitedAt: string | null;
      seatHoldId: string | null;
      waitlistEntryId: string | null;
      convertedStudentId: string | null;
      convertedAt: string | null;
      notes: string;
      customFieldsJson: string;
      whatsappOptIn: boolean;
      consentGivenAt: string | null;
      privacyNoticeVersion: string | null;
      isMinorSuspected: boolean;
      guardianPhone: string | null;
      isArchived: boolean;
      archivedAt: string | null;
      createdByUserId: string | null;
      createdByName: string;
      createdAt: Date | string;
      updatedAt: Date | string;
    }> = [],
    leadActivityRows: Array<{
      id: string;
      tenantId: string;
      branchId: string | null;
      leadId: string;
      type: string;
      outcome: string | null;
      summary: string;
      metadataJson: string;
      actorUserId: string | null;
      actorName: string;
      createdAt: Date | string;
    }> = [],
    leadTaskRows: Array<{
      id: string;
      tenantId: string;
      branchId: string | null;
      leadId: string;
      title: string;
      kind: string;
      dueAt: string;
      assignedStaffId: string | null;
      assignedStaffName: string | null;
      status: string;
      completedAt: string | null;
      completedBy: string | null;
      notes: string;
      createdAt: Date | string;
      updatedAt: Date | string;
    }> = [];

  if (canUseSingleSnapshotQuery) {
    type RawBundle = Record<string, unknown[]>;
    let snap: Record<string, never[]> = {};
    let loadedUnified = false;

    const repoFlags = getRepoFlags();
    if (repoFlags.supportsUnifiedSnapshotQuery) {
      try {
        const unifiedResult = await prisma.$queryRaw<Array<{ snapshot: RawBundle }>>`
          SELECT json_build_object(
            'tenants', COALESCE((SELECT json_agg(t ORDER BY t."createdAt" ASC) FROM "Tenant" t), '[]'::json),
            'users', COALESCE((SELECT json_agg(u ORDER BY u."createdAt" ASC) FROM "User" u), '[]'::json),
            'branches', COALESCE((SELECT json_agg(b ORDER BY b."createdAt" ASC) FROM "Branch" b), '[]'::json),
            'shifts', COALESCE((SELECT json_agg(s ORDER BY s."id" ASC) FROM "Shift" s), '[]'::json),
            'plans', COALESCE((SELECT json_agg(p ORDER BY p."durationDays" ASC) FROM "Plan" p), '[]'::json),
            'seats', COALESCE((SELECT json_agg(se ORDER BY se."floor" ASC, se."seatCode" ASC) FROM "Seat" se), '[]'::json),
            'roomLayouts', COALESCE((SELECT json_agg(rl ORDER BY rl."floor" ASC, rl."displayOrder" ASC, rl."id" ASC) FROM "RoomLayout" rl), '[]'::json),
            'students', COALESCE((SELECT json_agg(st ORDER BY st."createdAt" ASC) FROM "Student" st), '[]'::json),
            'memberships', COALESCE((SELECT json_agg(m ORDER BY m."createdAt" ASC) FROM "Membership" m), '[]'::json),
            'payments', COALESCE((SELECT json_agg(pm ORDER BY pm."recordedAt" DESC) FROM "Payment" pm), '[]'::json),
            'attendances', COALESCE((SELECT json_agg(a ORDER BY a."timestamp" DESC) FROM "Attendance" a), '[]'::json),
            'expenses', COALESCE((SELECT json_agg(e ORDER BY e."createdAt" DESC) FROM "Expense" e), '[]'::json),
            'closings', COALESCE((SELECT json_agg(dc ORDER BY dc."createdAt" DESC) FROM "DailyClosing" dc), '[]'::json),
            'lockers', COALESCE((SELECT json_agg(l ORDER BY l."lockerCode" ASC) FROM "Locker" l), '[]'::json),
            'waitlist', COALESCE((SELECT json_agg(w ORDER BY w."createdAt" DESC) FROM "WaitlistEntry" w), '[]'::json),
            'consents', COALESCE((SELECT json_agg(c ORDER BY c."givenAt" DESC) FROM "ConsentRecord" c), '[]'::json),
            'auditLogs', COALESCE((SELECT json_agg(al) FROM (SELECT * FROM "AuditLog" ORDER BY "timestamp" DESC LIMIT 60) al), '[]'::json),
            'idempotency', COALESCE((SELECT json_agg(ir ORDER BY ir."createdAt" DESC) FROM "IdempotencyRecord" ir), '[]'::json),
            'leads', COALESCE((SELECT json_agg(lr ORDER BY lr."createdAt" DESC) FROM "LeadRequest" lr), '[]'::json),
            'counters', COALESCE((SELECT json_agg(tc ORDER BY tc."id" ASC) FROM "TenantCounter" tc), '[]'::json),
            'seatAssignments', COALESCE((SELECT json_agg(sa ORDER BY sa."assignedAt" DESC) FROM "SeatAssignment" sa), '[]'::json),
            'pauseRecords', COALESCE((SELECT json_agg(pr ORDER BY pr."createdAt" DESC) FROM "PauseRecord" pr), '[]'::json),
            'activeSessions', COALESCE((SELECT json_agg(asess ORDER BY asess."date" DESC) FROM "ActiveSession" asess), '[]'::json),
            'dailySummaries', COALESCE((SELECT json_agg(ds ORDER BY ds."businessDate" DESC) FROM "DailyBranchSummary" ds), '[]'::json),
            'focusEvents', COALESCE((SELECT json_agg(fe ORDER BY fe."createdAt" DESC) FROM "FocusEvent" fe), '[]'::json),
            'studentLeads', COALESCE((SELECT json_agg(sl ORDER BY sl."createdAt" DESC) FROM "StudentLead" sl), '[]'::json),
            'leadActivities', COALESCE((SELECT json_agg(la ORDER BY la."createdAt" DESC) FROM "LeadActivity" la), '[]'::json),
            'leadTasks', COALESCE((SELECT json_agg(lt ORDER BY lt."dueAt" ASC) FROM "LeadTask" lt), '[]'::json),
            '__wmBase', concat_ws('|',
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Tenant"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Branch"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "User"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Student"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Membership"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Seat"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Plan"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Shift"),
              (SELECT COALESCE(MAX("recordedAt")::text, '') FROM "Payment"),
              (SELECT COALESCE(MAX("timestamp")::text, '') FROM "Attendance"),
              (SELECT COALESCE(MAX("timestamp")::text, '') FROM "AuditLog"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "RoomLayout"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "Locker"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "WaitlistEntry"),
              (SELECT COALESCE(MAX("createdAt")::text, '') FROM "Expense"),
              (SELECT COALESCE(MAX("createdAt")::text, '') FROM "DailyClosing"),
              (SELECT COALESCE(MAX("createdAt")::text, '') FROM "IdempotencyRecord"),
              (SELECT COUNT(*)::text FROM "ActiveSession"),
              (SELECT COUNT(*)::text FROM "PauseRecord"),
              (SELECT COUNT(*)::text FROM "LeadRequest"),
              (SELECT COUNT(*)::text FROM "ConsentRecord"),
              (SELECT COALESCE(SUM("value")::text, '0') FROM "TenantCounter")
            ),
            '__wmLeads', concat_ws('|',
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "StudentLead"),
              (SELECT COUNT(*)::text FROM "LeadActivity"),
              (SELECT COALESCE(MAX("updatedAt")::text, '') FROM "LeadTask")
            )
          ) AS snapshot
        `;
        snap = (unifiedResult[0]?.snapshot ?? {}) as Record<string, never[]>;
        dailySummaryRows = snap.dailySummaries ?? [];
        focusEventRows = snap.focusEvents ?? [];
        studentLeadRows = snap.studentLeads ?? [];
        leadActivityRows = snap.leadActivities ?? [];
        leadTaskRows = snap.leadTasks ?? [];
        hasPostgresLeadTables = true;
        loadedUnified = true;
        const wmBase = (snap as unknown as { __wmBase?: string }).__wmBase;
        const wmLeads = (snap as unknown as { __wmLeads?: string }).__wmLeads;
        lastLoadedPgWatermark =
          wmBase && wmLeads ? `${wmBase}|${wmLeads}` : wmBase ?? null;
      } catch {
        repoFlags.supportsUnifiedSnapshotQuery = false;
      }
    }

    if (!loadedUnified) {
      const [rawResult, optSummaryRes, optLeadsRes] = await Promise.all([
        prisma.$queryRaw<Array<{ snapshot: RawBundle }>>`
          SELECT json_build_object(
            'tenants', COALESCE((SELECT json_agg(t ORDER BY t."createdAt" ASC) FROM "Tenant" t), '[]'::json),
            'users', COALESCE((SELECT json_agg(u ORDER BY u."createdAt" ASC) FROM "User" u), '[]'::json),
            'branches', COALESCE((SELECT json_agg(b ORDER BY b."createdAt" ASC) FROM "Branch" b), '[]'::json),
            'shifts', COALESCE((SELECT json_agg(s ORDER BY s."id" ASC) FROM "Shift" s), '[]'::json),
            'plans', COALESCE((SELECT json_agg(p ORDER BY p."durationDays" ASC) FROM "Plan" p), '[]'::json),
            'seats', COALESCE((SELECT json_agg(se ORDER BY se."floor" ASC, se."seatCode" ASC) FROM "Seat" se), '[]'::json),
            'roomLayouts', COALESCE((SELECT json_agg(rl ORDER BY rl."floor" ASC, rl."displayOrder" ASC, rl."id" ASC) FROM "RoomLayout" rl), '[]'::json),
            'students', COALESCE((SELECT json_agg(st ORDER BY st."createdAt" ASC) FROM "Student" st), '[]'::json),
            'memberships', COALESCE((SELECT json_agg(m ORDER BY m."createdAt" ASC) FROM "Membership" m), '[]'::json),
            'payments', COALESCE((SELECT json_agg(pm ORDER BY pm."recordedAt" DESC) FROM "Payment" pm), '[]'::json),
            'attendances', COALESCE((SELECT json_agg(a ORDER BY a."timestamp" DESC) FROM "Attendance" a), '[]'::json),
            'expenses', COALESCE((SELECT json_agg(e ORDER BY e."createdAt" DESC) FROM "Expense" e), '[]'::json),
            'closings', COALESCE((SELECT json_agg(dc ORDER BY dc."createdAt" DESC) FROM "DailyClosing" dc), '[]'::json),
            'lockers', COALESCE((SELECT json_agg(l ORDER BY l."lockerCode" ASC) FROM "Locker" l), '[]'::json),
            'waitlist', COALESCE((SELECT json_agg(w ORDER BY w."createdAt" DESC) FROM "WaitlistEntry" w), '[]'::json),
            'consents', COALESCE((SELECT json_agg(c ORDER BY c."givenAt" DESC) FROM "ConsentRecord" c), '[]'::json),
            'auditLogs', COALESCE((SELECT json_agg(al) FROM (SELECT * FROM "AuditLog" ORDER BY "timestamp" DESC LIMIT 60) al), '[]'::json),
            'idempotency', COALESCE((SELECT json_agg(ir ORDER BY ir."createdAt" DESC) FROM "IdempotencyRecord" ir), '[]'::json),
            'leads', COALESCE((SELECT json_agg(lr ORDER BY lr."createdAt" DESC) FROM "LeadRequest" lr), '[]'::json),
            'counters', COALESCE((SELECT json_agg(tc ORDER BY tc."id" ASC) FROM "TenantCounter" tc), '[]'::json),
            'seatAssignments', COALESCE((SELECT json_agg(sa ORDER BY sa."assignedAt" DESC) FROM "SeatAssignment" sa), '[]'::json),
            'pauseRecords', COALESCE((SELECT json_agg(pr ORDER BY pr."createdAt" DESC) FROM "PauseRecord" pr), '[]'::json),
            'activeSessions', COALESCE((SELECT json_agg(asess ORDER BY asess."date" DESC) FROM "ActiveSession" asess), '[]'::json)
          ) AS snapshot
        `,
        prisma
          .$queryRaw<
            Array<{ summaries: typeof dailySummaryRows; events: typeof focusEventRows }>
          >`
            SELECT
              COALESCE((SELECT json_agg(ds ORDER BY ds."businessDate" DESC) FROM "DailyBranchSummary" ds), '[]'::json) AS summaries,
              COALESCE((SELECT json_agg(fe ORDER BY fe."createdAt" DESC) FROM "FocusEvent" fe), '[]'::json) AS events
          `
          .catch(() => null),
        prisma
          .$queryRaw<
            Array<{
              studentLeads: typeof studentLeadRows;
              leadActivities: typeof leadActivityRows;
              leadTasks: typeof leadTaskRows;
            }>
          >`
            SELECT
              COALESCE((SELECT json_agg(sl ORDER BY sl."createdAt" DESC) FROM "StudentLead" sl), '[]'::json) AS "studentLeads",
              COALESCE((SELECT json_agg(la ORDER BY la."createdAt" DESC) FROM "LeadActivity" la), '[]'::json) AS "leadActivities",
              COALESCE((SELECT json_agg(lt ORDER BY lt."dueAt" ASC) FROM "LeadTask" lt), '[]'::json) AS "leadTasks"
          `
          .catch(() => null),
      ]);

      snap = (rawResult[0]?.snapshot ?? {}) as Record<string, never[]>;
      dailySummaryRows = optSummaryRes?.[0]?.summaries ?? [];
      focusEventRows = optSummaryRes?.[0]?.events ?? [];
      if (optLeadsRes) {
        studentLeadRows = optLeadsRes[0]?.studentLeads ?? [];
        leadActivityRows = optLeadsRes[0]?.leadActivities ?? [];
        leadTaskRows = optLeadsRes[0]?.leadTasks ?? [];
        hasPostgresLeadTables = true;
      } else {
        studentLeadRows = [];
        leadActivityRows = [];
        leadTaskRows = [];
        hasPostgresLeadTables = false;
      }
    }

    tenantRows = snap.tenants ?? [];
    userRows = snap.users ?? [];
    branchRows = snap.branches ?? [];
    shiftRows = snap.shifts ?? [];
    planRows = snap.plans ?? [];
    seatRows = snap.seats ?? [];
    roomLayoutRows = snap.roomLayouts ?? [];
    studentRows = snap.students ?? [];
    membershipRows = snap.memberships ?? [];
    paymentRows = snap.payments ?? [];
    attendanceRows = snap.attendances ?? [];
    expenseRows = snap.expenses ?? [];
    closingRows = snap.closings ?? [];
    lockerRows = snap.lockers ?? [];
    waitlistRows = snap.waitlist ?? [];
    consentRows = snap.consents ?? [];
    auditLogRows = snap.auditLogs ?? [];
    idempotencyRows = snap.idempotency ?? [];
    leadRows = snap.leads ?? [];
    counterRows = snap.counters ?? [];
    seatAssignmentRows = snap.seatAssignments ?? [];
    pauseRecordRows = snap.pauseRecords ?? [];
    activeSessionRows = snap.activeSessions ?? [];
  } else {
    [
      tenantRows,
      userRows,
      branchRows,
      shiftRows,
      planRows,
      seatRows,
      roomLayoutRows,
      studentRows,
      membershipRows,
      paymentRows,
      attendanceRows,
      expenseRows,
      closingRows,
      lockerRows,
      waitlistRows,
      consentRows,
      auditLogRows,
      idempotencyRows,
      leadRows,
      counterRows,
      seatAssignmentRows,
      pauseRecordRows,
      activeSessionRows,
    ] = await Promise.all([
      prisma.tenant.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.branch.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.shift.findMany({ orderBy: { id: "asc" } }),
      prisma.plan.findMany({ orderBy: { durationDays: "asc" } }),
      prisma.seat.findMany({ orderBy: [{ floor: "asc" }, { seatCode: "asc" }] }),
      prisma.roomLayout.findMany({
        orderBy: [{ floor: "asc" }, { displayOrder: "asc" }, { id: "asc" }],
      }),
      prisma.student.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.membership.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.payment.findMany({ orderBy: { recordedAt: "desc" } }),
      prisma.attendance.findMany({ orderBy: { timestamp: "desc" } }),
      prisma.expense.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.dailyClosing.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.locker.findMany({ orderBy: { lockerCode: "asc" } }),
      prisma.waitlistEntry.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.consentRecord.findMany({ orderBy: { givenAt: "desc" } }),
      prisma.auditLog.findMany({ orderBy: { timestamp: "desc" }, take: HOT_AUDIT_LOG_WINDOW }),
      prisma.idempotencyRecord.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.leadRequest.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.tenantCounter.findMany({ orderBy: { id: "asc" } }),
      prisma.seatAssignment.findMany({ orderBy: { assignedAt: "desc" } }),
      prisma.pauseRecord.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.activeSession.findMany({ orderBy: { date: "desc" } }),
    ]);
  }

  if (tenantRows.length === 0 && userRows.length === 0) {
    baselineSnapshot = createEmptySnapshot();
    hasLoadedBaseline = false;
    confirmedEmptyDb = true;
    return null;
  }

  const nextSnapshot = createEmptySnapshot();

  const tenants: Tenant[] = tenantRows.map((row) => {
    const t: Tenant = {
      id: row.id,
      name: row.name,
      ...(row.slug && row.slug !== row.id ? { slug: row.slug } : {}),
      code: row.code || row.receiptPrefix || "LIB",
      ...(row.address ? { address: row.address } : {}),
      ...(row.phone ? { phone: row.phone } : {}),
      ...(row.email ? { email: row.email } : {}),
      status: row.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
      subscriptionPlan:
        row.subscriptionPlan === "BASIC" || row.subscriptionPlan === "ENTERPRISE"
          ? row.subscriptionPlan
          : "PRO",
      timezone: row.timezone || "Asia/Kolkata",
      receiptPrefix: row.receiptPrefix || row.code || "LIB",
      ...(row.ownerPinHash ? { ownerPinHash: row.ownerPinHash } : {}),
      ...(row.trialEndsAt ? { trialEndsAt: row.trialEndsAt } : {}),
      createdAt: toIsoString(row.createdAt),
    };
    nextSnapshot.tenants.set(t.id, canonicalString(buildTenantPayload(t)));
    return t;
  });

  const users: User[] = userRows.map((row) => {
    const rawUserPrefs = safeParseJson<Record<string, unknown>>(
      (row as { dashboardPrefsJson?: string }).dashboardPrefsJson
    );
    const hydratedAvatarUrl =
      typeof rawUserPrefs?._avatarUrl === "string" && rawUserPrefs._avatarUrl.trim()
        ? rawUserPrefs._avatarUrl.trim()
        : undefined;
    const cleanDashboardPrefs = rawUserPrefs
      ? (Object.fromEntries(
          Object.entries(rawUserPrefs).filter(
            ([k]) => k !== "_avatarUrl" && k !== "_mustChangePassword"
          )
        ) as UserDashboardPrefs)
      : undefined;
    const u: User = {
      id: row.id,
      email: row.email,
      ...(row.phone ? { phone: row.phone } : {}),
      fullName: row.name,
      role: row.role as UserRole,
      tenantId: row.tenantId,
      defaultBranchId: row.defaultBranchId ?? null,
      branchAccessMode:
        row.branchAccessMode === "MULTI_BRANCH" ? "MULTI_BRANCH" : "LOCKED",
      ...(safeParseJsonRecord(row.permissionOverridesJson)
        ? { permissionOverrides: safeParseJsonRecord(row.permissionOverridesJson) }
        : {}),
      ...(row.passwordHash ? { passwordHash: row.passwordHash } : {}),
      tokenVersion: row.tokenVersion ?? 0,
      ...(rawUserPrefs?._mustChangePassword === true
        ? { mustChangePassword: true }
        : {}),
      ...(cleanDashboardPrefs && Object.keys(cleanDashboardPrefs).length > 0
        ? { dashboardPrefs: cleanDashboardPrefs }
        : {}),
      ...(hydratedAvatarUrl ? { avatarUrl: hydratedAvatarUrl } : {}),
      status: row.isActive ? "ACTIVE" : "INACTIVE",
    };
    nextSnapshot.users.set(u.id, canonicalString(buildUserPayload(u)));
    return u;
  });

  const fallbackTenantId = tenants[0]?.id || "platform";

  const branches: Branch[] = branchRows.map((row) => {
    const amenities = safeParseJsonArray<string>(row.amenitiesJson);
    const rawFocusRules = safeParseJson<Record<string, unknown>>(
      (row as { focusRulesConfigJson?: string }).focusRulesConfigJson
    );
    const rawRenewalPolicy = rawFocusRules?._renewalStartPolicy;
    const rawPausePolicy = rawFocusRules?._pauseSeatPolicy;
    const rawPublicConfig =
      rawFocusRules?._publicConfig && typeof rawFocusRules._publicConfig === "object"
        ? (rawFocusRules._publicConfig as {
            slug?: string;
            previousSlugs?: Branch["previousSlugs"];
            publicStatus?: Branch["publicStatus"];
            reopeningDate?: string;
            selfAdmissionMode?: Branch["selfAdmissionMode"];
            availabilityDisplay?: Branch["availabilityDisplay"];
            pendingAdmissionHours?: number;
            ownerPhoneVerified?: boolean;
            mapPinConfirmed?: boolean;
            safetyAccuracyConfirmedAt?: string;
            safetyProofs?: Branch["safetyProofs"];
            publicBio?: string;
            safetyBadges?: string[];
            acousticZones?: Branch["acousticZones"];
            publicRules?: string[];
            photos?: Branch["photos"];
          })
        : undefined;
    const cleanFocusRules = rawFocusRules
      ? (Object.fromEntries(
          Object.entries(rawFocusRules).filter(
            ([k]) =>
              k !== "_renewalStartPolicy" &&
              k !== "_pauseSeatPolicy" &&
              k !== "_publicConfig" &&
              k !== "_planMeta" &&
              k !== "_leadsConfig" &&
              k !== "_leadsData" &&
              k !== "_tenantBrand"
          )
        ) as FocusRulesConfig)
      : undefined;
    const hydratedBranchSlug =
      ((row as { slug?: string | null }).slug || rawPublicConfig?.slug || "")
        .trim()
        .toLowerCase() || undefined;
    const b: Branch = {
      id: row.id,
      tenantId: row.tenantId,
      name: row.name,
      code: row.code,
      ...(hydratedBranchSlug ? { slug: hydratedBranchSlug } : {}),
      ...(Array.isArray(rawPublicConfig?.previousSlugs) && rawPublicConfig.previousSlugs.length > 0
        ? { previousSlugs: rawPublicConfig.previousSlugs }
        : {}),
      ...(rawPublicConfig?.publicStatus ? { publicStatus: rawPublicConfig.publicStatus } : {}),
      ...(rawPublicConfig?.reopeningDate ? { reopeningDate: rawPublicConfig.reopeningDate } : {}),
      ...(rawPublicConfig?.selfAdmissionMode
        ? { selfAdmissionMode: rawPublicConfig.selfAdmissionMode }
        : {}),
      ...(rawPublicConfig?.availabilityDisplay
        ? { availabilityDisplay: rawPublicConfig.availabilityDisplay }
        : {}),
      ...(typeof rawPublicConfig?.pendingAdmissionHours === "number"
        ? { pendingAdmissionHours: rawPublicConfig.pendingAdmissionHours }
        : {}),
      ...(rawPublicConfig?.ownerPhoneVerified ? { ownerPhoneVerified: true } : {}),
      ...(rawPublicConfig?.mapPinConfirmed ? { mapPinConfirmed: true } : {}),
      ...(rawPublicConfig?.safetyAccuracyConfirmedAt
        ? { safetyAccuracyConfirmedAt: rawPublicConfig.safetyAccuracyConfirmedAt }
        : {}),
      ...(rawPublicConfig?.safetyProofs ? { safetyProofs: rawPublicConfig.safetyProofs } : {}),
      ...(rawPublicConfig?.publicBio ? { publicBio: rawPublicConfig.publicBio } : {}),
      ...(row.address ? { address: row.address } : {}),
      ...(row.phone ? { phone: row.phone } : {}),
      ...(row.mapUrl ? { mapUrl: row.mapUrl } : {}),
      ...(amenities.length > 0 ? { amenities } : {}),
      ...(Array.isArray(rawPublicConfig?.safetyBadges) && rawPublicConfig.safetyBadges.length > 0
        ? { safetyBadges: rawPublicConfig.safetyBadges }
        : {}),
      ...(Array.isArray(rawPublicConfig?.acousticZones) && rawPublicConfig.acousticZones.length > 0
        ? { acousticZones: rawPublicConfig.acousticZones }
        : {}),
      ...(Array.isArray(rawPublicConfig?.publicRules) && rawPublicConfig.publicRules.length > 0
        ? { publicRules: rawPublicConfig.publicRules }
        : {}),
      ...(Array.isArray(rawPublicConfig?.photos) && rawPublicConfig.photos.length > 0
        ? { photos: rawPublicConfig.photos }
        : {}),
      openingHours: row.openingHours,
      receiptPrefix: row.receiptPrefix,
      ...(row.receiptFooter ? { receiptFooter: row.receiptFooter } : {}),
      ...(row.gstin ? { gstin: row.gstin } : {}),
      gracePeriodDays: row.gracePeriodDays,
      expiringWindowDays: row.expiringWindowDays,
      seatHoldMinutes: row.seatHoldMinutes,
      ...((row as { dailyClosingCutoffTime?: string }).dailyClosingCutoffTime
        ? { dailyClosingCutoffTime: (row as { dailyClosingCutoffTime?: string }).dailyClosingCutoffTime }
        : {}),
      ...(rawRenewalPolicy === "TODAY" || rawRenewalPolicy === "OLD_END_DATE"
        ? { renewalStartPolicy: rawRenewalPolicy }
        : {}),
      ...(rawPausePolicy === "HOLD_SEAT" || rawPausePolicy === "RELEASE_SEAT"
        ? { pauseSeatPolicy: rawPausePolicy }
        : {}),
      ...(cleanFocusRules && Object.keys(cleanFocusRules).length > 0
        ? { focusRulesConfig: cleanFocusRules }
        : {}),
      ...(row.refundPolicy ? { refundPolicy: row.refundPolicy } : {}),
      isDefault: row.isDefault,
      isActive: row.isActive,
      createdAt: toIsoString(row.createdAt),
    };
    nextSnapshot.branches.set(b.id, canonicalString(buildBranchPayload(b)));
    return b;
  });

  // Hydrate tenant-level renewal/pause policy & leadsConfig from default branch if persisted there
  const fallbackLeadDataByTenant = new Map<
    string,
    {
      studentLeads?: StudentLead[];
      leadActivities?: LeadActivity[];
      leadTasks?: LeadTask[];
    }
  >();
  for (const row of branchRows) {
    const rawRules = safeParseJson<Record<string, unknown>>(
      (row as { focusRulesConfigJson?: string }).focusRulesConfigJson
    );
    if (rawRules?._leadsConfig && typeof rawRules._leadsConfig === "object") {
      const tObj = tenants.find((t) => t.id === row.tenantId);
      if (tObj && !tObj.leadsConfig) {
        tObj.leadsConfig = rawRules._leadsConfig as LeadsConfig;
      }
    }
    if (rawRules?._tenantBrand && typeof rawRules._tenantBrand === "object") {
      const tObj = tenants.find((t) => t.id === row.tenantId);
      const brandMeta = rawRules._tenantBrand as {
        bannerUrl?: unknown;
        logoUrl?: unknown;
      };
      if (tObj) {
        if (typeof brandMeta.bannerUrl === "string" && brandMeta.bannerUrl.trim() && !tObj.bannerUrl) {
          tObj.bannerUrl = brandMeta.bannerUrl.trim();
        }
        if (typeof brandMeta.logoUrl === "string" && brandMeta.logoUrl.trim() && !tObj.logoUrl) {
          tObj.logoUrl = brandMeta.logoUrl.trim();
        }
      }
    }
    if (!hasPostgresLeadTables && rawRules?._leadsData && typeof rawRules._leadsData === "object") {
      fallbackLeadDataByTenant.set(
        row.tenantId,
        rawRules._leadsData as {
          studentLeads?: StudentLead[];
          leadActivities?: LeadActivity[];
          leadTasks?: LeadTask[];
        }
      );
    }
  }
  for (const tenant of tenants) {
    const defBranch =
      branches.find((b) => b.tenantId === tenant.id && b.isDefault) ??
      branches.find((b) => b.tenantId === tenant.id);
    if (defBranch?.renewalStartPolicy) {
      tenant.renewalStartPolicy = defBranch.renewalStartPolicy;
    }
    if (defBranch?.pauseSeatPolicy) {
      tenant.pauseSeatPolicy = defBranch.pauseSeatPolicy;
    }
  }

  const planMetaById = new Map<string, Record<string, unknown>>();
  const shiftMetaById = new Map<string, Record<string, unknown>>();
  const studentMetaById = new Map<string, Record<string, unknown>>();
  const hydratedOtpChallenges: OtpChallenge[] = [];
  const hydratedStudentSessions: StudentSession[] = [];
  const hydratedStudentDevices: StudentDevice[] = [];
  const hydratedActivationLinks: ActivationLink[] = [];
  const hydratedStudentRequests: StudentRequest[] = [];
  const hydratedNotices: Notice[] = [];
  const hydratedNotificationLogs: NotificationLog[] = [];
  const hydratedPaymentOrders: PaymentOrder[] = [];
  const hydratedGuardianLinks: GuardianLink[] = [];
  const hydratedWebAuthnCreds: WebAuthnCredential[] = [];
  const hydratedErasureRequests: ErasureRequest[] = [];
  const hydratedStudentAppSettings: StudentAppSettings[] = [];
  const seenChallengeIds = new Set<string>();
  for (const row of branchRows) {
    const rawRules = safeParseJson<Record<string, unknown>>(
      (row as { focusRulesConfigJson?: string }).focusRulesConfigJson
    );
    const metaMap = rawRules?._planMeta;
    if (metaMap && typeof metaMap === "object" && !Array.isArray(metaMap)) {
      for (const [planId, meta] of Object.entries(metaMap as Record<string, unknown>)) {
        if (meta && typeof meta === "object" && !Array.isArray(meta)) {
          planMetaById.set(planId, meta as Record<string, unknown>);
        }
      }
    }
    const shiftMap = rawRules?._shiftMeta;
    if (shiftMap && typeof shiftMap === "object" && !Array.isArray(shiftMap)) {
      for (const [shiftId, meta] of Object.entries(shiftMap as Record<string, unknown>)) {
        if (meta && typeof meta === "object" && !Array.isArray(meta)) {
          shiftMetaById.set(shiftId, meta as Record<string, unknown>);
        }
      }
    }
    const stuMetaMap = rawRules?._studentMeta;
    if (stuMetaMap && typeof stuMetaMap === "object" && !Array.isArray(stuMetaMap)) {
      for (const [stuId, meta] of Object.entries(stuMetaMap as Record<string, unknown>)) {
        if (meta && typeof meta === "object" && !Array.isArray(meta)) {
          studentMetaById.set(stuId, meta as Record<string, unknown>);
        }
      }
    }
    const appData = rawRules?._studentAppData;
    if (appData && typeof appData === "object" && !Array.isArray(appData)) {
      const d = appData as Record<string, unknown>;
      if (Array.isArray(d.otpChallenges)) {
        for (const ch of d.otpChallenges as OtpChallenge[]) {
          if (ch?.id && !seenChallengeIds.has(ch.id)) {
            seenChallengeIds.add(ch.id);
            hydratedOtpChallenges.push(ch);
          }
        }
      }
      if (Array.isArray(d.studentSessions)) {
        hydratedStudentSessions.push(...(d.studentSessions as StudentSession[]));
      }
      if (Array.isArray(d.studentDevices)) {
        hydratedStudentDevices.push(...(d.studentDevices as StudentDevice[]));
      }
      if (Array.isArray(d.activationLinks)) {
        hydratedActivationLinks.push(...(d.activationLinks as ActivationLink[]));
      }
      if (Array.isArray(d.studentRequests)) {
        hydratedStudentRequests.push(...(d.studentRequests as StudentRequest[]));
      }
      if (Array.isArray(d.notices)) {
        hydratedNotices.push(...(d.notices as Notice[]));
      }
      if (Array.isArray(d.notificationLogs)) {
        hydratedNotificationLogs.push(...(d.notificationLogs as NotificationLog[]));
      }
      if (Array.isArray(d.paymentOrders)) {
        hydratedPaymentOrders.push(...(d.paymentOrders as PaymentOrder[]));
      }
      if (Array.isArray(d.guardianLinks)) {
        hydratedGuardianLinks.push(...(d.guardianLinks as GuardianLink[]));
      }
      if (Array.isArray(d.webAuthnCredentials)) {
        hydratedWebAuthnCreds.push(...(d.webAuthnCredentials as WebAuthnCredential[]));
      }
      if (Array.isArray(d.erasureRequests)) {
        hydratedErasureRequests.push(...(d.erasureRequests as ErasureRequest[]));
      }
      if (d.settings && typeof d.settings === "object") {
        hydratedStudentAppSettings.push(d.settings as StudentAppSettings);
      }
    }
  }

  const shifts: Shift[] = sortShiftsChronologically(
    shiftRows.map((row) => {
      const sMeta = shiftMetaById.get(row.id) || {};
      const s: Shift = {
        id: row.id,
        tenantId: row.tenantId,
        ...(row.branchId ? { branchId: row.branchId } : {}),
        name: row.name,
        code: row.code,
        startTime: row.startTime,
        endTime: row.endTime,
        ...(row.crossesMidnight ? { crossesMidnight: true } : {}),
        ...(sMeta.isActive === false ? { isActive: false } : {}),
      };
      nextSnapshot.shifts.set(s.id, canonicalString(buildShiftPayload(s, fallbackTenantId)));
      return s;
    })
  );

  const plans: MembershipPlan[] = planRows.map((row) => {
    const meta = planMetaById.get(row.id) || {};
    const p: MembershipPlan = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      name: row.name,
      durationDays: row.durationDays,
      basePrice: paiseToRupees(row.basePricePaise),
      basePricePaise: row.basePricePaise,
      ...(typeof meta.shiftId === "string" ? { shiftId: meta.shiftId } : {}),
      ...(Array.isArray(meta.shiftIds)
        ? { shiftIds: meta.shiftIds.filter((v): v is string => typeof v === "string" && v.trim().length > 0) }
        : {}),
      ...(typeof meta.shiftName === "string" ? { shiftName: meta.shiftName } : {}),
      ...(meta.seatType === "ROTATIONAL" || meta.seatType === "RESERVED" ? { seatType: meta.seatType } : {}),
      ...(typeof meta.maxPauseDays === "number" ? { maxPauseDays: meta.maxPauseDays } : {}),
      ...(meta.billingMode === "CALENDAR_MONTH" || meta.billingMode === "FIXED_DAYS"
        ? { billingMode: meta.billingMode }
        : {}),
      ...(typeof meta.proRataFirstMonth === "boolean" ? { proRataFirstMonth: meta.proRataFirstMonth } : {}),
      ...(meta.roundingRule === "CEIL_RUPEE" ||
      meta.roundingRule === "FLOOR_RUPEE" ||
      meta.roundingRule === "NEAREST_RUPEE"
        ? { roundingRule: meta.roundingRule }
        : {}),
      ...(typeof meta.depositPaise === "number" ? { depositPaise: meta.depositPaise } : {}),
      ...(typeof meta.registrationFeePaise === "number"
        ? { registrationFeePaise: meta.registrationFeePaise }
        : {}),
      ...(row.savePercent !== null ? { savePercent: row.savePercent } : {}),
      ...(row.popular ? { popular: true } : {}),
      isActive: row.isActive,
    };
    nextSnapshot.plans.set(p.id, canonicalString(buildPlanPayload(p, fallbackTenantId)));
    return p;
  });

  const seats: Seat[] = seatRows.map((row) => {
    const s: Seat = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      ...(row.roomId ? { roomId: row.roomId } : {}),
      seatCode: row.seatCode,
      floor: row.floor,
      zone: (row.zone as SeatZone) || "AC_SILENT",
      ...(row.rowIndex !== null ? { rowIndex: row.rowIndex } : {}),
      ...(row.colIndex !== null ? { colIndex: row.colIndex } : {}),
      ...(row.rowLabel ? { rowLabel: row.rowLabel } : {}),
      isActive: row.isActive,
      type: row.type,
      status: row.status,
      ...(row.currentStudentId ? { currentStudentId: row.currentStudentId } : {}),
      ...(row.currentStudentName ? { currentStudentName: row.currentStudentName } : {}),
      ...(row.currentStudentPhone ? { currentStudentPhone: row.currentStudentPhone } : {}),
      ...(row.currentShiftId ? { currentShiftId: row.currentShiftId } : {}),
      ...(row.expiryDate ? { expiryDate: row.expiryDate } : {}),
      balanceDue: paiseToRupees(row.balanceDuePaise),
      balanceDuePaise: row.balanceDuePaise,
      ...(row.blockedReason ? { blockedReason: row.blockedReason } : {}),
    };
    nextSnapshot.seats.set(s.id, canonicalString(buildSeatPayload(s, fallbackTenantId)));
    return s;
  });

  const roomLayouts: RoomLayout[] = roomLayoutRows.map((row) => {
    const validDoor =
      row.doorPosition === 12 ||
      row.doorPosition === 3 ||
      row.doorPosition === 6 ||
      row.doorPosition === 9
        ? row.doorPosition
        : null;
    const r: RoomLayout = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      name: row.name,
      floor: row.floor,
      ...(row.zone ? { zone: row.zone } : {}),
      ...(validDoor ? { doorPosition: validDoor } : {}),
      ...(typeof row.displayOrder === "number" ? { displayOrder: row.displayOrder } : {}),
      rows: row.rows,
      cols: row.cols,
      aisleAfterCols: safeParseJsonArray<number>(row.aisleAfterColsJson),
      cells: safeParseJsonArray<RoomLayoutCell>(row.cellsJson),
      updatedAt: toIsoString(row.updatedAt),
    };
    nextSnapshot.roomLayouts.set(
      r.id,
      canonicalString(buildRoomLayoutPayload(r, fallbackTenantId))
    );
    return r;
  });

  const students: Student[] = studentRows.map((row) => {
    const activeMembership = safeParseJson<ActiveMembership>(row.activeMembershipJson);
    const pastMemberships = safeParseJsonArray<NonNullable<Student["pastMemberships"]>[number]>(
      row.pastMembershipsJson
    );
    const s: Student = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      studentCode: row.studentCode,
      fullName: row.fullName,
      phone: row.phone,
      email: row.email,
      ...(row.avatarUrl ? { avatarUrl: row.avatarUrl } : {}),
      status: (row.status as StudentStatus) || "ACTIVE",
      joinDate: row.joinDate,
      deposit: paiseToRupees(row.depositPaise),
      depositPaise: row.depositPaise,
      ...(activeMembership ? { activeMembership } : {}),
      pastMemberships,
      kycDocType: row.kycDocType,
      ...(row.emergencyContact ? { emergencyContact: row.emergencyContact } : {}),
      ...(row.dateOfBirth ? { dateOfBirth: row.dateOfBirth } : {}),
      ...(row.gender ? { gender: row.gender } : {}),
      ...(row.address ? { address: row.address } : {}),
      ...(row.examTarget ? { examTarget: row.examTarget } : {}),
      ...(row.guardianName ? { guardianName: row.guardianName } : {}),
      ...(row.guardianPhone ? { guardianPhone: row.guardianPhone } : {}),
      isMinor: row.isMinor,
      ...(row.notes ? { notes: row.notes } : {}),
      ...(studentMetaById.get(row.id) ?? {}),
    };
    nextSnapshot.students.set(
      s.id,
      canonicalString(buildStudentPayload(s, fallbackTenantId))
    );
    return s;
  });

  const planById = new Map(plans.map((p) => [p.id, p]));
  const shiftById = new Map(shifts.map((sh) => [sh.id, sh]));
  const seatById = new Map(seats.map((se) => [se.id, se]));
  const studentById = new Map(students.map((st) => [st.id, st]));

  const memberships: ActiveMembership[] = membershipRows.map((row) => {
    const student = studentById.get(row.studentId);
    const plan = planById.get(row.planId);
    const shift = shiftById.get(row.shiftId);
    const seat = seatById.get(row.seatId);
    const m: ActiveMembership = {
      id: row.id,
      planId: row.planId,
      planName: plan?.name || student?.activeMembership?.planName || "",
      shiftId: row.shiftId,
      shiftName: shift?.name || student?.activeMembership?.shiftName || "",
      seatId: row.seatId,
      seatCode: seat?.seatCode || student?.activeMembership?.seatCode || "",
      startDate: row.startDate,
      endDate: row.endDate,
      fee: paiseToRupees(row.feePaise),
      feePaise: row.feePaise,
      paidAmount: paiseToRupees(row.paidAmountPaise),
      paidAmountPaise: row.paidAmountPaise,
      balanceDue: paiseToRupees(row.balanceDuePaise),
      balanceDuePaise: row.balanceDuePaise,
      status:
        student?.activeMembership?.id === row.id
          ? student.activeMembership.status
          : row.status === "EXPIRED"
            ? "OVERDUE"
            : row.status === "GRACE"
              ? "GRACE"
              : row.status === "EXPIRING"
                ? "EXPIRING"
                : row.status === "PAUSED" || row.status === "FROZEN"
                  ? "PAUSED"
                  : row.status === "BLOCKED"
                    ? "BLOCKED"
                    : row.status === "EXITED"
                      ? "EXITED"
                      : row.status === "PENDING"
                        ? "PENDING"
                        : row.status === "ENQUIRY"
                          ? "ENQUIRY"
                          : "ACTIVE",
      studentId: row.studentId,
      ...(student?.fullName ? { studentName: student.fullName } : {}),
    };
    nextSnapshot.memberships.set(
      m.id,
      canonicalString(
        buildMembershipPayload(m, row.tenantId, row.branchId)
      )
    );
    return m;
  });

  const payments: PaymentTransaction[] = paymentRows.map((row) => {
    const p: PaymentTransaction = {
      id: row.id,
      tenantId: row.tenantId,
      receiptNo: row.receiptNo,
      studentId: row.studentId,
      studentName: row.studentName,
      studentPhone: row.studentPhone,
      amount: paiseToRupees(row.amountPaise),
      amountPaise: row.amountPaise,
      balanceRemaining: paiseToRupees(row.balanceRemainingPaise),
      balanceRemainingPaise: row.balanceRemainingPaise,
      method: row.method,
      transactionType: row.transactionType as PaymentTransactionType,
      ...(row.originalPaymentId ? { originalPaymentId: row.originalPaymentId } : {}),
      ...(row.idempotencyKey ? { idempotencyKey: row.idempotencyKey } : {}),
      ...(row.refId ? { refId: row.refId } : {}),
      date: toIsoString(row.recordedAt),
      ...(row.notes ? { notes: row.notes } : {}),
      planName: row.planName,
      seatCode: row.seatCode,
    };
    nextSnapshot.payments.set(p.id, canonicalString(buildPaymentPayload(p, row.tenantId)));
    return p;
  });

  const attendances: AttendanceRecord[] = attendanceRows.map((row) => {
    const a: AttendanceRecord = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      studentId: row.studentId,
      studentName: row.studentName,
      studentPhone: row.studentPhone,
      seatCode: row.seatCode,
      shiftId: row.shiftId || "",
      shiftName: row.shiftName,
      type: row.type,
      timestamp: row.timeLabel || toIsoString(row.timestamp),
      date: row.date || toIsoString(row.timestamp).slice(0, 10),
      ...(row.durationMinutes !== null ? { durationMinutes: row.durationMinutes } : {}),
      ...(row.overstayStatus ? { overstayStatus: row.overstayStatus as OverstayStatus } : {}),
      ...(row.overstayMinutes !== null ? { overstayMinutes: row.overstayMinutes } : {}),
      source: row.source === "QR_SCAN" ? "QR_SCAN" : "MANUAL",
      ...(row.idempotencyKey ? { idempotencyKey: row.idempotencyKey } : {}),
    };
    nextSnapshot.attendances.set(a.id, canonicalString(buildAttendancePayload(a, row.tenantId)));
    return a;
  });

  const expenses: Expense[] = expenseRows.map((row) => {
    const e: Expense = {
      id: row.id,
      tenantId: row.tenantId,
      category: (row.category as ExpenseCategory) || "OTHER",
      amount: paiseToRupees(row.amountPaise),
      amountPaise: row.amountPaise,
      date: row.expenseDate,
      ...(row.reference ? { reference: row.reference } : {}),
      description: row.description,
      recordedBy: row.recordedBy,
    };
    nextSnapshot.expenses.set(e.id, canonicalString(buildExpensePayload(e, row.tenantId)));
    return e;
  });

  const dailyClosings: DailyClosing[] = closingRows.map((row) => {
    const denominations = safeParseJson<CashDenominations>(row.denominationsJson);
    const [baseDate, scopePart] = row.closingDate.split("#");
    const inferredScope: DailyClosing["scope"] = scopePart?.startsWith("STAFF:")
      ? "STAFF"
      : row.branchId || scopePart?.startsWith("BRANCH:")
      ? "BRANCH"
      : "TENANT";
    const c: DailyClosing = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      scope: inferredScope,
      date: baseDate,
      systemCash: paiseToRupees(row.systemCashPaise),
      systemCashPaise: row.systemCashPaise,
      countedCash: paiseToRupees(row.countedCashPaise),
      countedCashPaise: row.countedCashPaise,
      variance: paiseToRupees(row.variancePaise),
      variancePaise: row.variancePaise,
      ...(denominations ? { denominations } : {}),
      cashAdmissionsPaise: row.cashAdmissionsPaise,
      cashDuesPaise: row.cashDuesPaise,
      cashRefundsPaise: row.cashRefundsPaise,
      ...(row.reason ? { reason: row.reason } : {}),
      closedBy: row.closedBy,
      ...(row.operatorId ? { closedByUserId: row.operatorId } : {}),
      ...(row.closedByRole ? { closedByRole: row.closedByRole as UserRole } : {}),
      timestamp: toIsoString(row.createdAt),
      createdAt: toIsoString(row.createdAt),
      ...(row.idempotencyKey ? { idempotencyKey: row.idempotencyKey } : {}),
      status:
        row.status === "VARIANCE_FLAGGED" ? "VARIANCE_FLAGGED" : "RECONCILED",
    };
    nextSnapshot.dailyClosings.set(
      c.id,
      canonicalString(buildDailyClosingPayload(c, row.tenantId))
    );
    return c;
  });

  const lockers: Locker[] = lockerRows.map((row) => {
    const l: Locker = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      lockerCode: row.lockerCode,
      floor: row.floor,
      rentPaise: row.rentPaise,
      depositPaise: row.depositPaise,
      status: (row.status as LockerStatus) || "AVAILABLE",
      keyStatus: (row.keyStatus as LockerKeyStatus) || "AT_DESK",
      ...(row.studentId ? { assignedStudentId: row.studentId } : {}),
      ...(row.assignedStudentName ? { assignedStudentName: row.assignedStudentName } : {}),
      ...(row.assignedAt ? { assignedAt: toIsoString(row.assignedAt) } : {}),
    };
    nextSnapshot.lockers.set(l.id, canonicalString(buildLockerPayload(l, row.tenantId)));
    return l;
  });

  const waitlist: WaitlistEntry[] = waitlistRows.map((row) => {
    const w: WaitlistEntry = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      studentName: row.studentName,
      phone: row.phone,
      preferredShiftId: row.preferredShiftId,
      ...(row.preferredFloor !== null ? { preferredFloor: row.preferredFloor } : {}),
      ...(row.preferredZone ? { preferredZone: row.preferredZone as SeatZone } : {}),
      status: (row.status as WaitlistStatus) || "WAITING",
      ...(row.notes ? { notes: row.notes } : {}),
      ...(row.leadId ? { leadId: row.leadId } : {}),
      createdAt: toIsoString(row.createdAt),
      ...(row.offeredAt ? { offeredAt: row.offeredAt } : {}),
    };
    nextSnapshot.waitlist.set(w.id, canonicalString(buildWaitlistPayload(w, row.tenantId)));
    return w;
  });

  const consentRecords: ConsentRecord[] = consentRows.map((row) => {
    const c: ConsentRecord = {
      id: row.id,
      tenantId: row.tenantId,
      studentId: row.studentId,
      purpose: row.purpose as ConsentRecord["purpose"],
      noticeVersion: row.noticeVersion,
      givenBy: row.givenBy,
      isGuardian: row.isGuardian,
      ...(row.guardianPhone ? { guardianPhone: row.guardianPhone } : {}),
      givenAt: toIsoString(row.givenAt),
      ...(row.withdrawnAt ? { withdrawnAt: toIsoString(row.withdrawnAt) } : {}),
    };
    nextSnapshot.consentRecords.set(
      c.id,
      canonicalString(buildConsentPayload(c, row.tenantId))
    );
    return c;
  });

  const loadedUserIds = new Set(users.map((u) => u.id));
  const auditLogs: AuditLog[] = auditLogRows.map((row) => {
    let details = row.reason || "";
    let reason: string | undefined;
    if (row.reason && row.reason.startsWith("{")) {
      const parsed = safeParseJson<{ details?: string; reason?: string }>(row.reason);
      if (parsed) {
        details = parsed.details || "";
        reason = parsed.reason;
      }
    }
    const a: AuditLog = {
      id: row.id,
      tenantId: row.tenantId,
      actorId: row.userId || "system",
      actorName: row.actorName,
      actorRole: (row.actorRole as UserRole) || "LIBRARY_OWNER",
      action: row.action as AuditAction,
      entityType: row.entityName as AuditLog["entityType"],
      entityId: row.entityId,
      timestamp: toIsoString(row.timestamp),
      details,
      ...(safeParseJson<Record<string, unknown>>(row.beforeState)
        ? { beforeState: safeParseJson<Record<string, unknown>>(row.beforeState) }
        : {}),
      ...(safeParseJson<Record<string, unknown>>(row.afterState)
        ? { afterState: safeParseJson<Record<string, unknown>>(row.afterState) }
        : {}),
      ...(reason ? { reason } : {}),
    };
    nextSnapshot.auditLogs.set(
      a.id,
      canonicalString(buildAuditLogPayload(a, loadedUserIds))
    );
    return a;
  });

  const idempotencyRecords: IdempotencyRecord[] = idempotencyRows.map((row) => {
    const rec: IdempotencyRecord = {
      key: row.key,
      tenantId: row.tenantId,
      scope: row.operation,
      ...(row.requestHash ? { requestHash: row.requestHash } : {}),
      statusCode: row.statusCode,
      responseBody: safeParseJson<Record<string, unknown>>(row.responseJson) ?? {},
      createdAt: toIsoString(row.createdAt),
      expiresAt: toIsoString(row.expiresAt ?? row.createdAt),
    };
    nextSnapshot.idempotencyRecords.set(
      `${rec.tenantId}:${rec.scope}:${rec.key}`,
      canonicalString(buildIdempotencyPayload(rec))
    );
    return rec;
  });

  const leads: LeadRequest[] = leadRows.map((row) => {
    const l: LeadRequest = {
      id: row.id,
      type: (row.type as LeadRequest["type"]) || "TRIAL_SIGNUP",
      status: (row.status as LeadRequest["status"]) || "NEW",
      fullName: row.fullName,
      libraryName: row.libraryName,
      city: row.city,
      phone: row.phone,
      ...(row.email ? { email: row.email } : {}),
      seatCount: row.seatCount,
      planInterest: row.planInterest,
      ...(row.notes ? { notes: row.notes } : {}),
      ...(row.tenantId ? { tenantId: row.tenantId } : {}),
      createdAt: toIsoString(row.createdAt),
    };
    nextSnapshot.leads.set(l.id, canonicalString(buildLeadPayload(l)));
    return l;
  });

  const counters: SequenceCounters = { receipts: {}, studentCodes: {} };
  for (const row of counterRows) {
    if (row.counterType === "RECEIPT") {
      counters.receipts[row.counterKey] = row.value;
    } else if (row.counterType === "STUDENT_CODE") {
      counters.studentCodes[row.counterKey] = row.value;
    }
    nextSnapshot.counters.set(
      row.id,
      canonicalString({
        id: row.id,
        tenantId: row.tenantId,
        counterType: row.counterType,
        counterKey: row.counterKey,
        value: row.value,
      })
    );
  }

  const seatAssignments: SeatAssignment[] = seatAssignmentRows.map((row) => {
    const sa: SeatAssignment = {
      id: row.id,
      tenantId: row.tenantId,
      seatId: row.seatId,
      seatCode: row.seatCode,
      studentId: row.studentId,
      studentName: row.studentName,
      membershipId: row.membershipId,
      shiftId: row.shiftId,
      shiftCode: row.shiftCode,
      startDate: row.startDate,
      endDate: row.endDate,
      status: (row.status as SeatAssignment["status"]) || "ACTIVE",
      assignedAt: row.assignedAt,
      ...(row.releasedAt ? { releasedAt: row.releasedAt } : {}),
      ...(row.reassignedToSeatId ? { reassignedToSeatId: row.reassignedToSeatId } : {}),
    };
    nextSnapshot.seatAssignments.set(
      sa.id,
      canonicalString(buildSeatAssignmentPayload(sa, row.tenantId))
    );
    return sa;
  });

  const pauseRecords: PauseRecord[] = pauseRecordRows.map((row) => {
    const pr: PauseRecord = {
      id: row.id,
      tenantId: row.tenantId,
      membershipId: row.membershipId,
      studentId: row.studentId,
      ...(row.studentName ? { studentName: row.studentName } : {}),
      pauseStartDate: row.pauseStartDate,
      expectedResumeDate: row.expectedResumeDate,
      ...(row.actualResumeDate ? { actualResumeDate: row.actualResumeDate } : {}),
      reason: row.reason,
      remainingDaysAtPause: row.remainingDaysAtPause,
      status: row.status === "RESUMED" ? "RESUMED" : "ACTIVE",
      approvedBy: row.approvedBy,
      createdAt: row.createdAt,
    };
    nextSnapshot.pauseRecords.set(
      pr.id,
      canonicalString(buildPauseRecordPayload(pr, row.tenantId))
    );
    return pr;
  });

  const activeSessions: ActiveSession[] = activeSessionRows.map((row) => {
    const as: ActiveSession = {
      tenantId: row.tenantId,
      studentId: row.studentId,
      studentName: row.studentName,
      seatCode: row.seatCode,
      ...(row.shiftId ? { shiftId: row.shiftId } : {}),
      shiftName: row.shiftName,
      ...(row.shiftEndTime ? { shiftEndTime: row.shiftEndTime } : {}),
      ...(row.scheduledEndIso ? { scheduledEndIso: row.scheduledEndIso } : {}),
      checkInTime: row.checkInTime,
      date: row.date,
      ...(row.elapsedMinutes !== null ? { elapsedMinutes: row.elapsedMinutes } : {}),
      isOverstaying: row.isOverstaying,
      ...(row.overstayStatus ? { overstayStatus: row.overstayStatus as OverstayStatus } : {}),
      ...(row.overstayMinutes !== null ? { overstayMinutes: row.overstayMinutes } : {}),
    };
    nextSnapshot.activeSessions.set(
      row.id,
      canonicalString(buildActiveSessionPayload(as, row.tenantId))
    );
    return as;
  });

  const dailySummaries: DailyBranchSummary[] = dailySummaryRows.map((row) => {
    const summary: DailyBranchSummary = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      businessDate: row.businessDate,
      totalCollectionPaise: row.totalCollectionPaise ?? 0,
      cashPaise: row.cashPaise ?? 0,
      upiPaise: row.upiPaise ?? 0,
      cardPaise: row.cardPaise ?? 0,
      bankPaise: row.bankPaise ?? 0,
      expensesPaise: row.expensesPaise ?? 0,
      activeStudentsCount: row.activeStudentsCount ?? 0,
      checkInsCount: row.checkInsCount ?? 0,
      occupiedSeatsCount: row.occupiedSeatsCount ?? 0,
      totalSeatsCount: row.totalSeatsCount ?? 0,
      occupancyPercent: row.occupancyPercent ?? 0,
      updatedAt: toIsoString(row.updatedAt),
    };
    nextSnapshot.dailySummaries.set(
      summary.id,
      canonicalString({
        id: summary.id,
        tenantId: summary.tenantId,
        branchId: summary.branchId ?? null,
        businessDate: summary.businessDate,
        totalCollectionPaise: summary.totalCollectionPaise,
        cashPaise: summary.cashPaise,
        upiPaise: summary.upiPaise,
        cardPaise: summary.cardPaise,
        bankPaise: summary.bankPaise,
        expensesPaise: summary.expensesPaise,
        activeStudentsCount: summary.activeStudentsCount,
        checkInsCount: summary.checkInsCount,
        occupiedSeatsCount: summary.occupiedSeatsCount,
        totalSeatsCount: summary.totalSeatsCount,
        occupancyPercent: summary.occupancyPercent,
      })
    );
    return summary;
  });

  const focusEvents: FocusEvent[] = focusEventRows.map((row) => {
    const evt: FocusEvent = {
      id: row.id,
      tenantId: row.tenantId,
      ...(row.branchId ? { branchId: row.branchId } : {}),
      userId: row.userId,
      ruleId: row.ruleId as FocusRuleId,
      eventType:
        row.eventType === "VIEWED" ||
        row.eventType === "SNOOZED" ||
        row.eventType === "DISMISSED"
          ? row.eventType
          : "ACTIONED",
      countAtTime: row.countAtTime ?? 0,
      createdAt: toIsoString(row.createdAt),
    };
    nextSnapshot.focusEvents.set(
      evt.id,
      canonicalString({
        id: evt.id,
        tenantId: evt.tenantId,
        branchId: evt.branchId ?? null,
        userId: evt.userId,
        ruleId: evt.ruleId,
        eventType: evt.eventType,
        countAtTime: evt.countAtTime,
        createdAt: toDateOrNow(evt.createdAt),
      })
    );
    return evt;
  });

  const studentLeads: StudentLead[] = hasPostgresLeadTables
    ? studentLeadRows.map((row) => {
        const l: StudentLead = {
          id: row.id,
          tenantId: row.tenantId,
          ...(row.branchId ? { branchId: row.branchId } : {}),
          leadCode: row.leadCode,
          fullName: row.fullName,
          phone: row.phone,
          ...(row.rawPhone ? { rawPhone: row.rawPhone } : {}),
          ...(row.altPhone ? { altPhone: row.altPhone } : {}),
          ...(row.email ? { email: row.email } : {}),
          stage: row.stage || "new",
          outcome: (row.outcome as LeadOutcome) || "OPEN",
          ...(row.lostReason ? { lostReason: row.lostReason } : {}),
          source: row.source || "walk_in",
          ...(row.sourceCampaign ? { sourceCampaign: row.sourceCampaign } : {}),
          ...(row.referrerStudentId ? { referrerStudentId: row.referrerStudentId } : {}),
          priority: (row.priority as LeadPriority) || "WARM",
          score: row.score ?? 50,
          ...(row.preferredShiftId ? { preferredShiftId: row.preferredShiftId } : {}),
          ...(row.preferredShiftName ? { preferredShiftName: row.preferredShiftName } : {}),
          ...(row.preferredSeatType ? { preferredSeatType: row.preferredSeatType } : {}),
          ...(row.preferredZone ? { preferredZone: row.preferredZone } : {}),
          ...(row.preferredPlanId ? { preferredPlanId: row.preferredPlanId } : {}),
          ...(row.examGoal ? { examGoal: row.examGoal } : {}),
          ...(row.expectedJoinDate ? { expectedJoinDate: row.expectedJoinDate } : {}),
          ...(typeof row.budgetPaise === "number" ? { budgetPaise: row.budgetPaise } : {}),
          ...(row.assignedStaffId ? { assignedStaffId: row.assignedStaffId } : {}),
          ...(row.assignedStaffName ? { assignedStaffName: row.assignedStaffName } : {}),
          ...(row.nextActionType ? { nextActionType: row.nextActionType as StudentLead["nextActionType"] } : {}),
          ...(row.nextActionAt ? { nextActionAt: row.nextActionAt } : {}),
          ...(row.lastContactedAt ? { lastContactedAt: row.lastContactedAt } : {}),
          ...(row.visitScheduledAt ? { visitScheduledAt: row.visitScheduledAt } : {}),
          ...(row.visitedAt ? { visitedAt: row.visitedAt } : {}),
          ...(row.seatHoldId ? { seatHoldId: row.seatHoldId } : {}),
          ...(row.waitlistEntryId ? { waitlistEntryId: row.waitlistEntryId } : {}),
          ...(row.convertedStudentId ? { convertedStudentId: row.convertedStudentId } : {}),
          ...(row.convertedAt ? { convertedAt: row.convertedAt } : {}),
          ...(row.notes ? { notes: row.notes } : {}),
          ...(safeParseJson<Record<string, string>>(row.customFieldsJson)
            ? { customFields: safeParseJson<Record<string, string>>(row.customFieldsJson) }
            : {}),
          whatsappOptIn: row.whatsappOptIn !== false,
          ...(row.consentGivenAt ? { consentGivenAt: row.consentGivenAt } : {}),
          ...(row.privacyNoticeVersion ? { privacyNoticeVersion: row.privacyNoticeVersion } : {}),
          isMinorSuspected: Boolean(row.isMinorSuspected),
          ...(row.guardianPhone ? { guardianPhone: row.guardianPhone } : {}),
          isArchived: Boolean(row.isArchived),
          ...(row.archivedAt ? { archivedAt: row.archivedAt } : {}),
          ...(row.createdByUserId ? { createdByUserId: row.createdByUserId } : {}),
          ...(row.createdByName ? { createdByName: row.createdByName } : {}),
          createdAt: toIsoString(row.createdAt),
          updatedAt: toIsoString(row.updatedAt),
        };
        nextSnapshot.studentLeads.set(l.id, canonicalString(buildStudentLeadPayload(l)));
        return l;
      })
    : Array.from(fallbackLeadDataByTenant.values()).flatMap((d) => d.studentLeads ?? []);

  const leadActivities: LeadActivity[] = hasPostgresLeadTables
    ? leadActivityRows.map((row) => {
        const a: LeadActivity = {
          id: row.id,
          tenantId: row.tenantId,
          ...(row.branchId ? { branchId: row.branchId } : {}),
          leadId: row.leadId,
          type: (row.type as LeadActivityType) || "NOTE",
          ...(row.outcome ? { outcome: row.outcome } : {}),
          summary: row.summary,
          ...(safeParseJsonRecord(row.metadataJson)
            ? { metadata: safeParseJsonRecord(row.metadataJson) }
            : {}),
          ...(row.actorUserId ? { actorUserId: row.actorUserId } : {}),
          ...(row.actorName ? { actorName: row.actorName } : {}),
          createdAt: toIsoString(row.createdAt),
        };
        nextSnapshot.leadActivities.set(a.id, canonicalString(buildLeadActivityPayload(a)));
        return a;
      })
    : Array.from(fallbackLeadDataByTenant.values()).flatMap((d) => d.leadActivities ?? []);

  const leadTasks: LeadTask[] = hasPostgresLeadTables
    ? leadTaskRows.map((row) => {
        const lt: LeadTask = {
          id: row.id,
          tenantId: row.tenantId,
          ...(row.branchId ? { branchId: row.branchId } : {}),
          leadId: row.leadId,
          title: row.title,
          kind: (row.kind as LeadTaskKind) || "CALL",
          dueAt: row.dueAt,
          ...(row.assignedStaffId ? { assignedStaffId: row.assignedStaffId } : {}),
          ...(row.assignedStaffName ? { assignedStaffName: row.assignedStaffName } : {}),
          status: (row.status as LeadTaskStatus) || "OPEN",
          ...(row.completedAt ? { completedAt: row.completedAt } : {}),
          ...(row.completedBy ? { completedBy: row.completedBy } : {}),
          ...(row.notes ? { notes: row.notes } : {}),
          createdAt: toIsoString(row.createdAt),
          updatedAt: toIsoString(row.updatedAt),
        };
        nextSnapshot.leadTasks.set(lt.id, canonicalString(buildLeadTaskPayload(lt)));
        return lt;
      })
    : Array.from(fallbackLeadDataByTenant.values()).flatMap((d) => d.leadTasks ?? []);

  // Derive student.leadId and student.acquisitionSource from converted StudentLeads cleanly
  const leadByStudentId = new Map<string, StudentLead>();
  for (const sl of studentLeads) {
    if (sl.convertedStudentId) leadByStudentId.set(sl.convertedStudentId, sl);
  }
  for (const stu of students) {
    const matchedLead = leadByStudentId.get(stu.id);
    if (matchedLead) {
      stu.leadId = matchedLead.id;
      stu.acquisitionSource = matchedLead.source;
    }
  }

  baselineSnapshot = nextSnapshot;
  hasLoadedBaseline = true;
  confirmedEmptyDb = false;

  return {
    tenants,
    leads,
    studentLeads,
    leadActivities,
    leadTasks,
    otpChallenges: hydratedOtpChallenges,
    studentSessions: hydratedStudentSessions,
    studentDevices: hydratedStudentDevices,
    activationLinks: hydratedActivationLinks,
    studentRequests: hydratedStudentRequests,
    notices: hydratedNotices,
    notificationLogs: hydratedNotificationLogs,
    paymentOrders: hydratedPaymentOrders,
    guardianLinks: hydratedGuardianLinks,
    webAuthnCredentials: hydratedWebAuthnCreds,
    erasureRequests: hydratedErasureRequests,
    studentAppSettings: hydratedStudentAppSettings,
    branches,
    users,
    consentRecords,
    seats,
    students,
    memberships,
    attendances,
    attendance: attendances,
    payments,
    activeSessions,
    dailyClosings,
    shifts,
    plans,
    seatAssignments,
    roomLayouts,
    lockers,
    waitlist,
    expenses,
    auditLogs,
    pauseRecords,
    dailySummaries,
    focusEvents,
    idempotencyRecords,
    counters,
    lastUpdated: new Date().toISOString(),
  };
}

interface TableDiff<T extends { id: string }> {
  toDelete: string[];
  toCreate: T[];
  toUpsert: T[];
  nextMap: Map<string, string>;
}

function diffTable<T extends { id: string }>(
  items: T[],
  previous: Map<string, string>
): TableDiff<T> {
  const nextMap = new Map<string, string>();
  const toCreate: T[] = [];
  const toUpsert: T[] = [];
  const canBatchInsert = hasLoadedBaseline || confirmedEmptyDb;

  for (const item of items) {
    const serialized = canonicalString(item);
    nextMap.set(item.id, serialized);
    const prevSerialized = previous.get(item.id);
    if (prevSerialized === undefined) {
      if (canBatchInsert) {
        toCreate.push(item);
      } else {
        toUpsert.push(item);
      }
    } else if (prevSerialized !== serialized) {
      toUpsert.push(item);
    }
  }
  const toDelete: string[] = [];
  if (hasLoadedBaseline) {
    for (const prevId of previous.keys()) {
      if (!nextMap.has(prevId)) {
        toDelete.push(prevId);
      }
    }
  }
  return { toDelete, toCreate, toUpsert, nextMap };
}

async function applyDiffWrites<T extends { id: string }>(
  delegate: {
    createMany: (args: { data: T[]; skipDuplicates?: boolean }) => Promise<unknown>;
    upsert: (args: { where: { id: string }; create: T; update: T }) => Promise<unknown>;
  },
  diff: TableDiff<T>
): Promise<void> {
  if (diff.toCreate.length > 0) {
    await delegate.createMany({ data: diff.toCreate, skipDuplicates: true });
  }
  if (diff.toUpsert.length > 0) {
    await Promise.all(
      diff.toUpsert.map((row) =>
        delegate.upsert({ where: { id: row.id }, create: row, update: row })
      )
    );
  }
}

/**
 * Persists only modified/inserted/deleted relational rows inside a single
 * atomic PostgreSQL transaction respecting foreign-key parent/child order.
 */
export async function saveDatabaseToPrisma(data: StudySpaceDatabase): Promise<void> {
  const prisma = getRepoPrisma();

  const tenants = data.tenants ?? [];
  const validTenantIds = new Set(tenants.map((t) => t.id));
  const fallbackTenantId = tenants[0]?.id || "platform";

  const tenantPayloads = tenants.map(buildTenantPayload);
  const userPayloads = (data.users ?? []).map(buildUserPayload);
  const validUserIds = new Set(userPayloads.map((u) => u.id));

  const planMetaByTenant = new Map<string, Record<string, Record<string, unknown>>>();
  for (const p of data.plans ?? []) {
    const tid = p.tenantId || fallbackTenantId;
    const meta: Record<string, unknown> = {};
    if (p.shiftId) meta.shiftId = p.shiftId;
    if (Array.isArray(p.shiftIds) && p.shiftIds.length > 0) meta.shiftIds = p.shiftIds;
    if (p.shiftName) meta.shiftName = p.shiftName;
    if (p.seatType) meta.seatType = p.seatType;
    if (typeof p.maxPauseDays === "number") meta.maxPauseDays = p.maxPauseDays;
    if (p.billingMode) meta.billingMode = p.billingMode;
    if (typeof p.proRataFirstMonth === "boolean") meta.proRataFirstMonth = p.proRataFirstMonth;
    if (p.roundingRule) meta.roundingRule = p.roundingRule;
    if (typeof p.depositPaise === "number") meta.depositPaise = p.depositPaise;
    if (typeof p.registrationFeePaise === "number") {
      meta.registrationFeePaise = p.registrationFeePaise;
    }
    if (Object.keys(meta).length > 0) {
      const tMap = planMetaByTenant.get(tid) ?? {};
      tMap[p.id] = meta;
      planMetaByTenant.set(tid, tMap);
    }
  }

  const shiftMetaByTenant = new Map<string, Record<string, Record<string, unknown>>>();
  for (const s of data.shifts ?? []) {
    if (s.isActive === false) {
      const tid = s.tenantId || fallbackTenantId;
      const sMap = shiftMetaByTenant.get(tid) ?? {};
      sMap[s.id] = { isActive: false };
      shiftMetaByTenant.set(tid, sMap);
    }
  }

  const leadsConfigByTenant = new Map<string, LeadsConfig>();
  const tenantBrandByTenant = new Map<string, { bannerUrl?: string; logoUrl?: string }>();
  for (const t of tenants) {
    if (t.leadsConfig) leadsConfigByTenant.set(t.id, t.leadsConfig);
    if (t.bannerUrl || t.logoUrl) {
      tenantBrandByTenant.set(t.id, {
        ...(t.bannerUrl ? { bannerUrl: t.bannerUrl } : {}),
        ...(t.logoUrl ? { logoUrl: t.logoUrl } : {}),
      });
    }
  }

  const studentExtraByTenant = new Map<string, Record<string, Record<string, unknown>>>();
  for (const stu of data.students ?? []) {
    const tid = stu.tenantId || fallbackTenantId;
    const extra: Record<string, unknown> = {};
    if (stu.preferredLocale) extra.preferredLocale = stu.preferredLocale;
    if (stu.studentAppBlocked) extra.studentAppBlocked = true;
    if (stu.studentAppBlockedReason) extra.studentAppBlockedReason = stu.studentAppBlockedReason;
    if (stu.studentAppFeaturesOverride) extra.studentAppFeaturesOverride = stu.studentAppFeaturesOverride;
    if (typeof stu.maxDevicesAllowed === "number") extra.maxDevicesAllowed = stu.maxDevicesAllowed;
    if (stu.passwordHash) extra.passwordHash = stu.passwordHash;
    if (stu.passwordSetAt) extra.passwordSetAt = stu.passwordSetAt;
    if (stu.appPinHash) extra.appPinHash = stu.appPinHash;
    if (stu.guardianVerifiedAt) extra.guardianVerifiedAt = stu.guardianVerifiedAt;
    if (typeof stu.guardianCanPay === "boolean") extra.guardianCanPay = stu.guardianCanPay;
    if (typeof stu.guardianCanView === "boolean") extra.guardianCanView = stu.guardianCanView;
    if (stu.lastActivatedAt) extra.lastActivatedAt = stu.lastActivatedAt;
    if (stu.lastSignedInAt) extra.lastSignedInAt = stu.lastSignedInAt;
    if (stu.pendingExpiresAt) extra.pendingExpiresAt = stu.pendingExpiresAt;
    if (stu.pendingPaymentOption) extra.pendingPaymentOption = stu.pendingPaymentOption;
    if (stu.pendingSubmittedAt) extra.pendingSubmittedAt = stu.pendingSubmittedAt;
    if (stu.digitalIdCard) extra.digitalIdCard = stu.digitalIdCard;
    if (Array.isArray(stu.documents) && stu.documents.length > 0) extra.documents = stu.documents;
    if (Object.keys(extra).length > 0) {
      const m = studentExtraByTenant.get(tid) ?? {};
      m[stu.id] = extra;
      studentExtraByTenant.set(tid, m);
    }
  }
  const firstTenantId = tenants[0]?.id || fallbackTenantId;

  const branchPayloads = (data.branches ?? [])
    .filter((b) => validTenantIds.has(b.tenantId))
    .map((b) => {
      const payload = buildBranchPayload(b);
      if (b.isDefault) {
        const planMeta = planMetaByTenant.get(b.tenantId);
        const shiftMeta = shiftMetaByTenant.get(b.tenantId);
        const stuMeta = studentExtraByTenant.get(b.tenantId);
        const leadsCfg = leadsConfigByTenant.get(b.tenantId);
        const tenantBrand = tenantBrandByTenant.get(b.tenantId);
        const existing = {
          ...(safeParseJson<Record<string, unknown>>(payload.focusRulesConfigJson) ?? {}),
        };
        delete existing._planMeta;
        delete existing._shiftMeta;
        delete existing._studentMeta;
        delete existing._studentAppData;
        delete existing._tenantBrand;
        const extra: Record<string, unknown> = {};
        if (planMeta) extra._planMeta = planMeta;
        if (shiftMeta) extra._shiftMeta = shiftMeta;
        if (stuMeta) extra._studentMeta = stuMeta;
        if (leadsCfg) extra._leadsConfig = leadsCfg;
        if (tenantBrand) extra._tenantBrand = tenantBrand;
        const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
        const scopedChallenges = (data.otpChallenges ?? []).filter((ch) => {
          const sentMs = Date.parse(ch.sentAt);
          if (Number.isFinite(sentMs) && sentMs < cutoffMs) return false;
          return ch.tenantId ? ch.tenantId === b.tenantId : b.tenantId === firstTenantId;
        });
        extra._studentAppData = {
          otpChallenges: scopedChallenges,
          studentSessions: (data.studentSessions ?? []).filter((s) => s.tenantId === b.tenantId).slice(0, 500),
          studentDevices: (data.studentDevices ?? []).filter((d) => d.tenantId === b.tenantId).slice(0, 500),
          activationLinks: (data.activationLinks ?? []).filter((a) => a.tenantId === b.tenantId).slice(0, 300),
          studentRequests: (data.studentRequests ?? []).filter((r) => r.tenantId === b.tenantId).slice(0, 500),
          notices: (data.notices ?? []).filter((n) => n.tenantId === b.tenantId).slice(0, 200),
          notificationLogs: (data.notificationLogs ?? []).filter((nl) => nl.tenantId === b.tenantId).slice(0, 500),
          paymentOrders: (data.paymentOrders ?? []).filter((po) => po.tenantId === b.tenantId).slice(0, 500),
          guardianLinks: (data.guardianLinks ?? []).filter((gl) => gl.tenantId === b.tenantId),
          webAuthnCredentials: (data.webAuthnCredentials ?? []).filter((wc) => wc.tenantId === b.tenantId),
          erasureRequests: (data.erasureRequests ?? []).filter((er) => er.tenantId === b.tenantId),
          settings: (data.studentAppSettings ?? []).find((sas) => sas.tenantId === b.tenantId) ?? null,
        };
        if (!hasPostgresLeadTables) {
          extra._leadsData = {
            studentLeads: (data.studentLeads ?? []).filter((l) => l.tenantId === b.tenantId),
            leadActivities: (data.leadActivities ?? []).filter((a) => a.tenantId === b.tenantId),
            leadTasks: (data.leadTasks ?? []).filter((lt) => lt.tenantId === b.tenantId),
          };
        }
        payload.focusRulesConfigJson = JSON.stringify({ ...existing, ...extra });
      }
      return payload;
    });

  const shiftPayloads = (data.shifts ?? [])
    .map((s) => buildShiftPayload(s, fallbackTenantId))
    .filter((s) => validTenantIds.has(s.tenantId));
  const validShiftIds = new Set(shiftPayloads.map((s) => s.id));

  const planPayloads = (data.plans ?? [])
    .map((p) => buildPlanPayload(p, fallbackTenantId))
    .filter((p) => validTenantIds.has(p.tenantId));
  const validPlanIds = new Set(planPayloads.map((p) => p.id));

  const seatPayloads = (data.seats ?? [])
    .map((s) => buildSeatPayload(s, fallbackTenantId))
    .filter((s) => validTenantIds.has(s.tenantId));
  const validSeatIds = new Set(seatPayloads.map((s) => s.id));

  const roomLayoutPayloads = (data.roomLayouts ?? [])
    .map((r) => buildRoomLayoutPayload(r, fallbackTenantId))
    .filter((r) => validTenantIds.has(r.tenantId));

  const studentPayloads = (data.students ?? [])
    .map((s) => buildStudentPayload(s, fallbackTenantId))
    .filter((s) => validTenantIds.has(s.tenantId));
  const studentById = new Map(studentPayloads.map((s) => [s.id, s]));

  const membershipPayloads = (data.memberships ?? [])
    .filter((m): m is ActiveMembership => "planId" in m && "studentId" in m)
    .map((m) => {
      const student = m.studentId ? studentById.get(m.studentId) : undefined;
      if (
        !student ||
        !validPlanIds.has(m.planId) ||
        !validShiftIds.has(m.shiftId) ||
        !validSeatIds.has(m.seatId)
      ) {
        return null;
      }
      return buildMembershipPayload(m, student.tenantId, student.branchId);
    })
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const paymentPayloads = (data.payments ?? [])
    .map((p) => {
      const student = studentById.get(p.studentId);
      const tenantId = p.tenantId || student?.tenantId || fallbackTenantId;
      if (!validTenantIds.has(tenantId) || !studentById.has(p.studentId)) {
        return null;
      }
      return buildPaymentPayload(p, tenantId);
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const attendanceSource =
    (data.attendance?.length ?? 0) >= (data.attendances?.length ?? 0)
      ? data.attendance ?? []
      : data.attendances ?? [];
  const attendancePayloads = attendanceSource
    .map((a) => {
      const student = studentById.get(a.studentId);
      const tenantId = a.tenantId || student?.tenantId || fallbackTenantId;
      if (!validTenantIds.has(tenantId) || !studentById.has(a.studentId)) {
        return null;
      }
      return buildAttendancePayload(a, tenantId);
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  const expensePayloads = (data.expenses ?? [])
    .map((e) => buildExpensePayload(e, fallbackTenantId))
    .filter((e) => validTenantIds.has(e.tenantId));

  const closingPayloads = (data.dailyClosings ?? [])
    .map((c) => buildDailyClosingPayload(c, fallbackTenantId))
    .filter((c) => validTenantIds.has(c.tenantId));

  const lockerPayloads = (data.lockers ?? [])
    .map((l) => buildLockerPayload(l, fallbackTenantId))
    .filter((l) => validTenantIds.has(l.tenantId));

  const waitlistPayloads = (data.waitlist ?? [])
    .map((w) => buildWaitlistPayload(w, fallbackTenantId))
    .filter((w) => validTenantIds.has(w.tenantId));

  const consentPayloads = (data.consentRecords ?? [])
    .map((c) => buildConsentPayload(c, fallbackTenantId))
    .filter((c) => validTenantIds.has(c.tenantId));

  const auditLogPayloads = (data.auditLogs ?? []).map((a) =>
    buildAuditLogPayload(a, validUserIds)
  );

  const idempotencyPayloads = (data.idempotencyRecords ?? [])
    .filter((rec) => validTenantIds.has(rec.tenantId))
    .map(buildIdempotencyPayload);

  const leadPayloads = (data.leads ?? []).map(buildLeadPayload);

  const seatAssignmentPayloads = (data.seatAssignments ?? [])
    .map((sa) => buildSeatAssignmentPayload(sa, fallbackTenantId))
    .filter((sa) => validTenantIds.has(sa.tenantId));

  const pauseRecordPayloads = (data.pauseRecords ?? [])
    .map((pr) => buildPauseRecordPayload(pr, fallbackTenantId))
    .filter((pr) => validTenantIds.has(pr.tenantId));

  const activeSessionPayloads = (data.activeSessions ?? [])
    .map((as) => buildActiveSessionPayload(as, fallbackTenantId))
    .filter((as) => validTenantIds.has(as.tenantId));

  const counterPayloads: Array<{
    id: string;
    tenantId: string;
    counterType: string;
    counterKey: string;
    value: number;
  }> = [];
  if (tenants.length > 0 && data.counters) {
    const resolveCounterTenant = (counterKey: string): Tenant | undefined => {
      // Tenant-scoped keys are formatted as "<tenantId>:<prefix>:<year>" or "<tenantId>:<prefix>"
      const matchedByTenantId = tenants.find((t) =>
        counterKey.startsWith(`${t.id}:`)
      );
      if (matchedByTenantId) return matchedByTenantId;
      const prefix = counterKey.split(":")[0] || "";
      const prefixMatches = tenants.filter(
        (t) => t.receiptPrefix === prefix || t.code === prefix
      );
      return prefixMatches.length === 1 ? prefixMatches[0] : tenants[0];
    };

    for (const [counterKey, value] of Object.entries(data.counters.receipts ?? {})) {
      const ownerTenant = resolveCounterTenant(counterKey);
      if (!ownerTenant) continue;
      counterPayloads.push({
        id: `REC:${ownerTenant.id}:${counterKey}`,
        tenantId: ownerTenant.id,
        counterType: "RECEIPT",
        counterKey,
        value,
      });
    }
    for (const [counterKey, value] of Object.entries(data.counters.studentCodes ?? {})) {
      const ownerTenant = resolveCounterTenant(counterKey);
      if (!ownerTenant) continue;
      counterPayloads.push({
        id: `STU:${ownerTenant.id}:${counterKey}`,
        tenantId: ownerTenant.id,
        counterType: "STUDENT_CODE",
        counterKey,
        value,
      });
    }
  }

  const dailySummaryPayloads = (data.dailySummaries ?? [])
    .filter((ds) => validTenantIds.has(ds.tenantId))
    .map((ds) => ({
      id: ds.id,
      tenantId: ds.tenantId,
      branchId: ds.branchId ?? null,
      businessDate: ds.businessDate,
      totalCollectionPaise: ds.totalCollectionPaise ?? 0,
      cashPaise: ds.cashPaise ?? 0,
      upiPaise: ds.upiPaise ?? 0,
      cardPaise: ds.cardPaise ?? 0,
      bankPaise: ds.bankPaise ?? 0,
      expensesPaise: ds.expensesPaise ?? 0,
      activeStudentsCount: ds.activeStudentsCount ?? 0,
      checkInsCount: ds.checkInsCount ?? 0,
      occupiedSeatsCount: ds.occupiedSeatsCount ?? 0,
      totalSeatsCount: ds.totalSeatsCount ?? 0,
      occupancyPercent: ds.occupancyPercent ?? 0,
    }));

  const focusEventPayloads = (data.focusEvents ?? [])
    .filter((fe) => validTenantIds.has(fe.tenantId))
    .map((fe) => ({
      id: fe.id,
      tenantId: fe.tenantId,
      branchId: fe.branchId ?? null,
      userId: fe.userId,
      ruleId: fe.ruleId,
      eventType: fe.eventType,
      countAtTime: fe.countAtTime ?? 0,
      createdAt: toDateOrNow(fe.createdAt),
    }));

  const studentLeadPayloads = (data.studentLeads ?? [])
    .filter((l) => validTenantIds.has(l.tenantId))
    .map(buildStudentLeadPayload);
  const validStudentLeadIds = new Set(studentLeadPayloads.map((l) => l.id));

  const leadActivityPayloads = (data.leadActivities ?? [])
    .filter((a) => validTenantIds.has(a.tenantId) && validStudentLeadIds.has(a.leadId))
    .map(buildLeadActivityPayload);

  const leadTaskPayloads = (data.leadTasks ?? [])
    .filter((lt) => validTenantIds.has(lt.tenantId) && validStudentLeadIds.has(lt.leadId))
    .map(buildLeadTaskPayload);

  const nextSnapshot = createEmptySnapshot();

  const dTenants = diffTable(tenantPayloads, baselineSnapshot.tenants);
  const dUsers = diffTable(userPayloads, baselineSnapshot.users);
  const dBranches = diffTable(branchPayloads, baselineSnapshot.branches);
  const dShifts = diffTable(shiftPayloads, baselineSnapshot.shifts);
  const dPlans = diffTable(planPayloads, baselineSnapshot.plans);
  const dSeats = diffTable(seatPayloads, baselineSnapshot.seats);
  const dRoomLayouts = diffTable(roomLayoutPayloads, baselineSnapshot.roomLayouts);
  const dStudents = diffTable(studentPayloads, baselineSnapshot.students);
  const dMemberships = diffTable(membershipPayloads, baselineSnapshot.memberships);
  const dPayments = diffTable(paymentPayloads, baselineSnapshot.payments);
  const dAttendances = diffTable(attendancePayloads, baselineSnapshot.attendances);
  const dExpenses = diffTable(expensePayloads, baselineSnapshot.expenses);
  const dClosings = diffTable(closingPayloads, baselineSnapshot.dailyClosings);
  const dLockers = diffTable(lockerPayloads, baselineSnapshot.lockers);
  const dWaitlist = diffTable(waitlistPayloads, baselineSnapshot.waitlist);
  const dConsents = diffTable(consentPayloads, baselineSnapshot.consentRecords);
  const dAuditLogsRaw = diffTable(auditLogPayloads, baselineSnapshot.auditLogs);
  // Audit logs are immutable append-only records; never delete aged logs outside the hot window
  const dAuditLogs = { ...dAuditLogsRaw, toDelete: [] as string[] };
  const dIdempotency = diffTable(idempotencyPayloads, baselineSnapshot.idempotencyRecords);
  const dLeads = diffTable(leadPayloads, baselineSnapshot.leads);
  const dCounters = diffTable(counterPayloads, baselineSnapshot.counters);
  const dSeatAssignments = diffTable(seatAssignmentPayloads, baselineSnapshot.seatAssignments);
  const dPauseRecords = diffTable(pauseRecordPayloads, baselineSnapshot.pauseRecords);
  const dActiveSessions = diffTable(activeSessionPayloads, baselineSnapshot.activeSessions);
  const dDailySummaries = diffTable(dailySummaryPayloads, baselineSnapshot.dailySummaries);
  const dFocusEvents = diffTable(focusEventPayloads, baselineSnapshot.focusEvents);
  const dStudentLeads = diffTable(studentLeadPayloads, baselineSnapshot.studentLeads);
  const dLeadActivities = diffTable(leadActivityPayloads, baselineSnapshot.leadActivities);
  const dLeadTasks = diffTable(leadTaskPayloads, baselineSnapshot.leadTasks);

  nextSnapshot.tenants = dTenants.nextMap;
  nextSnapshot.users = dUsers.nextMap;
  nextSnapshot.branches = dBranches.nextMap;
  nextSnapshot.shifts = dShifts.nextMap;
  nextSnapshot.plans = dPlans.nextMap;
  nextSnapshot.seats = dSeats.nextMap;
  nextSnapshot.roomLayouts = dRoomLayouts.nextMap;
  nextSnapshot.students = dStudents.nextMap;
  nextSnapshot.memberships = dMemberships.nextMap;
  nextSnapshot.payments = dPayments.nextMap;
  nextSnapshot.attendances = dAttendances.nextMap;
  nextSnapshot.expenses = dExpenses.nextMap;
  nextSnapshot.dailyClosings = dClosings.nextMap;
  nextSnapshot.lockers = dLockers.nextMap;
  nextSnapshot.waitlist = dWaitlist.nextMap;
  nextSnapshot.consentRecords = dConsents.nextMap;
  nextSnapshot.auditLogs = dAuditLogs.nextMap;
  nextSnapshot.idempotencyRecords = dIdempotency.nextMap;
  nextSnapshot.leads = dLeads.nextMap;
  nextSnapshot.counters = dCounters.nextMap;
  nextSnapshot.seatAssignments = dSeatAssignments.nextMap;
  nextSnapshot.pauseRecords = dPauseRecords.nextMap;
  nextSnapshot.activeSessions = dActiveSessions.nextMap;
  nextSnapshot.dailySummaries = dDailySummaries.nextMap;
  nextSnapshot.focusEvents = dFocusEvents.nextMap;
  nextSnapshot.studentLeads = dStudentLeads.nextMap;
  nextSnapshot.leadActivities = dLeadActivities.nextMap;
  nextSnapshot.leadTasks = dLeadTasks.nextMap;

  const hasChanges = [
    dTenants,
    dUsers,
    dBranches,
    dShifts,
    dPlans,
    dSeats,
    dRoomLayouts,
    dStudents,
    dMemberships,
    dPayments,
    dAttendances,
    dExpenses,
    dClosings,
    dLockers,
    dWaitlist,
    dConsents,
    dAuditLogs,
    dIdempotency,
    dLeads,
    dCounters,
    dSeatAssignments,
    dPauseRecords,
    dActiveSessions,
    dDailySummaries,
    dFocusEvents,
    dStudentLeads,
    dLeadActivities,
    dLeadTasks,
  ].some(
    (d) => d.toDelete.length > 0 || d.toCreate.length > 0 || d.toUpsert.length > 0
  );

  if (!hasChanges) {
    baselineSnapshot = nextSnapshot;
    hasLoadedBaseline = true;
    confirmedEmptyDb = false;
    return;
  }

  await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {
      // Cross-instance serverless lock so concurrent Vercel lambdas serialize Postgres commits cleanly
      if (typeof (tx as { $executeRaw?: unknown }).$executeRaw === "function") {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(78421001)`;
      }
      // 1. Delete children before parents
      if (dFocusEvents.toDelete.length > 0 && "focusEvent" in tx && tx.focusEvent) {
        await tx.focusEvent.deleteMany({ where: { id: { in: dFocusEvents.toDelete } } });
      }
      if (
        dDailySummaries.toDelete.length > 0 &&
        "dailyBranchSummary" in tx &&
        tx.dailyBranchSummary
      ) {
        await tx.dailyBranchSummary.deleteMany({
          where: { id: { in: dDailySummaries.toDelete } },
        });
      }
      if (dActiveSessions.toDelete.length > 0) {
        await tx.activeSession.deleteMany({ where: { id: { in: dActiveSessions.toDelete } } });
      }
      if (dPauseRecords.toDelete.length > 0) {
        await tx.pauseRecord.deleteMany({ where: { id: { in: dPauseRecords.toDelete } } });
      }
      if (dSeatAssignments.toDelete.length > 0) {
        await tx.seatAssignment.deleteMany({ where: { id: { in: dSeatAssignments.toDelete } } });
      }
      if (dIdempotency.toDelete.length > 0) {
        await tx.idempotencyRecord.deleteMany({ where: { id: { in: dIdempotency.toDelete } } });
      }
      if (dConsents.toDelete.length > 0) {
        await tx.consentRecord.deleteMany({ where: { id: { in: dConsents.toDelete } } });
      }
      if (dWaitlist.toDelete.length > 0) {
        await tx.waitlistEntry.deleteMany({ where: { id: { in: dWaitlist.toDelete } } });
      }
      if (dLockers.toDelete.length > 0) {
        await tx.locker.deleteMany({ where: { id: { in: dLockers.toDelete } } });
      }
      if (dClosings.toDelete.length > 0) {
        await tx.dailyClosing.deleteMany({ where: { id: { in: dClosings.toDelete } } });
      }
      if (dExpenses.toDelete.length > 0) {
        await tx.expense.deleteMany({ where: { id: { in: dExpenses.toDelete } } });
      }
      if (dAttendances.toDelete.length > 0) {
        await tx.attendance.deleteMany({ where: { id: { in: dAttendances.toDelete } } });
      }
      if (dPayments.toDelete.length > 0) {
        await tx.payment.deleteMany({ where: { id: { in: dPayments.toDelete } } });
      }
      if (dMemberships.toDelete.length > 0) {
        await tx.membership.deleteMany({ where: { id: { in: dMemberships.toDelete } } });
      }
      if (dRoomLayouts.toDelete.length > 0) {
        await tx.roomLayout.deleteMany({ where: { id: { in: dRoomLayouts.toDelete } } });
      }
      if (dCounters.toDelete.length > 0) {
        await tx.tenantCounter.deleteMany({ where: { id: { in: dCounters.toDelete } } });
      }
      if (dStudents.toDelete.length > 0) {
        await tx.student.deleteMany({ where: { id: { in: dStudents.toDelete } } });
      }
      if (dPlans.toDelete.length > 0) {
        await tx.plan.deleteMany({ where: { id: { in: dPlans.toDelete } } });
      }
      if (dShifts.toDelete.length > 0) {
        await tx.shift.deleteMany({ where: { id: { in: dShifts.toDelete } } });
      }
      if (dSeats.toDelete.length > 0) {
        await tx.seat.deleteMany({ where: { id: { in: dSeats.toDelete } } });
      }
      if (dBranches.toDelete.length > 0) {
        await tx.branch.deleteMany({ where: { id: { in: dBranches.toDelete } } });
      }
      if (dLeads.toDelete.length > 0) {
        await tx.leadRequest.deleteMany({ where: { id: { in: dLeads.toDelete } } });
      }
      if (dAuditLogs.toDelete.length > 0) {
        await tx.auditLog.deleteMany({ where: { id: { in: dAuditLogs.toDelete } } });
      }
      if (dUsers.toDelete.length > 0) {
        await tx.user.deleteMany({ where: { id: { in: dUsers.toDelete } } });
      }
      if (dTenants.toDelete.length > 0) {
        await tx.auditLog.deleteMany({ where: { tenantId: { in: dTenants.toDelete } } });
        await tx.tenant.deleteMany({ where: { id: { in: dTenants.toDelete } } });
      }

      // 2. Batch-insert new rows via createMany and update modified rows parents-before-children
      await applyDiffWrites(tx.tenant as never, dTenants);
      await applyDiffWrites(tx.user as never, dUsers);
      await applyDiffWrites(tx.branch as never, dBranches);
      await applyDiffWrites(tx.shift as never, dShifts);
      await applyDiffWrites(tx.plan as never, dPlans);
      await applyDiffWrites(tx.seat as never, dSeats);
      await applyDiffWrites(tx.roomLayout as never, dRoomLayouts);
      await applyDiffWrites(tx.tenantCounter as never, dCounters);
      await applyDiffWrites(tx.leadRequest as never, dLeads);
      await applyDiffWrites(tx.student as never, dStudents);
      await applyDiffWrites(tx.membership as never, dMemberships);
      await applyDiffWrites(tx.payment as never, dPayments);
      await applyDiffWrites(tx.attendance as never, dAttendances);
      await applyDiffWrites(tx.expense as never, dExpenses);
      await applyDiffWrites(tx.dailyClosing as never, dClosings);
      await applyDiffWrites(tx.locker as never, dLockers);
      await applyDiffWrites(tx.waitlistEntry as never, dWaitlist);
      await applyDiffWrites(tx.consentRecord as never, dConsents);
      await applyDiffWrites(tx.seatAssignment as never, dSeatAssignments);
      await applyDiffWrites(tx.pauseRecord as never, dPauseRecords);
      await applyDiffWrites(tx.activeSession as never, dActiveSessions);
      await applyDiffWrites(tx.auditLog as never, dAuditLogs);
      await applyDiffWrites(tx.idempotencyRecord as never, dIdempotency);
    },
    { maxWait: 10000, timeout: 30000 }
  );

  // Sync optional dashboard tables outside main transaction so unpushed DBs never abort core writes
  try {
    if ("dailyBranchSummary" in prisma && prisma.dailyBranchSummary) {
      if (dDailySummaries.toDelete.length > 0) {
        await prisma.dailyBranchSummary.deleteMany({
          where: { id: { in: dDailySummaries.toDelete } },
        });
      }
      await applyDiffWrites(prisma.dailyBranchSummary as never, dDailySummaries);
    }
    if ("focusEvent" in prisma && prisma.focusEvent) {
      if (dFocusEvents.toDelete.length > 0) {
        await prisma.focusEvent.deleteMany({
          where: { id: { in: dFocusEvents.toDelete } },
        });
      }
      await applyDiffWrites(prisma.focusEvent as never, dFocusEvents);
    }
    if (hasPostgresLeadTables && "studentLead" in prisma && prisma.studentLead) {
      if (dLeadTasks.toDelete.length > 0 && "leadTask" in prisma && prisma.leadTask) {
        await prisma.leadTask.deleteMany({ where: { id: { in: dLeadTasks.toDelete } } });
      }
      if (dLeadActivities.toDelete.length > 0 && "leadActivity" in prisma && prisma.leadActivity) {
        await prisma.leadActivity.deleteMany({ where: { id: { in: dLeadActivities.toDelete } } });
      }
      if (dStudentLeads.toDelete.length > 0) {
        await prisma.studentLead.deleteMany({ where: { id: { in: dStudentLeads.toDelete } } });
      }
      await applyDiffWrites(prisma.studentLead as never, dStudentLeads);
      if ("leadActivity" in prisma && prisma.leadActivity) {
        await applyDiffWrites(prisma.leadActivity as never, dLeadActivities);
      }
      if ("leadTask" in prisma && prisma.leadTask) {
        await applyDiffWrites(prisma.leadTask as never, dLeadTasks);
      }
    }
  } catch {
    // Ignored when Dashboard tables are not yet pushed in an external DB
  }

  baselineSnapshot = nextSnapshot;
  hasLoadedBaseline = true;
  confirmedEmptyDb = false;
}
