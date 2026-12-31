import crypto from "crypto";
import type {
  ActiveSession,
  AuditLog,
  AttendanceRecord,
  Branch,
  DailyBranchSummary,
  DailyClosing,
  DashboardRange,
  DashboardTileId,
  Expense,
  FocusPriority,
  FocusRuleId,
  FocusRulesConfig,
  MembershipPlan,
  PaymentTransaction,
  Seat,
  Shift,
  Student,
  StudentLead,
  StudySpaceDatabase,
  Tenant,
  User,
  UserDashboardPrefs,
  WaitlistEntry,
} from "@/types";
import type { RequestSecurityContext } from "@/lib/auth";
import { contextHasPermission } from "@/lib/auth";
import { rupeesToPaise } from "@/lib/money";
import {
  getOnboardingState,
  getSampleBatchMeta,
  getStudentAppSettings,
  getTenantExtensionMeta,
  getTenantModules,
  type TenantModulesConfig,
} from "./tenant-meta";
import { resolveTenantSubscriptionState } from "./subscription-billing";
import { getEffectiveMaxSeats, getSaasPlanByTier } from "./subscription-plans";
import { isSampleRecord } from "./sample-data";
import {
  IST_OFFSET_MINUTES,
  calculateSessionOverstay,
  parseTimeToMinutes,
} from "./overstay";
import { deriveSeatStatusForShift } from "./seat-occupancy";
import { computeDuesAgeing, type StandardAgeingBucket } from "./dues-ageing";
import {
  canAccessLeadRecord,
  isLeadCold,
  isLeadDueTodayOrOverdue,
  resolveTenantLeadsConfig,
} from "./student-leads";
import { computeMembershipMetrics } from "./membership-metrics";
import { addDaysIso, diffCalendarDays, extractIsoDatePart } from "./formatters";
export { addDaysIso };

export const VALID_FOCUS_RULE_IDS: ReadonlySet<FocusRuleId> = new Set<FocusRuleId>([
  "collect_dues",
  "expiring_passes",
  "overstay",
  "daily_closing_pending",
  "setup_incomplete",
  "seats_free_waitlist",
  "ended_not_renewed",
  "quiet_students",
  "low_occupancy_shift",
  "lead_followups_due",
  "leads_new_uncontacted",
  "leads_going_cold",
  "lead_visits_today",
  "seat_holds_expiring",
]);

export interface FocusItem {
  rule: FocusRuleId;
  priority: FocusPriority;
  count: number;
  amountPaise?: number;
  title: string;
  message: string;
  actionLabel: string;
  secondaryActionLabel?: string;
  actionKind?: "collect_dues" | "renew_pass" | "check_out" | "close_register" | "navigate";
  link: string;
  dismissible: boolean;
  oldestTimestampMs: number;
}

export type SetupStepId =
  | "account_created"
  | "branch_details"
  | "add_seats"
  | "shifts_plans"
  | "payment_method"
  | "add_student"
  | "first_payment"
  | "first_checkin"
  | "reminders"
  | "team_invited"
  | "gate_qr"
  | "public_page";

export interface SetupStepItem {
  id: SetupStepId;
  group: "Start" | "Earn" | "Run" | "Grow";
  label: string;
  weight: number;
  estimateMinutes: number;
  required: boolean;
  completed: boolean;
  href: string;
}

export interface SetupChecklistPayload {
  completedCount: number;
  totalCount: number;
  percentComplete: number;
  requiredCompletedCount: number;
  requiredTotalCount: number;
  roleMode: "OWNER" | "READ_ONLY" | "HIDDEN";
  isDismissed: boolean;
  nextAction: SetupStepItem | null;
  currentSystem?: string;
  branchCountPreset?: string;
  shiftPattern?: string;
  shiftsEnabled?: boolean;
  modules?: TenantModulesConfig;
  seatCountPreset?: string;
  steps: SetupStepItem[];
}

export interface DashboardTile {
  id: DashboardTileId;
  label: string;
  subLabel: string;
  kind: "money" | "count" | "percent";
  value: number;
  link: string;
  tone: "default" | "ok" | "warn" | "bad";
}

export interface LiveShiftFreeSeats {
  shiftId: string;
  shiftName: string;
  freeSeats: number;
  occupiedSeats: number;
  totalSeats: number;
}

export interface LiveNowPayload {
  inside: number;
  capacity: number;
  occupancyPercent: number;
  overstayCount: number;
  freeSeats: Record<string, number>;
  shifts: LiveShiftFreeSeats[];
}

export interface DashboardTrendPoint {
  date: string;
  label: string;
  attendanceCount: number;
  collectionPaise?: number;
  expensePaise?: number;
}

export interface DashboardHeatmapRangeData {
  dayLabels: string[];
  slotLabels: string[];
  slotTitles: string[];
  matrix: number[][];
  maxCount: number;
  totalCheckIns: number;
  peakDayLabel: string | null;
  peakSlotTitle: string | null;
  peakCount: number;
}

export interface DashboardPaymentMixBreakdown {
  totalPaise: number;
  count: number;
  upiPaise: number;
  cashPaise: number;
  cardPaise: number;
  bankPaise: number;
}

export interface DashboardAnalyticsPayload {
  attendanceHeatmap?: {
    byRange: Record<"7d" | "30d", DashboardHeatmapRangeData>;
  };
  seatTypeBreakdown: {
    reservedOccupied: number;
    reservedTotal: number;
    rotationalOccupied: number;
    rotationalTotal: number;
  };
  paymentMixByRange?: Record<DashboardRange, DashboardPaymentMixBreakdown>;
  duesAgeingSummary?: {
    totalPaise: number;
    accountCount: number;
    buckets: Array<{ label: string; count: number; totalPaise: number }>;
  };
}

export interface DashboardTrendPayload {
  metric: "attendance" | "collection";
  allowedMetrics: Array<"attendance" | "collection">;
  points: DashboardTrendPoint[];
}

export interface DashboardUpcomingItem {
  id: string;
  kind: "EXPIRING" | "BIRTHDAY" | "RENEWAL_DUE";
  studentId: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  tone: "ok" | "warn" | "bad" | "neutral";
  dateIso: string;
  duePaise?: number;
  link: string;
}

export interface DashboardMonthEndSummary {
  monthLabel: string;
  monthlyCollectionPaise: number;
  totalDuesPaise: number;
  standardBuckets: Record<StandardAgeingBucket, { count: number; totalPaise: number }>;
}

export interface DashboardActivityItem {
  id: string;
  kind: "PAYMENT" | "CHECK_IN" | "CHECK_OUT" | "ADMISSION" | "SYSTEM";
  title: string;
  context: string;
  statusLabel: string;
  tone: "ok" | "warn" | "bad" | "neutral";
  amountPaise?: number;
  actorName?: string;
  timestamp: string;
  link: string;
}

export interface DashboardQuickAction {
  id: "add_student" | "add_lead" | "record_payment" | "check_in";
  label: string;
  href: string;
}

export interface DashboardModuleStats {
  seats: {
    occupiedCount: number;
    totalCount: number;
    occupancyPercent: number;
  };
  attendance?: {
    insideCount: number;
    todayCheckInsCount: number;
    overstayCount: number;
  };
  students: {
    activeCount: number;
    totalCount: number;
    expiredCount: number;
    expiringCount: number;
    expiring1to3Count: number;
    expiring4to7Count: number;
    expiring8to15Count: number;
    todayBirthdaysCount: number;
    needsActionCount: number;
    duesAccountCount: number;
  };
  admissions?: {
    pendingCount: number;
  };
  leads?: {
    openCount: number;
    dueCount: number;
    uncontactedCount: number;
  };
  waitlist?: {
    waitingCount: number;
  };
  lockers?: {
    occupiedCount: number;
    totalCount: number;
  };
  payments?: {
    collectionByRangePaise: Record<DashboardRange, number>;
    currentMonthLabel: string;
    currentMonthPaise: number;
    prevMonthLabel: string;
    prevMonthPaise: number;
    duesTotalPaise: number;
    duesAccountCount: number;
  };
  dailyClosing: {
    isRegisterClosed: boolean;
    closingPending?: boolean;
    todayCashPaise?: number;
  };
  financeControls?: {
    pendingVerifyCount: number;
  };
  expenses?: {
    expensesByRangePaise: Record<DashboardRange, number>;
    countByRange: Record<DashboardRange, number>;
  };
  reports?: {
    netByRangePaise?: Record<DashboardRange, number>;
    renewalRatePercent: number;
  };
  requests?: {
    pendingCount: number;
  };
  notices?: {
    activeCount: number;
    todayRemindersCount: number;
  };
  helpdesk?: {
    openCount: number;
  };
  publicPage?: {
    status: "PUBLISHED" | "PAUSED" | "DRAFT";
    slug: string;
  };
  studentApp?: {
    activatedCount: number;
    totalStudents: number;
  };
  subscription?: {
    planName: string;
    usedSeats: number;
    maxSeats: number;
  };
  settings: {
    branchesCount: number;
    shiftsCount: number;
    plansCount: number;
  };
}

export interface DashboardPayload {
  asOf: string;
  branchId: string | null;
  branchName: string;
  isMultiBranch: boolean;
  range: DashboardRange;
  timeOfDayPhase: "MORNING" | "DAY" | "AFTER_CLOSING";
  isMonthEndWeek: boolean;
  permissions: {
    canViewFinancials: boolean;
    canViewStaffNames: boolean;
    canModifySettings: boolean;
  };
  modules?: TenantModulesConfig;
  moduleStats?: DashboardModuleStats;
  appSummary?: {
    enabled: boolean;
    totalStudents: number;
    activatedCount: number;
    signedIn7dCount: number;
    pendingRequestsCount: number;
  };
  pendingAdmissionsCount?: number;
  todaySummary?: {
    totalCollectionPaise: number;
    cashPaise: number;
    upiPaise: number;
    cardPaise: number;
    bankPaise: number;
    expensesPaise: number;
    isRegisterClosed: boolean;
  };
  setupChecklist?: SetupChecklistPayload;
  focus: FocusItem[];
  allFocus: FocusItem[];
  totalFocusCount: number;
  snoozedOrDismissedRules: FocusRuleId[];
  live: LiveNowPayload;
  tiles?: DashboardTile[];
  availableTileIds?: DashboardTileId[];
  selectedTileIds?: DashboardTileId[];
  rangeSnapshots?: Record<
    DashboardRange,
    { tiles: DashboardTile[]; trendPoints: DashboardTrendPoint[] }
  >;
  trend?: DashboardTrendPayload;
  analytics?: DashboardAnalyticsPayload;
  upcoming?: DashboardUpcomingItem[];
  monthEndSummary?: DashboardMonthEndSummary;
  activity?: DashboardActivityItem[];
  quickActions: DashboardQuickAction[];
}

export const HIGH_PRIORITY_RULES: ReadonlySet<FocusRuleId> = new Set([
  "collect_dues",
  "expiring_passes",
  "overstay",
  "daily_closing_pending",
  "setup_incomplete",
  "lead_followups_due",
  "leads_new_uncontacted",
]);

export const ALL_DASHBOARD_TILE_IDS: readonly DashboardTileId[] = [
  "collection_today",
  "dues_outstanding",
  "active_students",
  "occupancy",
  "inside_now",
  "expiring_passes",
  "renewal_rate",
  "new_admissions",
];

export const MONEY_TILE_IDS: ReadonlySet<DashboardTileId> = new Set([
  "collection_today",
  "dues_outstanding",
]);

export const DEFAULT_OWNER_TILES: DashboardTileId[] = [
  "collection_today",
  "dues_outstanding",
  "active_students",
  "occupancy",
];

export const DEFAULT_FRONT_DESK_TILES: DashboardTileId[] = [
  "active_students",
  "occupancy",
  "inside_now",
  "expiring_passes",
];

export function getIstClockParts(now: Date = new Date()): {
  isoDate: string;
  isoTimestamp: string;
  year: number;
  month: number;
  day: number;
  daysInMonth: number;
  minutesOfDay: number;
  isMorning: boolean;
  isMonthEndWeek: boolean;
} {
  const shifted = new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const isoDate = shifted.toISOString().slice(0, 10);
  const isoTimestamp = `${shifted.toISOString().slice(0, 19)}+05:30`;

  return {
    isoDate,
    isoTimestamp,
    year,
    month,
    day,
    daysInMonth,
    minutesOfDay: hours * 60 + minutes,
    isMorning: hours < 12,
    isMonthEndWeek: daysInMonth - day < 5,
  };
}

export function formatShortDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function parseClosingCutoffMinutes(
  branch?: Branch | null,
  tenant?: Tenant | null
): number {
  const explicit =
    branch?.dailyClosingCutoffTime || tenant?.dailyClosingCutoffTime;
  if (explicit) {
    try {
      return parseTimeToMinutes(explicit);
    } catch {
      // fall through
    }
  }
  if (branch?.openingHours) {
    const parts = branch.openingHours.split("-");
    const closingPart = parts[parts.length - 1]?.trim();
    if (closingPart && !/24/i.test(branch.openingHours)) {
      try {
        return parseTimeToMinutes(closingPart);
      } catch {
        // fall through
      }
    }
  }
  return 22 * 60; // 10:00 PM IST default
}

function matchBranchId<T extends { branchId?: string | null }>(
  item: T,
  branchId: string | null,
  defaultBranchId: string | null
): boolean {
  if (!branchId) return true;
  if (!item.branchId) {
    return !defaultBranchId || branchId === defaultBranchId;
  }
  return item.branchId === branchId;
}

export function getAllowedTileIds(
  canViewFinancials: boolean,
  attendanceEnabled = true
): DashboardTileId[] {
  return ALL_DASHBOARD_TILE_IDS.filter(
    (id) =>
      (canViewFinancials || !MONEY_TILE_IDS.has(id)) &&
      (attendanceEnabled || id !== "inside_now")
  );
}

export function resolveSelectedTileIds(
  prefs: UserDashboardPrefs | undefined,
  canViewFinancials: boolean,
  attendanceEnabled = true
): DashboardTileId[] {
  const allowed = new Set(getAllowedTileIds(canViewFinancials, attendanceEnabled));
  const requested = (prefs?.selectedTiles ?? []).filter((id) => allowed.has(id));
  if (requested.length >= 3) {
    return requested.slice(0, 4);
  }
  const defaults = canViewFinancials
    ? DEFAULT_OWNER_TILES
    : DEFAULT_FRONT_DESK_TILES;
  const resolved = defaults.filter((id) => allowed.has(id));
  if (resolved.length < 4 && !attendanceEnabled) {
    for (const fallbackId of ALL_DASHBOARD_TILE_IDS) {
      if (resolved.length >= 4) break;
      if (allowed.has(fallbackId) && !resolved.includes(fallbackId)) {
        resolved.push(fallbackId);
      }
    }
  }
  return resolved.slice(0, 4);
}

function formatInrCompact(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

function isRuleEnabled(
  config: FocusRulesConfig | undefined,
  ruleId: FocusRuleId
): boolean {
  if (!config?.enabledRules) return true;
  const val = config.enabledRules[ruleId];
  return val !== false;
}

function isRuleSuppressed(
  ruleId: FocusRuleId,
  priority: FocusPriority,
  prefs: UserDashboardPrefs | undefined,
  todayIso: string
): boolean {
  if (priority === "high") return false;
  if (prefs?.dismissedRules?.includes(ruleId)) return true;
  const snoozedUntil = prefs?.snoozedRules?.[ruleId];
  if (snoozedUntil && snoozedUntil >= todayIso) return true;
  return false;
}

function parseAttendanceHour24(timestamp: string | undefined): number | null {
  if (!timestamp) return null;
  const match = timestamp.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
  if (!match) return null;
  let hr = Number(match[1]);
  if (!Number.isFinite(hr)) return null;
  const meridiem = (match[3] || "").toUpperCase();
  if (meridiem === "PM" && hr < 12) hr += 12;
  if (meridiem === "AM" && hr === 12) hr = 0;
  return Math.max(0, Math.min(23, hr));
}

function buildAttendanceHeatmapRangeData(
  attendances: ReadonlyArray<AttendanceRecord>,
  startIso: string,
  endIso: string
): DashboardHeatmapRangeData {
  const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const slotLabels = ["6a", "8a", "10a", "12p", "2p", "4p", "6p", "8p", "10p"];
  const slotTitles = [
    "06:00 - 08:00",
    "08:00 - 10:00",
    "10:00 - 12:00",
    "12:00 - 14:00",
    "14:00 - 16:00",
    "16:00 - 18:00",
    "18:00 - 20:00",
    "20:00 - 22:00",
    "22:00 - 00:00",
  ];
  const matrix: number[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: slotLabels.length }, () => 0)
  );

  let totalCheckIns = 0;
  let maxCount = 0;
  let peakDayLabel: string | null = null;
  let peakSlotTitle: string | null = null;

  for (const att of attendances) {
    if (att.type !== "CHECK_IN") continue;
    const dIso = extractIsoDatePart(att.date);
    if (!dIso || dIso < startIso || dIso > endIso) continue;
    const [y, m, d] = dIso.split("-").map(Number);
    if (!y || !m || !d) continue;
    const jsDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
    const dayIdx = (jsDay + 6) % 7; // 0=Mon..6=Sun

    const hr = parseAttendanceHour24(att.timestamp);
    const slotIdx =
      hr === null
        ? 1
        : Math.max(0, Math.min(slotLabels.length - 1, Math.floor((hr - 6) / 2)));

    matrix[dayIdx][slotIdx] += 1;
    totalCheckIns += 1;
    const cellVal = matrix[dayIdx][slotIdx];
    if (cellVal > maxCount) {
      maxCount = cellVal;
      peakDayLabel = dayLabels[dayIdx];
      peakSlotTitle = slotTitles[slotIdx];
    }
  }

  return {
    dayLabels,
    slotLabels,
    slotTitles,
    matrix,
    maxCount,
    totalCheckIns,
    peakDayLabel,
    peakSlotTitle,
    peakCount: maxCount,
  };
}

function computePaymentMixInWindow(
  payments: ReadonlyArray<PaymentTransaction>,
  startIso: string,
  endIso: string
): DashboardPaymentMixBreakdown {
  let totalPaise = 0;
  let count = 0;
  let upiPaise = 0;
  let cashPaise = 0;
  let cardPaise = 0;
  let bankPaise = 0;

  for (const p of payments) {
    if (p.transactionType === "REFUND") continue;
    const pIso = extractIsoDatePart(p.date);
    if (!pIso || pIso < startIso || pIso > endIso) continue;
    const amt = p.amountPaise ?? rupeesToPaise(p.amount || 0);
    totalPaise += amt;
    count += 1;
    if (p.method === "UPI") upiPaise += amt;
    else if (p.method === "CASH") cashPaise += amt;
    else if (p.method === "CARD") cardPaise += amt;
    else if (p.method === "BANK_TRANSFER") bankPaise += amt;
  }

  return { totalPaise, count, upiPaise, cashPaise, cardPaise, bankPaise };
}

function getEffectiveOccupancyMap(params: {
  seats: Seat[];
  students: Student[];
  shiftId?: string;
  shifts?: readonly Shift[];
}): { occupiedCount: number; totalCount: number; freeCount: number } {
  const activeSeats = params.seats.filter((s) => s.isActive !== false);
  let occupiedCount = 0;
  let freeCount = 0;
  for (const s of activeSeats) {
    const derived = deriveSeatStatusForShift(
      s,
      params.students,
      params.shiftId,
      params.shifts
    );
    if (derived.status === "AVAILABLE") freeCount += 1;
    else if (derived.status === "OCCUPIED" || derived.status === "EXPIRING") {
      occupiedCount += 1;
    }
  }
  return { occupiedCount, totalCount: activeSeats.length, freeCount };
}

/**
 * Computes and persists/returns a DailyBranchSummary for a given businessDate
 * from scoped tenant/branch collections.
 */
export function buildDailyBranchSummary(params: {
  tenantId: string;
  branchId?: string | null;
  businessDate: string;
  payments: ReadonlyArray<PaymentTransaction>;
  expenses: ReadonlyArray<Expense>;
  students: ReadonlyArray<Student>;
  attendances: ReadonlyArray<AttendanceRecord>;
  seats: ReadonlyArray<Seat>;
}): DailyBranchSummary {
  const { tenantId, branchId, businessDate } = params;
  let totalCollectionPaise = 0;
  let cashPaise = 0;
  let upiPaise = 0;
  let cardPaise = 0;
  let bankPaise = 0;

  for (const p of params.payments) {
    if (p.transactionType === "REFUND") continue;
    const pDate = extractIsoDatePart(p.date);
    if (pDate !== businessDate) continue;
    const amt = p.amountPaise ?? rupeesToPaise(p.amount || 0);
    totalCollectionPaise += amt;
    if (p.method === "CASH") cashPaise += amt;
    else if (p.method === "UPI") upiPaise += amt;
    else if (p.method === "CARD") cardPaise += amt;
    else if (p.method === "BANK_TRANSFER") bankPaise += amt;
  }

  let expensesPaise = 0;
  for (const exp of params.expenses) {
    if (extractIsoDatePart(exp.date) !== businessDate) continue;
    expensesPaise += exp.amountPaise ?? rupeesToPaise(exp.amount || 0);
  }

  const checkInsCount = params.attendances.filter(
    (a) => a.type === "CHECK_IN" && extractIsoDatePart(a.date) === businessDate
  ).length;

  const activeStudentsCount = params.students.filter((s) => {
    const m = s.activeMembership;
    if (!m) return false;
    return m.status === "ACTIVE" || m.status === "EXPIRING";
  }).length;

  const occ = getEffectiveOccupancyMap({
    seats: [...params.seats],
    students: [...params.students],
  });
  const occupancyPercent =
    occ.totalCount > 0 ? Math.round((occ.occupiedCount / occ.totalCount) * 100) : 0;

  return {
    id: `sum-${tenantId}-${branchId || "all"}-${businessDate}`,
    tenantId,
    ...(branchId ? { branchId } : {}),
    businessDate,
    totalCollectionPaise,
    cashPaise,
    upiPaise,
    cardPaise,
    bankPaise,
    expensesPaise,
    activeStudentsCount,
    checkInsCount,
    occupiedSeatsCount: occ.occupiedCount,
    totalSeatsCount: occ.totalCount,
    occupancyPercent,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure server-side Dashboard compiler implementing all 5 dynamic dimensions,
 * strict role/permission field omission, 9 focus rules, setup checklist,
 * live occupancy, user-chosen KPI tiles, trend chart, upcoming items, and activity.
 */
export function computeDashboardPayload(params: {
  db: StudySpaceDatabase;
  securityContext: RequestSecurityContext;
  user?: User | null;
  branchId?: string | null;
  range?: DashboardRange;
  trendMetric?: "attendance" | "collection";
  now?: Date;
}): DashboardPayload {
  const { db, securityContext: sec, user } = params;
  const now = params.now ?? new Date();
  const clock = getIstClockParts(now);
  const todayIso = clock.isoDate;

  const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId) ?? null;
  const tenantBranches = (db.branches ?? []).filter(
    (b) => b.tenantId === sec.tenantId && b.isActive !== false
  );
  const defaultBranch =
    tenantBranches.find((b) => b.isDefault) || tenantBranches[0] || null;
  const defaultBranchId = defaultBranch?.id ?? null;

  const isOwnerOrAdmin =
    sec.canonicalRole === "LIBRARY_OWNER" ||
    sec.canonicalRole === "PLATFORM_ADMIN";
  const isLockedToBranch =
    !isOwnerOrAdmin &&
    sec.branchAccessMode === "LOCKED" &&
    Boolean(sec.defaultBranchId);

  let effectiveBranchId: string | null = null;
  if (isLockedToBranch) {
    effectiveBranchId = sec.defaultBranchId ?? null;
  } else if (
    params.branchId &&
    params.branchId !== "ALL" &&
    tenantBranches.some((b) => b.id === params.branchId)
  ) {
    effectiveBranchId = params.branchId;
  } else if (tenantBranches.length === 1) {
    effectiveBranchId = tenantBranches[0].id;
  }

  const activeBranch =
    (effectiveBranchId
      ? tenantBranches.find((b) => b.id === effectiveBranchId)
      : defaultBranch) || null;

  const canViewFinancials =
    contextHasPermission(sec, "REPORTS_FINANCIAL_VIEW") ||
    contextHasPermission(sec, "DAILY_CASH_TOTAL_VIEW");
  const canViewStaffNames =
    sec.canonicalRole === "LIBRARY_OWNER" ||
    sec.canonicalRole === "PLATFORM_ADMIN";
  const canModifySettings = contextHasPermission(sec, "SETTINGS_MODIFY");

  const prefs = user?.dashboardPrefs;
  const range: DashboardRange =
    params.range || prefs?.dateRange || "today";
  const rangeDays = range === "30d" ? 30 : range === "7d" ? 7 : 1;
  const rangeStartIso = addDaysIso(todayIso, -(rangeDays - 1));

  // Scope all collections to tenant + effective branch
  const scopedPlans: MembershipPlan[] = (db.plans ?? []).filter((p) =>
    matchBranchId(p, effectiveBranchId, defaultBranchId)
  );
  const scopedSeats: Seat[] = (db.seats ?? []).filter(
    (s) => s.isActive !== false && matchBranchId(s, effectiveBranchId, defaultBranchId)
  );
  const modules = getTenantModules(db, sec.tenantId);
  const shiftsEnabled = modules.shifts;
  const attendanceEnabled = modules.attendance;
  const allScopedShifts: Shift[] = (db.shifts ?? []).filter((s) =>
    matchBranchId(s, effectiveBranchId, defaultBranchId)
  );
  const scopedShifts: Shift[] = shiftsEnabled ? allScopedShifts : [];
  const scopedStudents: Student[] = (db.students ?? []).filter((s) =>
    matchBranchId(s, effectiveBranchId, defaultBranchId)
  );
  const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
  const scopedPayments: PaymentTransaction[] = (db.payments ?? []).filter((p) =>
    scopedStudentIds.has(p.studentId)
  );
  const scopedAttendances: AttendanceRecord[] = attendanceEnabled
    ? (db.attendances ?? db.attendance ?? []).filter((a) =>
        scopedStudentIds.has(a.studentId)
      )
    : [];
  const scopedActiveSessions: ActiveSession[] = attendanceEnabled
    ? (db.activeSessions ?? []).filter(
        (s) => !effectiveBranchId || scopedStudentIds.has(s.studentId)
      )
    : [];
  const scopedDailyClosings: DailyClosing[] = (db.dailyClosings ?? []).filter((dc) =>
    matchBranchId(dc as DailyClosing & { branchId?: string }, effectiveBranchId, defaultBranchId)
  );
  const scopedWaitlist: WaitlistEntry[] = modules.waitlist
    ? (db.waitlist ?? []).filter((w) =>
        matchBranchId(w as WaitlistEntry & { branchId?: string }, effectiveBranchId, defaultBranchId)
      )
    : [];
  const scopedExpenses: Expense[] = modules.expenses
    ? (db.expenses ?? []).filter((e) =>
        matchBranchId(e as Expense & { branchId?: string }, effectiveBranchId, defaultBranchId)
      )
    : [];
  const canViewLeads = modules.leads && contextHasPermission(sec, "LEAD_VIEW");
  const canViewAllLeads = contextHasPermission(sec, "LEAD_VIEW_ALL");
  const leadsCfg = resolveTenantLeadsConfig(tenant);
  const scopedStudentLeads: StudentLead[] = canViewLeads
    ? (db.studentLeads ?? []).filter(
        (l) =>
          !l.isArchived &&
          canAccessLeadRecord({
            lead: l,
            userId: sec.userId,
            canViewAll: canViewAllLeads,
            branchId: effectiveBranchId,
            branchAccessMode: sec.branchAccessMode,
            defaultBranchId,
          })
      )
    : [];

  // Config & rules thresholds
  const focusConfig: FocusRulesConfig = {
    ...(tenant?.focusRulesConfig ?? {}),
    ...(activeBranch?.focusRulesConfig ?? {}),
  };
  const expiringWindowDays =
    focusConfig.expiringWindowDays ?? activeBranch?.expiringWindowDays ?? 7;
  const quietStudentDays = focusConfig.quietStudentDays ?? 7;
  const lowOccupancyThresholdPercent =
    focusConfig.lowOccupancyThresholdPercent ?? 50;

  const closingMinutes = parseClosingCutoffMinutes(activeBranch, tenant);
  const isAfterClosing = clock.minutesOfDay >= closingMinutes;
  const timeOfDayPhase: DashboardPayload["timeOfDayPhase"] = isAfterClosing
    ? "AFTER_CLOSING"
    : clock.isMorning
      ? "MORNING"
      : "DAY";

  // 1. Setup checklist (Account state dimension — weighted from 20% base, role-filtered, strictly real records)
  const onboarding = getOnboardingState(db, sec.tenantId);
  const sampleBatch = getSampleBatchMeta(db, sec.tenantId);
  const appSettings = getStudentAppSettings(db, sec.tenantId);
  const targetBranch = activeBranch || defaultBranch;
  const activePlans = scopedPlans.filter((p) => p.isActive !== false);
  const realStudents = scopedStudents.filter((s) => !isSampleRecord(s));
  const nonRefundPayments = scopedPayments.filter(
    (p) => p.transactionType !== "REFUND"
  );
  const realNonRefundPayments = nonRefundPayments.filter(
    (p) => !isSampleRecord(p) && !isSampleRecord(p.studentId)
  );
  const realAttendances = scopedAttendances.filter(
    (a) => !isSampleRecord(a) && !isSampleRecord(a.studentId)
  );
  const tenantTeamMembers = (db.users ?? []).filter(
    (u) =>
      (u.tenantId || "") === sec.tenantId &&
      u.id !== sec.userId &&
      u.status !== "INACTIVE"
  );

  const hasAddressAndHours = Boolean(
    targetBranch?.address?.trim() &&
      targetBranch?.phone?.trim() &&
      targetBranch?.openingHours?.trim()
  );
  const branchDetailsDone =
    hasAddressAndHours &&
    (!onboarding ||
      Boolean(onboarding.launchStepsConfirmed?.branchDetails) ||
      Boolean(targetBranch?.mapUrl?.trim()) ||
      realStudents.length > 0);
  const shiftsPlansDone =
    (!shiftsEnabled || allScopedShifts.length > 0) &&
    activePlans.length > 0 &&
    (!onboarding ||
      Boolean(onboarding.launchStepsConfirmed?.shiftsAndFees) ||
      realStudents.length > 0);

  const setupSteps: SetupStepItem[] = [
    {
      id: "account_created",
      group: "Start",
      label: "Account created",
      weight: 20,
      estimateMinutes: 0,
      required: false,
      completed: true,
      href: "/dashboard",
    },
    {
      id: "branch_details",
      group: "Start",
      label: "Confirm branch address, hours & phone",
      weight: 10,
      estimateMinutes: 2,
      required: true,
      completed: branchDetailsDone,
      href: "/settings?section=branches",
    },
    {
      id: "add_seats",
      group: "Start",
      label: "Build rooms & seats",
      weight: 10,
      estimateMinutes: 3,
      required: true,
      completed: scopedSeats.length > 0,
      href: "/seats/builder?from=launch",
    },
    {
      id: "shifts_plans",
      group: "Start",
      label: shiftsEnabled ? "Confirm shifts & plan rates" : "Confirm plan rates",
      weight: 10,
      estimateMinutes: 2,
      required: true,
      completed: shiftsPlansDone,
      href: "/settings?section=shifts",
    },
    {
      id: "payment_method",
      group: "Earn",
      label: "Save UPI ID for fee collection",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: Boolean(
        appSettings.paymentGateway.upiId?.trim() || appSettings.paymentGateway.enabled
      ),
      href: "/settings?section=payments",
    },
    {
      id: "add_student",
      group: "Earn",
      label:
        onboarding?.currentSystem === "Excel / Sheets"
          ? "Add or import first student"
          : "Admit first student",
      weight: 15,
      estimateMinutes: 2,
      required: false,
      completed: realStudents.length > 0,
      href:
        onboarding?.currentSystem === "Excel / Sheets"
          ? "/students?import=1"
          : "/admissions/new",
    },
    {
      id: "first_payment",
      group: "Earn",
      label: "Record first fee payment",
      weight: 10,
      estimateMinutes: 1,
      required: false,
      completed: realNonRefundPayments.length > 0,
      href: "/payments",
    },
    ...(attendanceEnabled
      ? [
          {
            id: "first_checkin" as const,
            group: "Run" as const,
            label: "Record first attendance check-in",
            weight: 5,
            estimateMinutes: 1,
            required: false,
            completed: realAttendances.length > 0,
            href: "/attendance",
          },
        ]
      : []),
    ...(modules.notices
      ? [
          {
            id: "reminders" as const,
            group: "Run" as const,
            label: "Enable fee reminders",
            weight: 5,
            estimateMinutes: 1,
            required: false,
            completed: Boolean(
              onboarding?.remindersConfiguredAt ||
                (db.reminderLogs ?? []).some((r) => (r.tenantId || "") === sec.tenantId)
            ),
            href: "/notices",
          },
        ]
      : []),
    {
      id: "team_invited",
      group: "Run",
      label: "Invite desk or team staff",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: tenantTeamMembers.length > 0,
      href: "/settings?section=team",
    },
    ...(attendanceEnabled
      ? [
          {
            id: "gate_qr" as const,
            group: "Grow" as const,
            label: "Open Gate QR poster",
            weight: 2,
            estimateMinutes: 1,
            required: false,
            completed: Boolean(
              onboarding?.gateQrOpenedAt ||
                realAttendances.some((a) => a.source === "QR_SCAN")
            ),
            href: "/settings?section=branches",
          },
        ]
      : []),
    ...(modules.publicPage
      ? [
          {
            id: "public_page" as const,
            group: "Grow" as const,
            label: "Publish library public page",
            weight: 3,
            estimateMinutes: 2,
            required: false,
            completed: targetBranch?.publicStatus === "PUBLISHED",
            href: "/settings?section=branches",
          },
        ]
      : []),
  ];

  const completedStepsCount = setupSteps.filter((s) => s.completed).length;
  const totalStepWeight = Math.max(
    1,
    setupSteps.reduce((sum, s) => sum + s.weight, 0)
  );
  const completedStepWeight = setupSteps.reduce(
    (sum, s) => sum + (s.completed ? s.weight : 0),
    0
  );
  const percentComplete = Math.min(
    100,
    Math.round((completedStepWeight / totalStepWeight) * 100)
  );
  const requiredSteps = setupSteps.filter((s) => s.required);
  const requiredCompletedCount = requiredSteps.filter((s) => s.completed).length;
  const nextAction =
    requiredSteps.find((s) => !s.completed) ||
    setupSteps.find((s) => !s.completed) ||
    null;

  const isDismissed = Boolean(
    onboarding?.checklistDismissedUntil &&
      Date.parse(onboarding.checklistDismissedUntil) > now.getTime()
  );

  const checklistRoleMode: SetupChecklistPayload["roleMode"] =
    sec.canonicalRole === "FRONT_DESK_OPERATOR"
      ? "HIDDEN"
      : isOwnerOrAdmin
      ? "OWNER"
      : "READ_ONLY";

  const isNewCoreIncomplete =
    (scopedPlans.length === 0 ||
      scopedSeats.length === 0 ||
      realStudents.length === 0) &&
    !sampleBatch;

  const setupChecklist: SetupChecklistPayload | undefined =
    checklistRoleMode !== "HIDDEN" && completedStepsCount < setupSteps.length
      ? {
          completedCount: completedStepsCount,
          totalCount: setupSteps.length,
          percentComplete,
          requiredCompletedCount,
          requiredTotalCount: requiredSteps.length,
          roleMode: checklistRoleMode,
          isDismissed,
          nextAction,
          shiftsEnabled,
          modules,
          ...(onboarding?.currentSystem ? { currentSystem: onboarding.currentSystem } : {}),
          ...(onboarding?.branchCountPreset ? { branchCountPreset: onboarding.branchCountPreset } : {}),
          ...(onboarding?.shiftPattern ? { shiftPattern: onboarding.shiftPattern } : {}),
          ...(onboarding?.seatCountPreset ? { seatCountPreset: onboarding.seatCountPreset } : {}),
          steps: setupSteps,
        }
      : undefined;

  // 2. Live now (Always rendered)
  const overstayComputed = scopedActiveSessions.map((sess) => {
    const matchedShift = scopedShifts.find((sh) => sh.id === sess.shiftId);
    const calc = matchedShift
      ? calculateSessionOverstay({
          checkInDate: sess.date || todayIso,
          checkInTime: sess.checkInTime || "06:00 AM",
          shift: matchedShift,
          now,
        })
      : {
          status: sess.overstayStatus ?? "ON_TIME",
          overstayMinutes: sess.overstayMinutes ?? 0,
          isOverstaying: Boolean(sess.isOverstaying),
        };
    return { sess, calc };
  });
  const overstaySessions = overstayComputed.filter(
    (x) => x.calc.isOverstaying || isAfterClosing
  );

  const shiftStats: LiveShiftFreeSeats[] = scopedShifts.map((shift) => {
    const occ = getEffectiveOccupancyMap({
      seats: scopedSeats,
      students: scopedStudents,
      shiftId: shift.id,
      shifts: scopedShifts,
    });
    return {
      shiftId: shift.id,
      shiftName: shift.name,
      freeSeats: occ.freeCount,
      occupiedSeats: occ.occupiedCount,
      totalSeats: occ.totalCount,
    };
  });
  const freeSeatsRecord: Record<string, number> = {};
  for (const s of shiftStats) {
    freeSeatsRecord[s.shiftName.toLowerCase().replace(/\s+/g, "_")] = s.freeSeats;
  }

  const liveCapacity = scopedSeats.length;
  const liveInside = attendanceEnabled ? scopedActiveSessions.length : 0;
  const overallLiveOccupancy = getEffectiveOccupancyMap({
    seats: scopedSeats,
    students: scopedStudents,
  });
  const liveOccupancyPercent = attendanceEnabled
    ? liveCapacity > 0
      ? Math.min(100, Math.round((liveInside / liveCapacity) * 100))
      : 0
    : overallLiveOccupancy.totalCount > 0
    ? Math.round(
        (overallLiveOccupancy.occupiedCount / overallLiveOccupancy.totalCount) * 100
      )
    : 0;

  const live: LiveNowPayload = {
    inside: liveInside,
    capacity: liveCapacity,
    occupancyPercent: liveOccupancyPercent,
    overstayCount: attendanceEnabled ? overstaySessions.length : 0,
    freeSeats: freeSeatsRecord,
    shifts: shiftStats,
  };

  // 3. Focus Engine (9 rules)
  const rawFocus: FocusItem[] = [];
  const snoozedOrDismissedRules: FocusRuleId[] = [];

  // Rule 1: collect_dues (High, financial)
  if (canViewFinancials && isRuleEnabled(focusConfig, "collect_dues")) {
    const duesStudents = scopedStudents.filter((s) => {
      const m = s.activeMembership;
      if (!m) return false;
      const due = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
      return due > 0;
    });
    if (duesStudents.length > 0) {
      const totalDuePaise = duesStudents.reduce((sum, s) => {
        const m = s.activeMembership!;
        return sum + (m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0));
      }, 0);
      const oldestMs = Math.min(
        ...duesStudents.map((s) =>
          Date.parse(`${extractIsoDatePart(s.activeMembership?.endDate) || todayIso}T00:00:00Z`)
        )
      );
      rawFocus.push({
        rule: "collect_dues",
        priority: "high",
        count: duesStudents.length,
        amountPaise: totalDuePaise,
        title: "Collect dues",
        message: `${formatInrCompact(totalDuePaise)} due from ${duesStudents.length} ${duesStudents.length === 1 ? "student" : "students"}`,
        actionLabel: "Collect",
        secondaryActionLabel: "Remind",
        actionKind: "collect_dues",
        link: "/students?tab=dues&guide=dues",
        dismissible: false,
        oldestTimestampMs: Number.isFinite(oldestMs) ? oldestMs : now.getTime(),
      });
    }
  }

  // Rule 2: expiring_passes (High)
  const expiringStudents = scopedStudents.filter((s) => {
    const m = s.activeMembership;
    if (!m || m.status === "PAUSED") return false;
    const endIso = extractIsoDatePart(m.endDate);
    if (!endIso) return false;
    const daysLeft = diffCalendarDays(endIso, todayIso);
    return daysLeft >= 0 && daysLeft <= expiringWindowDays;
  });
  if (isRuleEnabled(focusConfig, "expiring_passes") && expiringStudents.length > 0) {
    const oldestMs = Math.min(
      ...expiringStudents.map((s) =>
        Date.parse(`${extractIsoDatePart(s.activeMembership?.endDate) || todayIso}T00:00:00Z`)
      )
    );
    rawFocus.push({
      rule: "expiring_passes",
      priority: "high",
      count: expiringStudents.length,
      title: "Expiring passes",
      message: `${expiringStudents.length} ${expiringStudents.length === 1 ? "pass ends" : "passes end"} in ${expiringWindowDays}d`,
      actionLabel: "Renew",
      secondaryActionLabel: "Remind",
      actionKind: "renew_pass",
      link: "/students?filter=expiring&guide=expiring",
      dismissible: false,
      oldestTimestampMs: Number.isFinite(oldestMs) ? oldestMs : now.getTime(),
    });
  }

  // Rule 3: overstay (High)
  if (attendanceEnabled && isRuleEnabled(focusConfig, "overstay") && overstaySessions.length > 0) {
    rawFocus.push({
      rule: "overstay",
      priority: "high",
      count: overstaySessions.length,
      title: "Still inside",
      message: `${overstaySessions.length} ${overstaySessions.length === 1 ? "student still" : "students still"} inside past ${isAfterClosing ? "closing" : "shift"}`,
      actionLabel: "Check out",
      actionKind: "check_out",
      link: "/attendance?filter=overstay&guide=overstay",
      dismissible: false,
      oldestTimestampMs: now.getTime(),
    });
  }

  // Rule 4: daily_closing_pending (High)
  const todayClosed = scopedDailyClosings.some(
    (dc) => extractIsoDatePart(dc.date) === todayIso
  );
  const yesterdayIso = addDaysIso(todayIso, -1);
  const yesterdayCashExists = nonRefundPayments.some(
    (p) => p.method === "CASH" && extractIsoDatePart(p.date) === yesterdayIso
  );
  const yesterdayClosed = scopedDailyClosings.some(
    (dc) => extractIsoDatePart(dc.date) === yesterdayIso
  );
  const closingPending =
    !isNewCoreIncomplete &&
    ((isAfterClosing && !todayClosed) || (yesterdayCashExists && !yesterdayClosed));
  if (isRuleEnabled(focusConfig, "daily_closing_pending") && closingPending) {
    rawFocus.push({
      rule: "daily_closing_pending",
      priority: "high",
      count: 1,
      title: "Daily closing pending",
      message: !yesterdayClosed && yesterdayCashExists
        ? "Yesterday's cash register is not closed"
        : "Close today's cash register",
      actionLabel: "Start closing",
      actionKind: "close_register",
      link: "/payments?action=close",
      dismissible: false,
      oldestTimestampMs: now.getTime() - 3_600_000,
    });
  }

  // Rule 5: setup_incomplete (High, new accounts only — owner/manager, never front-desk)
  if (
    checklistRoleMode !== "HIDDEN" &&
    isRuleEnabled(focusConfig, "setup_incomplete") &&
    isNewCoreIncomplete &&
    nextAction
  ) {
    rawFocus.push({
      rule: "setup_incomplete",
      priority: "high",
      count: setupSteps.length - completedStepsCount,
      title: "Finish library setup",
      message: `${nextAction.label} (${percentComplete}% complete)`,
      actionLabel: "Continue setup",
      actionKind: "navigate",
      link: nextAction.href,
      dismissible: false,
      oldestTimestampMs: now.getTime(),
    });
  }

  // Rule 6: seats_free_waitlist (Medium, dismissible)
  if (isRuleEnabled(focusConfig, "seats_free_waitlist")) {
    const waitingEntries = scopedWaitlist.filter((w) => w.status === "WAITING");
    const matchingShifts = shiftStats.filter(
      (st) =>
        st.freeSeats > 0 &&
        waitingEntries.some((w) => w.preferredShiftId === st.shiftId)
    );
    const totalFreeMatching = matchingShifts.reduce((sum, s) => sum + s.freeSeats, 0);
    if (matchingShifts.length > 0 && waitingEntries.length > 0) {
      if (isRuleSuppressed("seats_free_waitlist", "medium", prefs, todayIso)) {
        snoozedOrDismissedRules.push("seats_free_waitlist");
      } else {
        rawFocus.push({
          rule: "seats_free_waitlist",
          priority: "medium",
          count: waitingEntries.length,
          title: "Waitlist match",
          message: `${totalFreeMatching} free ${totalFreeMatching === 1 ? "seat" : "seats"}, ${waitingEntries.length} waiting`,
          actionLabel: "Assign",
          actionKind: "navigate",
          link: "/waitlist?filter=WAITING&guide=WAITING",
          dismissible: true,
          oldestTimestampMs: Math.min(
            ...waitingEntries.map((w) => Date.parse(w.createdAt) || now.getTime())
          ),
        });
      }
    }
  }

  // Rule 7: ended_not_renewed (Medium, dismissible)
  if (isRuleEnabled(focusConfig, "ended_not_renewed")) {
    const endedUnrenewed = scopedStudents.filter((s) => {
      const m = s.activeMembership;
      if (!m || m.status === "PAUSED") return false;
      const endIso = extractIsoDatePart(m.endDate);
      if (!endIso) return false;
      const daysLeft = diffCalendarDays(endIso, todayIso);
      return daysLeft < 0 && daysLeft >= -30;
    });
    if (endedUnrenewed.length > 0) {
      if (isRuleSuppressed("ended_not_renewed", "medium", prefs, todayIso)) {
        snoozedOrDismissedRules.push("ended_not_renewed");
      } else {
        const missedValuePaise = endedUnrenewed.reduce((sum, s) => {
          const m = s.activeMembership!;
          return sum + (m.feePaise ?? rupeesToPaise(m.fee || 0));
        }, 0);
        rawFocus.push({
          rule: "ended_not_renewed",
          priority: "medium",
          count: endedUnrenewed.length,
          ...(canViewFinancials ? { amountPaise: missedValuePaise } : {}),
          title: "Unrenewed passes",
          message: `${endedUnrenewed.length} ${endedUnrenewed.length === 1 ? "student" : "students"} ended without renewal`,
          actionLabel: "Review",
          actionKind: "navigate",
          link: "/students?filter=needs_action&guide=needs_action",
          dismissible: true,
          oldestTimestampMs: Math.min(
            ...endedUnrenewed.map((s) =>
              Date.parse(`${extractIsoDatePart(s.activeMembership?.endDate) || todayIso}T00:00:00Z`)
            )
          ),
        });
      }
    }
  }

  // Rule 8: quiet_students (Low, dismissible)
  if (isRuleEnabled(focusConfig, "quiet_students")) {
    const quietThresholdDate = addDaysIso(todayIso, -quietStudentDays);
    const activePassStudents = scopedStudents.filter((s) => {
      const m = s.activeMembership;
      if (!m || (m.status !== "ACTIVE" && m.status !== "EXPIRING")) return false;
      const startIso = extractIsoDatePart(m.startDate) || extractIsoDatePart(s.joinDate);
      return !startIso || startIso <= quietThresholdDate;
    });
    const recentCheckedInIds = new Set(
      scopedAttendances
        .filter((a) => (extractIsoDatePart(a.date) || "") >= quietThresholdDate)
        .map((a) => a.studentId)
    );
    const quietList = activePassStudents.filter((s) => !recentCheckedInIds.has(s.id));
    if (quietList.length > 0 && scopedAttendances.length > 0) {
      if (isRuleSuppressed("quiet_students", "low", prefs, todayIso)) {
        snoozedOrDismissedRules.push("quiet_students");
      } else {
        rawFocus.push({
          rule: "quiet_students",
          priority: "low",
          count: quietList.length,
          title: "Quiet members",
          message: `${quietList.length} ${quietList.length === 1 ? "student has" : "students have"} not visited in ${quietStudentDays}d`,
          actionLabel: "Review",
          actionKind: "navigate",
          link: "/students?filter=quiet&guide=quiet",
          dismissible: true,
          oldestTimestampMs: now.getTime(),
        });
      }
    }
  }

  // Rule 9: low_occupancy_shift (Low, dismissible)
  if (isRuleEnabled(focusConfig, "low_occupancy_shift") && scopedSeats.length > 0) {
    const lowShifts = shiftStats.filter((st) => {
      const pct =
        st.totalSeats > 0 ? Math.round((st.occupiedSeats / st.totalSeats) * 100) : 100;
      return pct < lowOccupancyThresholdPercent;
    });
    if (lowShifts.length > 0) {
      if (isRuleSuppressed("low_occupancy_shift", "low", prefs, todayIso)) {
        snoozedOrDismissedRules.push("low_occupancy_shift");
      } else {
        const lowest = [...lowShifts].sort((a, b) => {
          const pa = a.totalSeats > 0 ? a.occupiedSeats / a.totalSeats : 1;
          const pb = b.totalSeats > 0 ? b.occupiedSeats / b.totalSeats : 1;
          return pa - pb;
        })[0];
        const pct =
          lowest.totalSeats > 0
            ? Math.round((lowest.occupiedSeats / lowest.totalSeats) * 100)
            : 0;
        rawFocus.push({
          rule: "low_occupancy_shift",
          priority: "low",
          count: lowShifts.length,
          title: "Low shift occupancy",
          message: `${lowest.shiftName} is at ${pct}% occupancy`,
          actionLabel: "Review plans",
          actionKind: "navigate",
          link: "/seats",
          dismissible: true,
          oldestTimestampMs: now.getTime(),
        });
      }
    }
  }

  // Rule 10: lead_followups_due (High, gated by LEAD_VIEW)
  if (canViewLeads && isRuleEnabled(focusConfig, "lead_followups_due")) {
    const dueLeads = scopedStudentLeads.filter((l) => isLeadDueTodayOrOverdue(l, now.getTime()));
    if (dueLeads.length > 0) {
      rawFocus.push({
        rule: "lead_followups_due",
        priority: "high",
        count: dueLeads.length,
        title: "Enquiry follow-ups due",
        message: `${dueLeads.length} ${dueLeads.length === 1 ? "enquiry needs" : "enquiries need"} callback today`,
        actionLabel: "Open enquiries",
        actionKind: "navigate",
        link: "/leads?filter=due_now&guide=due_now",
        dismissible: false,
        oldestTimestampMs: Math.min(
          ...dueLeads.map((l) => Date.parse(l.nextActionAt || l.createdAt) || now.getTime())
        ),
      });
    }
  }

  // Rule 11: leads_new_uncontacted (High, gated by LEAD_VIEW)
  if (canViewLeads && isRuleEnabled(focusConfig, "leads_new_uncontacted")) {
    const newWaiting = scopedStudentLeads.filter(
      (l) => l.outcome === "OPEN" && l.stage === "new" && !l.lastContactedAt
    );
    if (newWaiting.length > 0) {
      rawFocus.push({
        rule: "leads_new_uncontacted",
        priority: "high",
        count: newWaiting.length,
        title: "New enquiries waiting",
        message: `${newWaiting.length} new ${newWaiting.length === 1 ? "enquiry has" : "enquiries have"} not been contacted`,
        actionLabel: "Call now",
        actionKind: "navigate",
        link: "/leads?filter=uncontacted&guide=uncontacted",
        dismissible: false,
        oldestTimestampMs: Math.min(
          ...newWaiting.map((l) => Date.parse(l.createdAt) || now.getTime())
        ),
      });
    }
  }

  // Rule 12: leads_going_cold (Medium, dismissible, gated by LEAD_VIEW)
  if (canViewLeads && isRuleEnabled(focusConfig, "leads_going_cold")) {
    const coldLeads = scopedStudentLeads.filter((l) =>
      isLeadCold(l, leadsCfg, now.getTime())
    );
    if (coldLeads.length > 0) {
      if (isRuleSuppressed("leads_going_cold", "medium", prefs, todayIso)) {
        snoozedOrDismissedRules.push("leads_going_cold");
      } else {
        rawFocus.push({
          rule: "leads_going_cold",
          priority: "medium",
          count: coldLeads.length,
          title: "Enquiries going cold",
          message: `${coldLeads.length} open without activity in ${leadsCfg.playbooks.staleAfterDays}d`,
          actionLabel: "Review cold",
          actionKind: "navigate",
          link: "/leads?filter=cold&guide=cold",
          dismissible: true,
          oldestTimestampMs: Math.min(
            ...coldLeads.map((l) => Date.parse(l.lastContactedAt || l.createdAt) || now.getTime())
          ),
        });
      }
    }
  }

  // Time-of-day ranking weight (IST clock dimension)
  const priorityScore = (item: FocusItem): number => {
    const base = item.priority === "high" ? 300 : item.priority === "medium" ? 200 : 100;
    if (isAfterClosing && (item.rule === "daily_closing_pending" || item.rule === "overstay")) {
      return base + 20;
    }
    if (clock.isMorning && (item.rule === "expiring_passes" || item.rule === "collect_dues")) {
      return base + 15;
    }
    return base;
  };

  const sortedFocus = [...rawFocus].sort((a, b) => {
    const pDiff = priorityScore(b) - priorityScore(a);
    if (pDiff !== 0) return pDiff;
    const amtDiff = (b.amountPaise ?? 0) - (a.amountPaise ?? 0);
    if (amtDiff !== 0) return amtDiff;
    const ageDiff = a.oldestTimestampMs - b.oldestTimestampMs;
    if (ageDiff !== 0) return ageDiff;
    return a.rule.localeCompare(b.rule);
  });

  // 4. Metrics & Key numbers (Omitted if new library setup core is incomplete)
  const summaryMap = new Map<string, DailyBranchSummary>();
  for (const s of db.dailySummaries ?? []) {
    if (
      s.tenantId === sec.tenantId &&
      (!effectiveBranchId || !s.branchId || s.branchId === effectiveBranchId)
    ) {
      summaryMap.set(s.businessDate, s);
    }
  }

  const getDaySummary = (iso: string): DailyBranchSummary => {
    if (iso !== todayIso && summaryMap.has(iso)) {
      return summaryMap.get(iso)!;
    }
    return buildDailyBranchSummary({
      tenantId: sec.tenantId,
      branchId: effectiveBranchId,
      businessDate: iso,
      payments: scopedPayments,
      expenses: scopedExpenses,
      students: scopedStudents,
      attendances: scopedAttendances,
      seats: scopedSeats,
    });
  };

  const duesAgeing = computeDuesAgeing(scopedStudents, todayIso);
  const activeStudentsCount = scopedStudents.filter((s) => {
    const m = s.activeMembership;
    return Boolean(m && (m.status === "ACTIVE" || m.status === "EXPIRING"));
  }).length;
  const overallOccupancy = getEffectiveOccupancyMap({
    seats: scopedSeats,
    students: scopedStudents,
  });
  const occupancyRate =
    overallOccupancy.totalCount > 0
      ? Math.round((overallOccupancy.occupiedCount / overallOccupancy.totalCount) * 100)
      : 0;
  const membershipMetrics = computeMembershipMetrics({
    students: scopedStudents,
    payments: scopedPayments,
    shifts: allScopedShifts,
    seats: scopedSeats,
    todayIso,
  });

  const allowedTileIds = getAllowedTileIds(canViewFinancials, attendanceEnabled);
  const selectedTileIds = resolveSelectedTileIds(
    prefs,
    canViewFinancials,
    attendanceEnabled
  );

  // 5. Trend chart (precompute 30 days once so Today / 7D / 30D and Attendance / Collection switch instantaneously)
  const requestedTrendMetric =
    params.trendMetric || (attendanceEnabled ? "attendance" : "collection");
  const effectiveTrendMetric: "attendance" | "collection" =
    !attendanceEnabled && canViewFinancials
      ? "collection"
      : requestedTrendMetric === "collection" && canViewFinancials
      ? "collection"
      : "attendance";
  const allowedTrendMetrics: Array<"attendance" | "collection"> = [
    ...(attendanceEnabled ? (["attendance"] as const) : []),
    ...(canViewFinancials ? (["collection"] as const) : []),
  ];

  const allTrendPoints30: DashboardTrendPoint[] = [];
  const dailyCollection30: number[] = [];
  const dailyExpenses30: number[] = [];
  if (!isNewCoreIncomplete) {
    for (let i = 29; i >= 0; i -= 1) {
      const dIso = addDaysIso(todayIso, -i);
      const daySum = getDaySummary(dIso);
      dailyCollection30.push(daySum.totalCollectionPaise);
      dailyExpenses30.push(daySum.expensesPaise);
      allTrendPoints30.push({
        date: dIso,
        label: formatShortDayLabel(dIso),
        attendanceCount: attendanceEnabled ? daySum.checkInsCount : 0,
        ...(canViewFinancials
          ? {
              collectionPaise: daySum.totalCollectionPaise,
              expensePaise: daySum.expensesPaise,
            }
          : {}),
      });
    }
  }

  const staticTileCatalog: Record<
    Exclude<DashboardTileId, "collection_today" | "new_admissions">,
    DashboardTile | null
  > = {
    dues_outstanding: canViewFinancials
      ? {
          id: "dues_outstanding",
          label: "Dues outstanding",
          subLabel: `${duesAgeing.items.length} ${duesAgeing.items.length === 1 ? "account" : "accounts"}`,
          kind: "money",
          value: duesAgeing.totalDuesPaise,
          link: "/students?tab=dues&guide=dues",
          tone: duesAgeing.totalDuesPaise > 0 ? "bad" : "default",
        }
      : null,
    active_students: {
      id: "active_students",
      label: "Active members",
      subLabel: "Active or expiring today",
      kind: "count",
      value: activeStudentsCount,
      link: "/students",
      tone: "default",
    },
    occupancy: {
      id: "occupancy",
      label: "Occupancy",
      subLabel: `${overallOccupancy.occupiedCount}/${overallOccupancy.totalCount} seats in use`,
      kind: "percent",
      value: occupancyRate,
      link: "/seats",
      tone: occupancyRate >= 70 ? "ok" : "default",
    },
    inside_now: {
      id: "inside_now",
      label: "Inside now",
      subLabel: `${overstaySessions.length} overstay`,
      kind: "count",
      value: liveInside,
      link: "/attendance",
      tone: overstaySessions.length > 0 ? "warn" : "default",
    },
    expiring_passes: {
      id: "expiring_passes",
      label: "Expiring passes",
      subLabel: `Within ${expiringWindowDays} days`,
      kind: "count",
      value: expiringStudents.length,
      link: "/students?filter=expiring&guide=expiring",
      tone: expiringStudents.length > 0 ? "warn" : "default",
    },
    renewal_rate: {
      id: "renewal_rate",
      label: "Renewal rate",
      subLabel: "Renewed within 7d (30d)",
      kind: "percent",
      value: membershipMetrics.renewalRatePercent,
      link: "/reports",
      tone: membershipMetrics.renewalRatePercent >= 60 ? "ok" : "default",
    },
  };

  const buildTilesForRange = (targetRange: DashboardRange): DashboardTile[] => {
    const days = targetRange === "30d" ? 30 : targetRange === "7d" ? 7 : 1;
    const startIso = addDaysIso(todayIso, -(days - 1));
    const targetRangeLabel =
      targetRange === "30d" ? "Last 30 days" : targetRange === "7d" ? "Last 7 days" : "Today";
    const collectionSumPaise = dailyCollection30
      .slice(-days)
      .reduce((acc, v) => acc + v, 0);
    const admissionsCount = scopedStudents.filter((s) => {
      const jDate = extractIsoDatePart(s.joinDate) || "";
      return Boolean(jDate) && jDate >= startIso && jDate <= todayIso;
    }).length;

    const catalog: Record<DashboardTileId, DashboardTile | null> = {
      ...staticTileCatalog,
      collection_today: canViewFinancials
        ? {
            id: "collection_today",
            label:
              targetRange === "today" ? "Collection today" : `Collection (${targetRange})`,
            subLabel: targetRangeLabel,
            kind: "money",
            value: collectionSumPaise,
            link: "/payments",
            tone: "ok",
          }
        : null,
      new_admissions: {
        id: "new_admissions",
        label: "New enrollments",
        subLabel: targetRangeLabel,
        kind: "count",
        value: admissionsCount,
        link: "/students",
        tone: "default",
      },
    };

    return selectedTileIds
      .map((id) => catalog[id])
      .filter((t): t is DashboardTile => Boolean(t));
  };

  const tiles: DashboardTile[] | undefined = isNewCoreIncomplete
    ? undefined
    : buildTilesForRange(range);

  const trendPoints7d = allTrendPoints30.slice(-7);
  const trendPoints = range === "30d" ? allTrendPoints30 : trendPoints7d;

  const rangeSnapshots: DashboardPayload["rangeSnapshots"] = isNewCoreIncomplete
    ? undefined
    : {
        today: {
          tiles: buildTilesForRange("today"),
          trendPoints: trendPoints7d,
        },
        "7d": {
          tiles: buildTilesForRange("7d"),
          trendPoints: trendPoints7d,
        },
        "30d": {
          tiles: buildTilesForRange("30d"),
          trendPoints: allTrendPoints30,
        },
      };

  const trend: DashboardTrendPayload | undefined =
    isNewCoreIncomplete || allowedTrendMetrics.length === 0
      ? undefined
      : {
          metric: effectiveTrendMetric,
          allowedMetrics: allowedTrendMetrics,
          points: trendPoints,
        };

  // 6. Upcoming (Expiring passes in 7d, birthdays, renewals due; omit amounts for front desk)
  const upcomingItems: DashboardUpcomingItem[] = [];
  for (const s of expiringStudents.slice(0, 6)) {
    const m = s.activeMembership!;
    const endIso = extractIsoDatePart(m.endDate) || todayIso;
    const daysLeft = diffCalendarDays(endIso, todayIso);
    const due = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
    upcomingItems.push({
      id: `up-exp-${s.id}`,
      kind: "EXPIRING",
      studentId: s.id,
      title: s.fullName,
      subtitle:
        shiftsEnabled && m.shiftName ? `${m.planName} | ${m.shiftName}` : m.planName,
      badgeLabel: daysLeft === 0 ? "Expires today" : `${daysLeft}d left`,
      tone: "warn",
      dateIso: endIso,
      ...(canViewFinancials && due > 0 ? { duePaise: due } : {}),
      link: `/students/${s.id}`,
    });
  }

  for (const s of scopedStudents) {
    if (!s.dateOfBirth) continue;
    const dobIso = extractIsoDatePart(s.dateOfBirth);
    if (!dobIso) continue;
    const dobParts = dobIso.split("-");
    if (dobParts.length !== 3) continue;
    const mmDd = `${dobParts[1]}-${dobParts[2]}`;
    const candidateThisYear = `${clock.year}-${mmDd}`;
    const daysUntilBday = diffCalendarDays(candidateThisYear, todayIso);
    if (daysUntilBday >= 0 && daysUntilBday <= 7) {
      upcomingItems.push({
        id: `up-bday-${s.id}`,
        kind: "BIRTHDAY",
        studentId: s.id,
        title: s.fullName,
        subtitle: `Seat ${s.activeMembership?.seatCode || "FLEX"}`,
        badgeLabel: daysUntilBday === 0 ? "Birthday today" : `Birthday in ${daysUntilBday}d`,
        tone: "ok",
        dateIso: candidateThisYear,
        link: `/students/${s.id}`,
      });
    }
  }

  for (const s of scopedStudents) {
    const m = s.activeMembership;
    if (!m || m.status === "PAUSED") continue;
    const endIso = extractIsoDatePart(m.endDate);
    if (!endIso) continue;
    const daysLeft = diffCalendarDays(endIso, todayIso);
    if (daysLeft < 0 && daysLeft >= -7) {
      const due = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
      upcomingItems.push({
        id: `up-ren-${s.id}`,
        kind: "RENEWAL_DUE",
        studentId: s.id,
        title: s.fullName,
        subtitle: `${m.planName} | Ended ${formatShortDayLabel(endIso)}`,
        badgeLabel: "Renewal due",
        tone: "bad",
        dateIso: endIso,
        ...(canViewFinancials && due > 0 ? { duePaise: due } : {}),
        link: `/students/${s.id}`,
      });
    }
  }

  upcomingItems.sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const boundedUpcoming = upcomingItems.slice(0, 6);

  // Month-end week summary (last 5 days of calendar month)
  let monthEndSummary: DashboardMonthEndSummary | undefined;
  if (clock.isMonthEndWeek && canViewFinancials && !isNewCoreIncomplete) {
    const monthPrefix = todayIso.slice(0, 7);
    const monthlyCollectionPaise = nonRefundPayments
      .filter((p) => (extractIsoDatePart(p.date) || "").startsWith(monthPrefix))
      .reduce(
        (sum, p) => sum + (p.amountPaise ?? rupeesToPaise(p.amount || 0)),
        0
      );
    monthEndSummary = {
      monthLabel: new Date(Date.UTC(clock.year, clock.month - 1, 1)).toLocaleDateString(
        "en-IN",
        { month: "long", year: "numeric", timeZone: "UTC" }
      ),
      monthlyCollectionPaise,
      totalDuesPaise: duesAgeing.totalDuesPaise,
      standardBuckets: duesAgeing.standardBuckets,
    };
  }

  // 7. Recent activity (Last 5 events; Owner sees staff names, Manager without names, Front desk own actions only)
  const auditLogs: AuditLog[] = (db.auditLogs ?? []).filter(
    (log) => log.tenantId === sec.tenantId
  );
  const activityFeed: DashboardActivityItem[] = [];

  for (const log of auditLogs) {
    if (!canViewFinancials && (log.action === "PAYMENT" || log.action === "REFUND" || log.action === "DAILY_CLOSING_COMMITTED" || log.action === "EXPENSE_RECORD")) {
      continue;
    }
    if (
      sec.canonicalRole === "FRONT_DESK_OPERATOR" &&
      log.actorId !== sec.userId
    ) {
      continue;
    }
    if (
      !canModifySettings &&
      log.action === "SETTINGS_UPDATE" &&
      !log.details.toLowerCase().includes("password") &&
      !log.details.toLowerCase().includes("profile")
    ) {
      continue;
    }
    const statusLabel =
      log.action === "PAYMENT"
        ? "Payment"
        : log.action === "RENEWAL"
          ? "Renewal"
          : log.action === "CHECK_IN" || log.action === "QR_SCAN_CHECK_IN"
            ? "Check-in"
            : log.action === "CHECK_OUT" || log.action === "QR_SCAN_CHECK_OUT"
              ? "Check-out"
              : log.action === "ADMISSION"
                ? "New student"
                : log.action.replace(/_/g, " ");

    const tone: DashboardActivityItem["tone"] =
      log.action === "REFUND" || log.action === "MEMBERSHIP_CANCEL"
        ? "bad"
        : log.action === "PAYMENT" || log.action === "RENEWAL" || log.action === "ADMISSION"
          ? "ok"
          : "neutral";

    activityFeed.push({
      id: log.id,
      kind:
        log.action === "PAYMENT"
          ? "PAYMENT"
          : log.action === "ADMISSION"
            ? "ADMISSION"
            : log.action === "CHECK_IN" || log.action === "QR_SCAN_CHECK_IN"
              ? "CHECK_IN"
              : log.action === "CHECK_OUT" || log.action === "QR_SCAN_CHECK_OUT"
                ? "CHECK_OUT"
                : "SYSTEM",
      title: log.details,
      context: canViewStaffNames && log.actorName ? `By ${log.actorName}` : formatShortDayLabel(extractIsoDatePart(log.timestamp) || todayIso),
      statusLabel,
      tone,
      ...(canViewStaffNames && log.actorName ? { actorName: log.actorName } : {}),
      timestamp: log.timestamp,
      link:
        log.entityType === "STUDENT"
          ? `/students/${log.entityId}`
          : log.details.toLowerCase().includes("password") ||
              log.details.toLowerCase().includes("profile")
            ? "/settings?section=profile"
            : log.entityType === "PAYMENT"
              ? "/payments"
              : log.entityType === "ATTENDANCE"
                ? "/attendance"
                : "/students",
    });
  }

  // Supplement from payments & attendance if auditLogs are sparse (e.g. seeded accounts)
  if (activityFeed.length < 5 && sec.canonicalRole !== "FRONT_DESK_OPERATOR") {
    if (canViewFinancials) {
      for (const p of scopedPayments.slice(0, 5)) {
        activityFeed.push({
          id: `act-pay-${p.id}`,
          kind: "PAYMENT",
          title: p.studentName,
          context: `${p.receiptNo} | ${p.method}`,
          statusLabel: p.transactionType === "REFUND" ? "Refund" : "Payment",
          tone: p.transactionType === "REFUND" ? "bad" : "ok",
          amountPaise: p.amountPaise ?? rupeesToPaise(p.amount || 0),
          timestamp: p.date,
          link: "/payments",
        });
      }
    }
    for (const a of scopedAttendances.slice(0, 5)) {
      activityFeed.push({
        id: `act-att-${a.id}`,
        kind: a.type === "CHECK_IN" ? "CHECK_IN" : "CHECK_OUT",
        title: a.studentName,
        context: `Seat ${a.seatCode} | ${a.timestamp}`,
        statusLabel: a.type === "CHECK_IN" ? "Check-in" : "Check-out",
        tone: a.type === "CHECK_IN" ? "ok" : "neutral",
        timestamp: `${a.date}T09:00:00+05:30`,
        link: "/attendance",
      });
    }
  }

  activityFeed.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const recentActivity = activityFeed.slice(0, 5);

  // 8. Quick actions (By permission)
  const quickActions: DashboardQuickAction[] = [];
  if (contextHasPermission(sec, "ADMISSION_CREATE")) {
    quickActions.push({ id: "add_student", label: "Add student", href: "/admissions/new" });
  }
  if (modules.leads && contextHasPermission(sec, "LEAD_CREATE")) {
    quickActions.push({ id: "add_lead", label: "Add enquiry", href: "/leads?quickAdd=1" });
  }
  if (contextHasPermission(sec, "PAYMENT_COLLECT")) {
    quickActions.push({ id: "record_payment", label: "Record payment", href: "/payments" });
  }
  if (attendanceEnabled && contextHasPermission(sec, "ATTENDANCE_PUNCH")) {
    quickActions.push({ id: "check_in", label: "Check in", href: "/attendance" });
  }

  const branchName =
    effectiveBranchId === null && tenantBranches.length > 1
      ? `All Branches (${tenantBranches.length})`
      : activeBranch?.name || tenant?.name || "Study Library";

  const canViewAppSummary =
    modules.studentApp &&
    (contextHasPermission(sec, "STUDENT_APP_VIEW") ||
      contextHasPermission(sec, "STUDENT_APP_SETTINGS") ||
      contextHasPermission(sec, "SETTINGS_MODIFY"));

  let dashboardAppSummary: DashboardPayload["appSummary"];
  if (canViewAppSummary) {
    const activeStudentsForApp = scopedStudents.filter(
      (st) => st.status !== "EXITED" && st.status !== "INACTIVE"
    );
    const sevenDaysAgoMs = now.getTime() - 7 * 86_400_000;
    dashboardAppSummary = {
      enabled: Boolean(appSettings.enabled),
      totalStudents: activeStudentsForApp.length,
      activatedCount: activeStudentsForApp.filter((st) => Boolean(st.lastActivatedAt)).length,
      signedIn7dCount: activeStudentsForApp.filter(
        (st) => st.lastSignedInAt && Date.parse(st.lastSignedInAt) >= sevenDaysAgoMs
      ).length,
      pendingRequestsCount: (db.studentRequests ?? []).filter(
        (r) => r.tenantId === sec.tenantId && (r.status === "SENT" || r.status === "SEEN")
      ).length,
    };
  }

  const pendingAdmissionsCount = contextHasPermission(sec, "ADMISSION_CREATE")
    ? scopedStudents.filter((s) => s.status === "PENDING").length
    : undefined;

  const todayDaySummary =
    canViewFinancials && !isNewCoreIncomplete ? getDaySummary(todayIso) : null;

  // 9. Per-module live launcher metrics (reusing single-pass tenant data with strict RBAC)
  const sumTrailing = (arr: number[], days: number) =>
    arr.slice(-days).reduce((acc, v) => acc + v, 0);
  const collectionByRangePaise: Record<DashboardRange, number> = {
    today: sumTrailing(dailyCollection30, 1),
    "7d": sumTrailing(dailyCollection30, 7),
    "30d": sumTrailing(dailyCollection30, 30),
  };
  const expensesByRangePaise: Record<DashboardRange, number> = {
    today: sumTrailing(dailyExpenses30, 1),
    "7d": sumTrailing(dailyExpenses30, 7),
    "30d": sumTrailing(dailyExpenses30, 30),
  };
  const expenseCountInDays = (days: number) => {
    const startIso = addDaysIso(todayIso, -(days - 1));
    return scopedExpenses.filter((e) => {
      const d = extractIsoDatePart(e.date) || "";
      return Boolean(d) && d >= startIso && d <= todayIso;
    }).length;
  };
  const countExpensesByRange: Record<DashboardRange, number> = {
    today: expenseCountInDays(1),
    "7d": expenseCountInDays(7),
    "30d": expenseCountInDays(30),
  };

  const studentsNeedsActionCount = scopedStudents.filter((s) => {
    if (s.status === "EXITED" || s.status === "INACTIVE") return false;
    const m = s.activeMembership;
    if (!m) return true;
    const due = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
    if (due > 0) return true;
    const endIso = extractIsoDatePart(m.endDate);
    if (!endIso) return false;
    const daysLeft = diffCalendarDays(endIso, todayIso);
    return daysLeft <= expiringWindowDays;
  }).length;

  const nonExitedStudents = scopedStudents.filter(
    (s) => s.status !== "EXITED" && s.status !== "INACTIVE"
  );
  let expiredMembershipsCount = 0;
  let expiring1to3Count = 0;
  let expiring4to7Count = 0;
  let expiring8to15Count = 0;
  let todayBirthdaysCount = 0;
  const todayMmDd = todayIso.slice(5, 10);

  for (const s of nonExitedStudents) {
    const dobIso = s.dateOfBirth ? extractIsoDatePart(s.dateOfBirth) : null;
    if (dobIso && dobIso.slice(5, 10) === todayMmDd) {
      todayBirthdaysCount += 1;
    }
    const m = s.activeMembership;
    if (!m || m.status === "PAUSED") continue;
    const endIso = extractIsoDatePart(m.endDate);
    if (!endIso) continue;
    const daysLeft = diffCalendarDays(endIso, todayIso);
    if (daysLeft < 0 || m.status === "EXPIRED") {
      expiredMembershipsCount += 1;
    } else if (daysLeft <= 3) {
      expiring1to3Count += 1;
    } else if (daysLeft <= 7) {
      expiring4to7Count += 1;
    } else if (daysLeft <= 15) {
      expiring8to15Count += 1;
    }
  }

  const currentMonthDate = new Date(Date.UTC(clock.year, clock.month - 1, 1));
  const prevMonthDate = new Date(Date.UTC(clock.year, clock.month - 2, 1));
  const currentMonthPrefix = currentMonthDate.toISOString().slice(0, 7);
  const prevMonthPrefix = prevMonthDate.toISOString().slice(0, 7);
  const currentMonthLabel = currentMonthDate.toLocaleDateString("en-IN", {
    month: "short",
    timeZone: "UTC",
  });
  const prevMonthLabel = prevMonthDate.toLocaleDateString("en-IN", {
    month: "short",
    timeZone: "UTC",
  });
  const sumMonthCollection = (prefix: string) =>
    nonRefundPayments
      .filter((p) => (extractIsoDatePart(p.date) || "").startsWith(prefix))
      .reduce(
        (sum, p) => sum + (p.amountPaise ?? rupeesToPaise(p.amount || 0)),
        0
      );
  const currentMonthCollectionPaise = canViewFinancials
    ? sumMonthCollection(currentMonthPrefix)
    : 0;
  const prevMonthCollectionPaise = canViewFinancials
    ? sumMonthCollection(prevMonthPrefix)
    : 0;
  const todayCheckInsCount = attendanceEnabled
    ? scopedAttendances.filter(
        (a) => a.type === "CHECK_IN" && extractIsoDatePart(a.date) === todayIso
      ).length
    : 0;
  const todayRemindersCount = (db.reminderLogs ?? []).filter(
    (r) =>
      (r.tenantId || "") === sec.tenantId &&
      extractIsoDatePart(r.sentAt) === todayIso
  ).length;

  const scopedLockers = (db.lockers ?? []).filter((l) =>
    matchBranchId(l, effectiveBranchId, defaultBranchId)
  );
  const openLeads = scopedStudentLeads.filter((l) => l.outcome === "OPEN");
  const dueLeadsCount = scopedStudentLeads.filter((l) =>
    isLeadDueTodayOrOverdue(l, now.getTime())
  ).length;
  const uncontactedLeadsCount = openLeads.filter(
    (l) => l.stage === "new" && !l.lastContactedAt
  ).length;

  const pendingUpiVerifyCount = (db.paymentOrders ?? []).filter(
    (o) =>
      (o.tenantId || "") === sec.tenantId &&
      o.gatewayProvider === "UPI_DIRECT" &&
      o.status === "PENDING" &&
      Boolean(o.utrSubmitted)
  ).length;

  const extMeta = getTenantExtensionMeta(db, sec.tenantId);
  const openHelpdeskCount = (extMeta.helpdeskTickets ?? []).filter(
    (t) => t.status === "OPEN" || t.status === "IN_PROGRESS"
  ).length;
  const activeNoticesCount = (db.notices ?? []).filter((n) => {
    if ((n.tenantId || "") !== sec.tenantId) return false;
    const expIso = n.expiresAt ? extractIsoDatePart(n.expiresAt) : "";
    return !expIso || expIso >= todayIso;
  }).length;

  const tenantAllActiveSeatsCount = (db.seats ?? []).filter(
    (s) => s.isActive !== false && (!s.tenantId || s.tenantId === sec.tenantId)
  ).length;

  const subscriptionSummary =
    canModifySettings && tenant
      ? (() => {
          const subState = resolveTenantSubscriptionState(db, tenant, todayIso);
          const planDef = getSaasPlanByTier(tenant.subscriptionPlan || "PRO");
          return {
            planName: planDef.name,
            usedSeats: tenantAllActiveSeatsCount,
            maxSeats: getEffectiveMaxSeats(planDef.tier, subState.extraSeats),
          };
        })()
      : undefined;

  const moduleStats: DashboardModuleStats = {
    seats: {
      occupiedCount: overallOccupancy.occupiedCount,
      totalCount: overallOccupancy.totalCount,
      occupancyPercent: occupancyRate,
    },
    ...(attendanceEnabled
      ? {
          attendance: {
            insideCount: liveInside,
            todayCheckInsCount,
            overstayCount: overstaySessions.length,
          },
        }
      : {}),
    students: {
      activeCount: activeStudentsCount,
      totalCount: nonExitedStudents.length,
      expiredCount: expiredMembershipsCount,
      expiringCount: expiringStudents.length,
      expiring1to3Count,
      expiring4to7Count,
      expiring8to15Count,
      todayBirthdaysCount,
      needsActionCount: studentsNeedsActionCount,
      duesAccountCount: duesAgeing.items.length,
    },
    ...(typeof pendingAdmissionsCount === "number"
      ? { admissions: { pendingCount: pendingAdmissionsCount } }
      : {}),
    ...(canViewLeads
      ? {
          leads: {
            openCount: openLeads.length,
            dueCount: dueLeadsCount,
            uncontactedCount: uncontactedLeadsCount,
          },
        }
      : {}),
    ...(modules.waitlist
      ? {
          waitlist: {
            waitingCount: scopedWaitlist.filter((w) => w.status === "WAITING").length,
          },
        }
      : {}),
    ...(modules.lockers
      ? {
          lockers: {
            occupiedCount: scopedLockers.filter((l) => l.status === "ASSIGNED").length,
            totalCount: scopedLockers.length,
          },
        }
      : {}),
    ...(canViewFinancials
      ? {
          payments: {
            collectionByRangePaise,
            currentMonthLabel,
            currentMonthPaise: currentMonthCollectionPaise,
            prevMonthLabel,
            prevMonthPaise: prevMonthCollectionPaise,
            duesTotalPaise: duesAgeing.totalDuesPaise,
            duesAccountCount: duesAgeing.items.length,
          },
        }
      : {}),
    dailyClosing: {
      isRegisterClosed: todayClosed,
      closingPending,
      ...(canViewFinancials && todayDaySummary
        ? { todayCashPaise: todayDaySummary.cashPaise }
        : {}),
    },
    ...(modules.financeControls && canViewFinancials
      ? { financeControls: { pendingVerifyCount: pendingUpiVerifyCount } }
      : {}),
    ...(modules.expenses && canViewFinancials
      ? {
          expenses: {
            expensesByRangePaise,
            countByRange: countExpensesByRange,
          },
        }
      : {}),
    ...(contextHasPermission(sec, "REPORTS_FINANCIAL_VIEW") ||
    contextHasPermission(sec, "CSV_EXPORT")
      ? {
          reports: {
            renewalRatePercent: membershipMetrics.renewalRatePercent,
            ...(canViewFinancials
              ? {
                  netByRangePaise: {
                    today: collectionByRangePaise.today - expensesByRangePaise.today,
                    "7d": collectionByRangePaise["7d"] - expensesByRangePaise["7d"],
                    "30d": collectionByRangePaise["30d"] - expensesByRangePaise["30d"],
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(dashboardAppSummary
      ? {
          requests: { pendingCount: dashboardAppSummary.pendingRequestsCount },
          studentApp: {
            activatedCount: dashboardAppSummary.activatedCount,
            totalStudents: dashboardAppSummary.totalStudents,
          },
        }
      : {}),
    ...(modules.notices
      ? {
          notices: {
            activeCount: activeNoticesCount,
            todayRemindersCount,
          },
        }
      : {}),
    ...(modules.helpdesk
      ? { helpdesk: { openCount: openHelpdeskCount } }
      : {}),
    ...(modules.publicPage && targetBranch
      ? {
          publicPage: {
            status: targetBranch.publicStatus || "DRAFT",
            slug: targetBranch.slug || targetBranch.code.toLowerCase(),
          },
        }
      : {}),
    ...(subscriptionSummary ? { subscription: subscriptionSummary } : {}),
    settings: {
      branchesCount: tenantBranches.length,
      shiftsCount: allScopedShifts.length,
      plansCount: activePlans.length,
    },
  };

  // 10. Visual Analytics (Trend, Heatmap, Seat Inventory Mix, Financial Payment Split & Dues Ageing)
  let reservedOccupied = 0;
  let reservedTotal = 0;
  let rotationalOccupied = 0;
  let rotationalTotal = 0;
  for (const s of scopedSeats) {
    if (s.isActive === false) continue;
    const derived = deriveSeatStatusForShift(s, scopedStudents, undefined, scopedShifts);
    const isOcc = derived.status === "OCCUPIED" || derived.status === "EXPIRING";
    if (s.type === "ROTATIONAL") {
      rotationalTotal += 1;
      if (isOcc) rotationalOccupied += 1;
    } else {
      reservedTotal += 1;
      if (isOcc) reservedOccupied += 1;
    }
  }

  const analytics: DashboardAnalyticsPayload = {
    ...(attendanceEnabled
      ? {
          attendanceHeatmap: {
            byRange: {
              "7d": buildAttendanceHeatmapRangeData(
                scopedAttendances,
                addDaysIso(todayIso, -6),
                todayIso
              ),
              "30d": buildAttendanceHeatmapRangeData(
                scopedAttendances,
                addDaysIso(todayIso, -29),
                todayIso
              ),
            },
          },
        }
      : {}),
    seatTypeBreakdown: {
      reservedOccupied,
      reservedTotal,
      rotationalOccupied,
      rotationalTotal,
    },
    ...(canViewFinancials
      ? {
          paymentMixByRange: {
            today: computePaymentMixInWindow(nonRefundPayments, todayIso, todayIso),
            "7d": computePaymentMixInWindow(
              nonRefundPayments,
              addDaysIso(todayIso, -6),
              todayIso
            ),
            "30d": computePaymentMixInWindow(
              nonRefundPayments,
              addDaysIso(todayIso, -29),
              todayIso
            ),
          },
          duesAgeingSummary: {
            totalPaise: duesAgeing.totalDuesPaise,
            accountCount: duesAgeing.items.length,
            buckets: [
              { label: "0-7d", ...duesAgeing.buckets["0-7d"] },
              { label: "8-15d", ...duesAgeing.buckets["8-15d"] },
              { label: "16-30d", ...duesAgeing.buckets["16-30d"] },
              { label: "30+d", ...duesAgeing.buckets["30+d"] },
            ],
          },
        }
      : {}),
  };

  const payload: DashboardPayload = {
    asOf: clock.isoTimestamp,
    branchId: effectiveBranchId,
    branchName,
    isMultiBranch: tenantBranches.length > 1 && isOwnerOrAdmin,
    range,
    timeOfDayPhase,
    isMonthEndWeek: clock.isMonthEndWeek,
    permissions: {
      canViewFinancials,
      canViewStaffNames,
      canModifySettings,
    },
    modules,
    moduleStats,
    analytics,
    ...(typeof pendingAdmissionsCount === "number"
      ? { pendingAdmissionsCount }
      : {}),
    ...(todayDaySummary
      ? {
          todaySummary: {
            totalCollectionPaise: todayDaySummary.totalCollectionPaise,
            cashPaise: todayDaySummary.cashPaise,
            upiPaise: todayDaySummary.upiPaise,
            cardPaise: todayDaySummary.cardPaise,
            bankPaise: todayDaySummary.bankPaise,
            expensesPaise: todayDaySummary.expensesPaise,
            isRegisterClosed: todayClosed,
          },
        }
      : {}),
    ...(dashboardAppSummary ? { appSummary: dashboardAppSummary } : {}),
    ...(setupChecklist ? { setupChecklist } : {}),
    focus: sortedFocus.slice(0, 3),
    allFocus: sortedFocus,
    totalFocusCount: sortedFocus.length,
    snoozedOrDismissedRules,
    live,
    ...(tiles ? { tiles, availableTileIds: allowedTileIds, selectedTileIds } : {}),
    ...(rangeSnapshots ? { rangeSnapshots } : {}),
    ...(trend ? { trend } : {}),
    ...(boundedUpcoming.length > 0 ? { upcoming: boundedUpcoming } : {}),
    ...(monthEndSummary ? { monthEndSummary } : {}),
    ...(recentActivity.length > 0 ? { activity: recentActivity } : {}),
    quickActions,
  };

  return payload;
}

export function buildFocusEventRecord(params: {
  tenantId: string;
  branchId?: string | null;
  userId: string;
  ruleId: FocusRuleId;
  eventType: "VIEWED" | "ACTIONED" | "SNOOZED" | "DISMISSED";
  countAtTime: number;
}) {
  return {
    id: `foc-${crypto.randomUUID()}`,
    tenantId: params.tenantId,
    ...(params.branchId ? { branchId: params.branchId } : {}),
    userId: params.userId,
    ruleId: params.ruleId,
    eventType: params.eventType,
    countAtTime: Math.max(0, Math.round(params.countAtTime)),
    createdAt: new Date().toISOString(),
  };
}
