import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type {
  StudySpaceDatabase,
  ActiveSession,
  ActiveMembership,
  AuditLog,
  Branch,
  DailyClosing,
  Expense,
  IdempotencyRecord,
  Membership,
  MembershipPlan,
  PaymentTransaction,
  Seat,
  Shift,
  Student,
  StudentLead,
  LeadActivity,
  LeadTask,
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
  Tenant,
  User,
  AttendanceRecord,
} from "@/types";
import { rupeesToPaise, paiseToRupees } from "./money";
import { backfillDefaultBranches } from "./domain/reconciliation";
import {
  fetchPostgresDbWatermark,
  getLastLoadedPostgresWatermark,
  hasPrismaBaseline,
  loadDatabaseFromPrisma,
  saveDatabaseToPrisma,
  setLastLoadedPostgresWatermark,
} from "./db/prisma-repo";

const DB_DIR = process.env.VERCEL
  ? "/tmp/studyspace-data"
  : path.join(process.cwd(), "data");
const DB_FILE = path.join(DB_DIR, "studyspace-db.json");

const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IDEMPOTENCY_RECORDS = 500;

/**
 * Normalizes database payload ensuring two-way synchronization between
 * integer minor units (paise) and legacy floating point numbers (rupees),
 * while preserving all Sprint 2 governance and domain fields.
 */
export function normalizeDatabaseRecord(raw: unknown): StudySpaceDatabase {
  if (!raw || typeof raw !== "object") {
    return createCleanProductionDatabase();
  }

  const input = raw as Partial<StudySpaceDatabase>;
  const defaultTenantId = process.env.NODE_ENV === "test" ? "tenant-apex" : "";

  // Normalize plans
  const rawPlans = Array.isArray(input.plans) ? input.plans : [];
  const plans: MembershipPlan[] = rawPlans.map((p) => {
    const basePricePaise =
      typeof p.basePricePaise === "number"
        ? p.basePricePaise
        : rupeesToPaise(p.basePrice || 0);
    const basePrice = paiseToRupees(basePricePaise);
    return {
      ...p,
      tenantId: p.tenantId || defaultTenantId,
      basePricePaise,
      basePrice,
    };
  });

  // Normalize students and active/past memberships
  const rawStudents = Array.isArray(input.students) ? input.students : [];
  const students: Student[] = rawStudents.map((s) => {
    let activeMembership: ActiveMembership | undefined = s.activeMembership;
    if (activeMembership) {
      const feePaise =
        typeof activeMembership.feePaise === "number"
          ? activeMembership.feePaise
          : rupeesToPaise(activeMembership.fee || 0);
      const paidAmountPaise =
        typeof activeMembership.paidAmountPaise === "number"
          ? activeMembership.paidAmountPaise
          : rupeesToPaise(activeMembership.paidAmount || 0);
      const balanceDuePaise =
        typeof activeMembership.balanceDuePaise === "number"
          ? activeMembership.balanceDuePaise
          : rupeesToPaise(activeMembership.balanceDue || 0);

      activeMembership = {
        ...activeMembership,
        feePaise,
        paidAmountPaise,
        balanceDuePaise,
        fee: paiseToRupees(feePaise),
        paidAmount: paiseToRupees(paidAmountPaise),
        balanceDue: paiseToRupees(balanceDuePaise),
      };
    }

    const pastMemberships = (s.pastMemberships || []).map((pm) => {
      const feePaise =
        typeof pm.feePaise === "number" ? pm.feePaise : rupeesToPaise(pm.fee || 0);
      return {
        ...pm,
        feePaise,
        fee: paiseToRupees(feePaise),
      };
    });

    const depositPaise =
      typeof s.depositPaise === "number" ? s.depositPaise : rupeesToPaise(s.deposit || 0);
    const deposit = paiseToRupees(depositPaise);

    return {
      ...s,
      tenantId: s.tenantId || defaultTenantId,
      depositPaise,
      deposit,
      activeMembership,
      pastMemberships,
    };
  });

  // Normalize seats
  const rawSeats = Array.isArray(input.seats) ? input.seats : [];
  const seats: Seat[] = rawSeats.map((seat) => {
    const balanceDuePaise =
      typeof seat.balanceDuePaise === "number"
        ? seat.balanceDuePaise
        : rupeesToPaise(seat.balanceDue || 0);
    return {
      ...seat,
      tenantId: seat.tenantId || defaultTenantId,
      balanceDuePaise,
      balanceDue: paiseToRupees(balanceDuePaise),
    };
  });

  // Normalize payments (preserves transactionType, originalPaymentId, idempotencyKey)
  const rawPayments = Array.isArray(input.payments) ? input.payments : [];
  const payments: PaymentTransaction[] = rawPayments.map((p) => {
    const amountPaise =
      typeof p.amountPaise === "number" ? p.amountPaise : rupeesToPaise(p.amount || 0);
    const balanceRemainingPaise =
      typeof p.balanceRemainingPaise === "number"
        ? p.balanceRemainingPaise
        : rupeesToPaise(p.balanceRemaining || 0);
    return {
      ...p,
      tenantId: p.tenantId || defaultTenantId,
      amountPaise,
      balanceRemainingPaise,
      amount: paiseToRupees(amountPaise),
      balanceRemaining: paiseToRupees(balanceRemainingPaise),
    };
  });

  // Normalize daily closings (preserves denominations, breakdowns, user metadata, idempotencyKey)
  const rawClosings = Array.isArray(input.dailyClosings)
    ? input.dailyClosings
    : [];
  const dailyClosings: DailyClosing[] = rawClosings.map((c) => {
    const systemCashPaise =
      typeof c.systemCashPaise === "number"
        ? c.systemCashPaise
        : rupeesToPaise(c.systemCash || 0);
    const countedCashPaise =
      typeof c.countedCashPaise === "number"
        ? c.countedCashPaise
        : rupeesToPaise(c.countedCash || 0);
    const variancePaise =
      typeof c.variancePaise === "number"
        ? c.variancePaise
        : typeof c.variance === "number"
          ? rupeesToPaise(c.variance)
          : countedCashPaise - systemCashPaise;
    return {
      ...c,
      tenantId: c.tenantId || defaultTenantId,
      systemCashPaise,
      countedCashPaise,
      variancePaise,
      systemCash: paiseToRupees(systemCashPaise),
      countedCash: paiseToRupees(countedCashPaise),
      variance: paiseToRupees(variancePaise),
    };
  });

  // Normalize expenses
  const rawExpenses = Array.isArray(input.expenses) ? input.expenses : [];
  const expenses: Expense[] = rawExpenses.map((e) => {
    const amountPaise =
      typeof e.amountPaise === "number" ? e.amountPaise : rupeesToPaise(e.amount || 0);
    return {
      ...e,
      tenantId: e.tenantId || defaultTenantId,
      amountPaise,
      amount: paiseToRupees(amountPaise),
    };
  });

  const rawAttendance = Array.isArray(input.attendance)
    ? input.attendance
    : Array.isArray(input.attendances)
      ? input.attendances
      : [];
  const attendanceRecords: AttendanceRecord[] = rawAttendance.map((a) => ({
    ...a,
    tenantId: a.tenantId || defaultTenantId,
  }));

  const rawShifts = Array.isArray(input.shifts) ? input.shifts : [];
  const shifts: Shift[] = rawShifts.map((sh) => ({
    ...sh,
    tenantId: sh.tenantId || defaultTenantId,
  }));

  const memberships: Membership[] = Array.isArray(input.memberships)
    ? input.memberships
    : students
        .map((s) => s.activeMembership)
        .filter((m): m is ActiveMembership => Boolean(m));

  const counters = input.counters || {
    receipts: {},
    studentCodes: {},
  };

  const tenants = Array.isArray(input.tenants) ? input.tenants : [];
  const users = Array.isArray(input.users) ? input.users : [];
  const auditLogs: AuditLog[] = Array.isArray(input.auditLogs)
    ? input.auditLogs
    : [];
  const seatAssignments = Array.isArray(input.seatAssignments) ? input.seatAssignments : [];
  const roomLayouts = Array.isArray(input.roomLayouts) ? input.roomLayouts : [];
  const lockers = Array.isArray(input.lockers) ? input.lockers : [];
  const waitlist = Array.isArray(input.waitlist) ? input.waitlist : [];
  const pauseRecords = Array.isArray(input.pauseRecords) ? input.pauseRecords : [];
  const idempotencyRecords: IdempotencyRecord[] = Array.isArray(input.idempotencyRecords)
    ? input.idempotencyRecords
    : [];
  const activeSessions: ActiveSession[] = Array.isArray(input.activeSessions)
    ? input.activeSessions
    : [];

  const normalized: StudySpaceDatabase = {
    tenants,
    leads: Array.isArray(input.leads) ? input.leads : [],
    studentLeads: Array.isArray(input.studentLeads)
      ? (input.studentLeads as StudentLead[]).map((l) => ({
          ...l,
          tenantId: l.tenantId || defaultTenantId,
        }))
      : [],
    leadActivities: Array.isArray(input.leadActivities)
      ? (input.leadActivities as LeadActivity[]).map((a) => ({
          ...a,
          tenantId: a.tenantId || defaultTenantId,
        }))
      : [],
    leadTasks: Array.isArray(input.leadTasks)
      ? (input.leadTasks as LeadTask[]).map((t) => ({
          ...t,
          tenantId: t.tenantId || defaultTenantId,
        }))
      : [],
    otpChallenges: Array.isArray(input.otpChallenges)
      ? (input.otpChallenges as OtpChallenge[])
      : [],
    studentSessions: Array.isArray(input.studentSessions)
      ? (input.studentSessions as StudentSession[]).map((ss) => ({
          ...ss,
          tenantId: ss.tenantId || defaultTenantId,
        }))
      : [],
    studentDevices: Array.isArray(input.studentDevices)
      ? (input.studentDevices as StudentDevice[]).map((sd) => ({
          ...sd,
          tenantId: sd.tenantId || defaultTenantId,
        }))
      : [],
    activationLinks: Array.isArray(input.activationLinks)
      ? (input.activationLinks as ActivationLink[]).map((al) => ({
          ...al,
          tenantId: al.tenantId || defaultTenantId,
        }))
      : [],
    studentRequests: Array.isArray(input.studentRequests)
      ? (input.studentRequests as StudentRequest[]).map((sr) => ({
          ...sr,
          tenantId: sr.tenantId || defaultTenantId,
        }))
      : [],
    notices: Array.isArray(input.notices)
      ? (input.notices as Notice[]).map((n) => ({
          ...n,
          tenantId: n.tenantId || defaultTenantId,
        }))
      : [],
    notificationLogs: Array.isArray(input.notificationLogs)
      ? (input.notificationLogs as NotificationLog[]).map((nl) => ({
          ...nl,
          tenantId: nl.tenantId || defaultTenantId,
        }))
      : [],
    paymentOrders: Array.isArray(input.paymentOrders)
      ? (input.paymentOrders as PaymentOrder[]).map((po) => ({
          ...po,
          tenantId: po.tenantId || defaultTenantId,
        }))
      : [],
    guardianLinks: Array.isArray(input.guardianLinks)
      ? (input.guardianLinks as GuardianLink[]).map((gl) => ({
          ...gl,
          tenantId: gl.tenantId || defaultTenantId,
        }))
      : [],
    webAuthnCredentials: Array.isArray(input.webAuthnCredentials)
      ? (input.webAuthnCredentials as WebAuthnCredential[]).map((wc) => ({
          ...wc,
          tenantId: wc.tenantId || defaultTenantId,
        }))
      : [],
    erasureRequests: Array.isArray(input.erasureRequests)
      ? (input.erasureRequests as ErasureRequest[]).map((er) => ({
          ...er,
          tenantId: er.tenantId || defaultTenantId,
        }))
      : [],
    studentAppSettings: Array.isArray(input.studentAppSettings)
      ? (input.studentAppSettings as StudentAppSettings[]).map((sas) => ({
          ...sas,
          tenantId: sas.tenantId || defaultTenantId,
        }))
      : [],
    branches: Array.isArray(input.branches) ? input.branches : [],
    consentRecords: Array.isArray(input.consentRecords) ? input.consentRecords : [],
    users,
    seats,
    students,
    memberships,
    attendances: attendanceRecords,
    attendance: attendanceRecords,
    payments,
    activeSessions,
    dailyClosings,
    shifts,
    plans,
    expenses,
    auditLogs,
    seatAssignments,
    roomLayouts,
    lockers,
    waitlist,
    pauseRecords,
    reminderLogs: Array.isArray(input.reminderLogs) ? input.reminderLogs : [],
    dailySummaries: Array.isArray(input.dailySummaries) ? input.dailySummaries : [],
    focusEvents: Array.isArray(input.focusEvents) ? input.focusEvents : [],
    idempotencyRecords,
    counters,
    lastUpdated: input.lastUpdated || new Date().toISOString(),
  };

  backfillDefaultBranches(normalized);
  return normalized;
}

/**
 * Generates initial database records for automated tests from `__STUDYSPACE_TEST_SEED__`.
 * Outside tests, no mock data is bundled in application code; returns clean database instead.
 */
export function createInitialDatabase(): StudySpaceDatabase {
  const isTestEnv = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
  const testSeed = (
    globalThis as {
      __STUDYSPACE_TEST_SEED__?: {
        SHIFTS: Shift[];
        PLANS: MembershipPlan[];
        INITIAL_SEATS: Seat[];
        INITIAL_STUDENTS: Student[];
        INITIAL_ATTENDANCE: AttendanceRecord[];
        INITIAL_PAYMENTS: PaymentTransaction[];
        INITIAL_DAILY_CLOSINGS: DailyClosing[];
        INITIAL_TENANTS: Tenant[];
        INITIAL_USERS: User[];
        INITIAL_EXPENSES: Expense[];
        INITIAL_AUDIT_LOGS: AuditLog[];
      };
    }
  ).__STUDYSPACE_TEST_SEED__;

  if (!isTestEnv || !testSeed) {
    return createCleanProductionDatabase();
  }

  const activeMemberships = testSeed.INITIAL_STUDENTS
    .map((s) => s.activeMembership)
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  const todayIst = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

  const activeSessions: ActiveSession[] = testSeed.INITIAL_ATTENDANCE
    .filter((a) => a.type === "CHECK_IN")
    .map((a) => ({
      tenantId: "tenant-apex",
      studentId: a.studentId,
      studentName: a.studentName,
      seatCode: a.seatCode,
      shiftId: a.shiftId,
      shiftName: a.shiftName,
      checkInTime: a.timestamp,
      date: todayIst,
      elapsedMinutes: 90,
      isOverstaying: false,
      overstayStatus: "ON_TIME",
      overstayMinutes: 0,
    }));

  const raw: StudySpaceDatabase = {
    tenants: JSON.parse(JSON.stringify(testSeed.INITIAL_TENANTS)),
    leads: [],
    studentLeads: [],
    leadActivities: [],
    leadTasks: [],
    users: JSON.parse(JSON.stringify(testSeed.INITIAL_USERS)),
    seats: JSON.parse(JSON.stringify(testSeed.INITIAL_SEATS)),
    students: JSON.parse(JSON.stringify(testSeed.INITIAL_STUDENTS)),
    memberships: JSON.parse(JSON.stringify(activeMemberships)),
    attendances: JSON.parse(JSON.stringify(testSeed.INITIAL_ATTENDANCE)),
    attendance: JSON.parse(JSON.stringify(testSeed.INITIAL_ATTENDANCE)),
    payments: JSON.parse(JSON.stringify(testSeed.INITIAL_PAYMENTS)),
    activeSessions: JSON.parse(JSON.stringify(activeSessions)),
    dailyClosings: JSON.parse(JSON.stringify(testSeed.INITIAL_DAILY_CLOSINGS)),
    shifts: JSON.parse(JSON.stringify(testSeed.SHIFTS)),
    plans: JSON.parse(JSON.stringify(testSeed.PLANS)),
    expenses: JSON.parse(JSON.stringify(testSeed.INITIAL_EXPENSES)),
    auditLogs: JSON.parse(JSON.stringify(testSeed.INITIAL_AUDIT_LOGS)),
    seatAssignments: [],
    pauseRecords: [],
    idempotencyRecords: [],
    counters: {
      receipts: {},
      studentCodes: {},
    },
    lastUpdated: new Date().toISOString(),
  };

  return normalizeDatabaseRecord(raw);
}

function hashInitialPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Generates a clean production database with zero mock tenants/students/seats.
 * Seeds only the PLATFORM_ADMIN account so new libraries self-onboard via /start-trial.
 */
export function createCleanProductionDatabase(): StudySpaceDatabase {
  const platformAdmin = {
    id: "usr-platform-admin",
    email: "admin@studyspaceos.com",
    fullName: "Platform Admin",
    role: "PLATFORM_ADMIN" as const,
    tenantId: "platform",
    passwordHash: hashInitialPassword(
      process.env.PLATFORM_ADMIN_PASSWORD || "studyspace123"
    ),
    tokenVersion: 0,
    status: "ACTIVE" as const,
  };

  const raw: StudySpaceDatabase = {
    tenants: [],
    leads: [],
    studentLeads: [],
    leadActivities: [],
    leadTasks: [],
    branches: [],
    consentRecords: [],
    users: [platformAdmin],
    seats: [],
    students: [],
    memberships: [],
    attendances: [],
    attendance: [],
    payments: [],
    activeSessions: [],
    dailyClosings: [],
    shifts: [],
    plans: [],
    expenses: [],
    auditLogs: [],
    seatAssignments: [],
    roomLayouts: [],
    lockers: [],
    waitlist: [],
    pauseRecords: [],
    reminderLogs: [],
    dailySummaries: [],
    focusEvents: [],
    idempotencyRecords: [],
    counters: {
      receipts: {},
      studentCodes: {},
    },
    lastUpdated: new Date().toISOString(),
  };

  return normalizeDatabaseRecord(raw);
}

function shouldUsePostgresStore(): boolean {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return false;
  }
  const hasDbUrl = Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
  if (!hasDbUrl && process.env.NODE_ENV === "production") {
    throw new Error(
      "DATABASE_URL is required in production. Local JSON file fallback is disabled."
    );
  }
  return hasDbUrl;
}

import { isInsideRouteMutation } from "@/lib/domain/route-mutex";

// Short-lived Postgres read cache + watermark validation + in-flight coalescing
// Stored on globalThis so separate Next.js route/RSC bundles share the same pool cache.
const POSTGRES_READ_CACHE_TTL_MS = 10_000;
const POSTGRES_WATERMARK_TTL_MS = 600_000;

interface GlobalDbState {
  memoryCache: StudySpaceDatabase | null;
  lastLoadedMtimeMs: number;
  postgresCacheLoadedAtPerfMs: number;
  postgresWriteEpoch: number;
  activeWriteCount: number;
  lastPgWatermark: string | null;
  inflightPgRead: {
    epoch: number;
    promise: Promise<StudySpaceDatabase>;
  } | null;
  writeMutex: Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __studyspaceDbState?: GlobalDbState;
};

function getDbState(): GlobalDbState {
  if (!globalForDb.__studyspaceDbState) {
    globalForDb.__studyspaceDbState = {
      memoryCache: null,
      lastLoadedMtimeMs: 0,
      postgresCacheLoadedAtPerfMs: -Infinity,
      postgresWriteEpoch: 0,
      activeWriteCount: 0,
      lastPgWatermark: null,
      inflightPgRead: null,
      writeMutex: Promise.resolve(),
    };
  }
  return globalForDb.__studyspaceDbState;
}

function cloneDatabaseSnapshot(db: StudySpaceDatabase): StudySpaceDatabase {
  return typeof structuredClone === "function"
    ? structuredClone(db)
    : (JSON.parse(JSON.stringify(db)) as StudySpaceDatabase);
}

function withMutex<T>(operation: () => Promise<T>): Promise<T> {
  const state = getDbState();
  const next = state.writeMutex.then(operation, operation);
  state.writeMutex = next.then(
    () => {},
    () => {}
  );
  return next;
}

/**
 * Atomically writes database content to disk using temp file + rename.
 */
async function atomicWriteFile(data: StudySpaceDatabase): Promise<void> {
  const state = getDbState();
  await fs.mkdir(DB_DIR, { recursive: true });
  const tmpFile = path.join(DB_DIR, `studyspace-db.json.${crypto.randomUUID()}.tmp`);
  try {
    const serialized = JSON.stringify(data, null, 2);
    await fs.writeFile(tmpFile, serialized, "utf-8");
    await fs.rename(tmpFile, DB_FILE);
    try {
      const stat = await fs.stat(DB_FILE);
      state.lastLoadedMtimeMs = stat.mtimeMs;
    } catch {
      state.lastLoadedMtimeMs = Date.now();
    }
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

/**
 * Rehydrates database from disk if file was updated externally or if cache is empty.
 */
async function loadFromDisk(): Promise<StudySpaceDatabase> {
  const state = getDbState();
  try {
    const stat = await fs.stat(DB_FILE);
    if (state.memoryCache && stat.mtimeMs <= state.lastLoadedMtimeMs) {
      return state.memoryCache;
    }

    const content = await fs.readFile(DB_FILE, "utf-8");
    const parsed: unknown = JSON.parse(content);
    const normalized = normalizeDatabaseRecord(parsed);

    state.memoryCache = normalized;
    state.lastLoadedMtimeMs = stat.mtimeMs;
    return normalized;
  } catch (error: unknown) {
    const isNotFound = (error as NodeJS.ErrnoException).code === "ENOENT";
    if (isNotFound || !state.memoryCache) {
      const initial = createInitialDatabase();
      await atomicWriteFile(initial);
      state.memoryCache = initial;
      return initial;
    }
    // If corrupted JSON or read error, fallback safely to existing cache
    return state.memoryCache;
  }
}

/**
 * Rehydrates database from Supabase PostgreSQL via normalized Prisma tables
 * (when configured) or local disk. Never short-circuits on memoryCache in
 * Postgres mode so reads stay strictly consistent with live SQL rows.
 */
async function withPrismaReconnectRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/ConnectionClosed|ECONNRESET|terminating connection|Connection terminated/i.test(msg)) {
      return await fn();
    }
    throw err;
  }
}

/**
 * Invalidates the short-lived Postgres read cache and coalesced in-flight read.
 */
export function invalidateDatabaseCache(): void {
  const state = getDbState();
  state.postgresWriteEpoch += 1;
  state.postgresCacheLoadedAtPerfMs = -Infinity;
  state.lastPgWatermark = null;
  state.inflightPgRead = null;
}

async function loadDatabaseInternal(capturedEpoch?: number): Promise<StudySpaceDatabase> {
  const state = getDbState();
  if (shouldUsePostgresStore()) {
    const remotePayload = await withPrismaReconnectRetry(() => loadDatabaseFromPrisma());
    if (remotePayload) {
      const normalized = normalizeDatabaseRecord(remotePayload);
      if (capturedEpoch === undefined || capturedEpoch === state.postgresWriteEpoch) {
        state.memoryCache = normalized;
        state.postgresCacheLoadedAtPerfMs = performance.now();
        state.lastPgWatermark = getLastLoadedPostgresWatermark();
      }
      return normalized;
    }
    const initial = createCleanProductionDatabase();
    await withPrismaReconnectRetry(() => saveDatabaseToPrisma(initial));
    if (capturedEpoch === undefined || capturedEpoch === state.postgresWriteEpoch) {
      state.memoryCache = initial;
      state.postgresCacheLoadedAtPerfMs = performance.now();
      state.lastPgWatermark = null;
    }
    return initial;
  }

  return loadFromDisk();
}

/**
 * Retrieves full database snapshot, coalescing concurrent reads and using a
 * write-invalidated + watermark-verified cache in Postgres mode.
 */
export async function getDatabase(options?: {
  bypassCache?: boolean;
  readonly?: boolean;
}): Promise<StudySpaceDatabase> {
  const readonly = Boolean(options?.readonly);
  if (!shouldUsePostgresStore()) {
    return withMutex(async () => loadFromDisk());
  }

  const state = getDbState();
  const forceFresh = Boolean(options?.bypassCache) || isInsideRouteMutation();
  const returnSnapshot = (db: StudySpaceDatabase) =>
    readonly ? db : cloneDatabaseSnapshot(db);

  if (forceFresh || state.activeWriteCount > 0) {
    return withMutex(async () => {
      if (
        !options?.bypassCache &&
        state.activeWriteCount === 0 &&
        state.memoryCache &&
        state.lastPgWatermark
      ) {
        const currentWm = await withPrismaReconnectRetry(() =>
          fetchPostgresDbWatermark()
        ).catch(() => null);
        if (currentWm && currentWm === state.lastPgWatermark) {
          state.postgresCacheLoadedAtPerfMs = performance.now();
          return returnSnapshot(state.memoryCache);
        }
      }
      const epoch = state.postgresWriteEpoch;
      const loaded = await loadDatabaseInternal(epoch);
      return returnSnapshot(loaded);
    });
  }

  const nowPerf = performance.now();
  if (
    state.memoryCache &&
    nowPerf - state.postgresCacheLoadedAtPerfMs < POSTGRES_READ_CACHE_TTL_MS
  ) {
    return returnSnapshot(state.memoryCache);
  }

  if (
    state.memoryCache &&
    state.lastPgWatermark &&
    nowPerf - state.postgresCacheLoadedAtPerfMs < POSTGRES_WATERMARK_TTL_MS
  ) {
    const currentWm = await withPrismaReconnectRetry(() =>
      fetchPostgresDbWatermark()
    ).catch(() => null);
    if (currentWm && currentWm === state.lastPgWatermark) {
      state.postgresCacheLoadedAtPerfMs = performance.now();
      return returnSnapshot(state.memoryCache);
    }
  }

  if (state.inflightPgRead && state.inflightPgRead.epoch === state.postgresWriteEpoch) {
    const shared = await state.inflightPgRead.promise;
    return returnSnapshot(shared);
  }

  const requestEpoch = state.postgresWriteEpoch;
  const promise = loadDatabaseInternal(requestEpoch).finally(() => {
    if (state.inflightPgRead?.promise === promise) {
      state.inflightPgRead = null;
    }
  });
  state.inflightPgRead = { epoch: requestEpoch, promise };

  const loaded = await promise;
  return returnSnapshot(loaded);
}

/**
 * Alias for getDatabase.
 */
export const loadDatabase = getDatabase;

/**
 * Persists full or partial database update atomically to Supabase or disk and in-memory cache.
 */
export async function saveDatabase(
  data: Partial<StudySpaceDatabase> | StudySpaceDatabase
): Promise<void> {
  return withMutex(async () => {
    const state = getDbState();
    state.activeWriteCount += 1;
    invalidateDatabaseCache();
    try {
      const hasAllCoreArrays =
        Array.isArray(data.tenants) &&
        Array.isArray(data.users) &&
        Array.isArray(data.branches) &&
        Array.isArray(data.seats) &&
        Array.isArray(data.students) &&
        Array.isArray(data.payments) &&
        Array.isArray(data.shifts) &&
        Array.isArray(data.plans) &&
        Array.isArray(data.dailyClosings) &&
        Array.isArray(data.expenses) &&
        Array.isArray(data.auditLogs) &&
        Array.isArray(data.activeSessions);

      const current =
        shouldUsePostgresStore() && hasPrismaBaseline() && hasAllCoreArrays
          ? (data as StudySpaceDatabase)
          : await loadDatabaseInternal();

      const attendanceRecords =
        data.attendance || data.attendances || current.attendance || current.attendances;

      const merged: StudySpaceDatabase = {
        ...current,
        ...data,
        attendances: attendanceRecords,
        attendance: attendanceRecords,
        lastUpdated: new Date().toISOString(),
      };

      // If students updated but memberships not explicitly passed, sync memberships
      if (data.students && !data.memberships) {
        merged.memberships = data.students
          .map((s) => s.activeMembership)
          .filter((m): m is NonNullable<typeof m> => Boolean(m));
      }

      const normalized = normalizeDatabaseRecord(merged);

      if (shouldUsePostgresStore()) {
        await withPrismaReconnectRetry(() => saveDatabaseToPrisma(normalized));
        state.postgresWriteEpoch += 1;
        state.postgresCacheLoadedAtPerfMs = performance.now();
        // Keep Postgres watermark warm after commit so the next mutation/read validates in 1 SQL query
        const freshWm = await withPrismaReconnectRetry(() =>
          fetchPostgresDbWatermark()
        ).catch(() => null);
        state.lastPgWatermark = freshWm;
        setLastLoadedPostgresWatermark(freshWm);
      } else {
        await atomicWriteFile(normalized);
      }
      state.memoryCache = normalized;
    } finally {
      state.activeWriteCount = Math.max(0, state.activeWriteCount - 1);
    }
  });
}

/**
 * Resets database to pristine initial seed data and overwrites Postgres/disk.
 */
export async function resetDatabase(): Promise<StudySpaceDatabase> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("resetDatabase is disabled in production.");
  }
  return withMutex(async () => {
    const state = getDbState();
    state.activeWriteCount += 1;
    invalidateDatabaseCache();
    try {
      const pristine = createInitialDatabase();
      if (shouldUsePostgresStore()) {
        await saveDatabaseToPrisma(pristine);
        state.postgresWriteEpoch += 1;
        state.postgresCacheLoadedAtPerfMs = performance.now();
        const freshWm = await withPrismaReconnectRetry(() =>
          fetchPostgresDbWatermark()
        ).catch(() => null);
        state.lastPgWatermark = freshWm;
        setLastLoadedPostgresWatermark(freshWm);
      } else {
        await atomicWriteFile(pristine);
      }
      state.memoryCache = pristine;
      return cloneDatabaseSnapshot(pristine);
    } finally {
      state.activeWriteCount = Math.max(0, state.activeWriteCount - 1);
    }
  });
}

/**
 * Atomically updates a specific collection using an updater function.
 */
export async function updateEntity<K extends keyof StudySpaceDatabase>(
  collection: K,
  updater: (items: StudySpaceDatabase[K]) => StudySpaceDatabase[K]
): Promise<StudySpaceDatabase> {
  return withMutex(async () => {
    const state = getDbState();
    state.activeWriteCount += 1;
    invalidateDatabaseCache();
    try {
      const current = await loadDatabaseInternal();
      const updatedCollection = updater(current[collection]);

      const merged: StudySpaceDatabase = {
        ...current,
        [collection]: updatedCollection,
        lastUpdated: new Date().toISOString(),
      };

      if (collection === "attendance") {
        merged.attendances = updatedCollection as StudySpaceDatabase["attendances"];
      } else if (collection === "attendances") {
        merged.attendance = updatedCollection as StudySpaceDatabase["attendance"];
      }

      const normalized = normalizeDatabaseRecord(merged);

      if (shouldUsePostgresStore()) {
        await withPrismaReconnectRetry(() => saveDatabaseToPrisma(normalized));
        state.postgresWriteEpoch += 1;
        state.postgresCacheLoadedAtPerfMs = performance.now();
        // Keep Postgres watermark warm after commit so the next mutation/read validates in 1 SQL query
        const freshWm = await withPrismaReconnectRetry(() =>
          fetchPostgresDbWatermark()
        ).catch(() => null);
        state.lastPgWatermark = freshWm;
        setLastLoadedPostgresWatermark(freshWm);
      } else {
        await atomicWriteFile(normalized);
      }
      state.memoryCache = normalized;
      return cloneDatabaseSnapshot(normalized);
    } finally {
      state.activeWriteCount = Math.max(0, state.activeWriteCount - 1);
    }
  });
}

/**
 * Synchronously slices a full database snapshot to collections owned by `tenantId`.
 */
export function scopeDatabaseToTenant(
  db: StudySpaceDatabase,
  tenantId: string
): StudySpaceDatabase {
  const defaultTenantId = process.env.NODE_ENV === "test" ? "tenant-apex" : "";
  const effectiveTenantId = tenantId || defaultTenantId;
  const matches = (item: { tenantId?: string }) =>
    (item.tenantId || defaultTenantId) === effectiveTenantId;

  const tenantStudents = db.students.filter(matches);
  const tenantStudentIds = new Set(tenantStudents.map((s) => s.id));
  const tenantMembershipIds = new Set(
    tenantStudents
      .map((s) => s.activeMembership?.id)
      .filter((id): id is string => Boolean(id))
  );

  return {
    ...db,
    branches: (db.branches ?? []).filter(matches),
    consentRecords: (db.consentRecords ?? []).filter(
      (c) => c.tenantId === effectiveTenantId
    ),
    seats: db.seats.filter(matches),
    students: tenantStudents,
    memberships: db.memberships.filter((m) => {
      if ("studentId" in m && m.studentId) {
        return tenantStudentIds.has(m.studentId);
      }
      return tenantMembershipIds.has(m.id);
    }),
    attendances: db.attendances.filter(matches),
    attendance: db.attendance.filter(matches),
    payments: db.payments.filter(matches),
    activeSessions: db.activeSessions.filter((sess) => {
      if (sess.tenantId) {
        return sess.tenantId === effectiveTenantId;
      }
      return tenantStudentIds.has(sess.studentId);
    }),
    dailyClosings: db.dailyClosings.filter(matches),
    shifts: db.shifts.filter(matches),
    plans: db.plans.filter(matches),
    expenses: (db.expenses || []).filter(matches),
    auditLogs: (db.auditLogs || []).filter(matches),
    seatAssignments: (db.seatAssignments || []).filter(matches),
    pauseRecords: (db.pauseRecords || []).filter(matches),
    reminderLogs: (db.reminderLogs || []).filter(matches),
    dailySummaries: (db.dailySummaries || []).filter(matches),
    focusEvents: (db.focusEvents || []).filter(matches),
    studentLeads: (db.studentLeads || []).filter(matches),
    leadActivities: (db.leadActivities || []).filter(matches),
    leadTasks: (db.leadTasks || []).filter(matches),
    otpChallenges: (db.otpChallenges || []).filter(
      (c) => !c.tenantId || c.tenantId === effectiveTenantId
    ),
    studentSessions: (db.studentSessions || []).filter(matches),
    studentDevices: (db.studentDevices || []).filter(matches),
    activationLinks: (db.activationLinks || []).filter(matches),
    studentRequests: (db.studentRequests || []).filter(matches),
    notices: (db.notices || []).filter(matches),
    notificationLogs: (db.notificationLogs || []).filter(matches),
    paymentOrders: (db.paymentOrders || []).filter(matches),
    guardianLinks: (db.guardianLinks || []).filter(matches),
    webAuthnCredentials: (db.webAuthnCredentials || []).filter(matches),
    erasureRequests: (db.erasureRequests || []).filter(matches),
    studentAppSettings: (db.studentAppSettings || []).filter(matches),
    waitlist: (db.waitlist || []).filter(matches),
    lockers: (db.lockers || []).filter(matches),
    roomLayouts: (db.roomLayouts || []).filter(matches),
    idempotencyRecords: (db.idempotencyRecords || []).filter(
      (rec) => rec.tenantId === effectiveTenantId
    ),
  };
}

/**
 * Returns a tenant-scoped database view where all collections are isolated to the requested tenantId.
 * Orphaned memberships/sessions without a valid tenant student/membership link are excluded (fail-closed).
 */
export async function getTenantDatabase(
  tenantId: string,
  options?: { bypassCache?: boolean; readonly?: boolean }
): Promise<StudySpaceDatabase> {
  const db = await getDatabase({
    bypassCache: options?.bypassCache,
    readonly: true,
  });
  const scoped = scopeDatabaseToTenant(db, tenantId);
  return options?.readonly ? scoped : cloneDatabaseSnapshot(scoped);
}

/**
 * Creates a complete immutable audit log record with generated ID and timestamp.
 */
export function buildAuditLogEntry(
  event: Omit<AuditLog, "id" | "timestamp">
): AuditLog {
  return {
    ...event,
    id: `aud-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Prepends an immutable audit log entry into an in-memory database snapshot
 * so callers can persist both domain changes and audit logs in a single transaction.
 */
export function appendAuditLog(
  db: StudySpaceDatabase,
  event: Omit<AuditLog, "id" | "timestamp">
): AuditLog {
  const fullLog = buildAuditLogEntry(event);
  db.auditLogs = [fullLog, ...(db.auditLogs ?? [])];
  return fullLog;
}

/**
 * Appends an immutable audit log entry atomically to the persistent database.
 */
export async function logAuditEvent(
  event: Omit<AuditLog, "id" | "timestamp">
): Promise<AuditLog> {
  const fullLog = buildAuditLogEntry(event);

  await updateEntity("auditLogs", (logs) => [fullLog, ...(logs ?? [])]);
  return fullLog;
}

/**
 * Extracts an idempotency key from standard headers (`idempotency-key`, `x-idempotency-key`)
 * or request body (`body.idempotencyKey`).
 */
export function extractIdempotencyKey(
  request: Request,
  body?: Record<string, unknown> | null
): string | null {
  const headerKey =
    request.headers.get("idempotency-key") ?? request.headers.get("x-idempotency-key");
  if (typeof headerKey === "string" && headerKey.trim().length > 0) {
    return headerKey.trim();
  }

  const bodyKey = body?.idempotencyKey;
  if (typeof bodyKey === "string" && bodyKey.trim().length > 0) {
    return bodyKey.trim();
  }

  return null;
}

/**
 * Looks up a non-expired idempotency record scoped to `(tenantId, scope, key)`.
 */
export function findIdempotencyRecord(
  db: StudySpaceDatabase,
  tenantId: string,
  scope: string,
  key: string | null | undefined,
  nowMs: number = Date.now()
): IdempotencyRecord | undefined {
  if (!key || !key.trim()) {
    return undefined;
  }
  const cleanKey = key.trim();
  return (db.idempotencyRecords || []).find(
    (rec) =>
      rec.tenantId === tenantId &&
      rec.scope === scope &&
      rec.key === cleanKey &&
      Date.parse(rec.expiresAt) > nowMs
  );
}

/**
 * Prunes expired idempotency records, inserts/replaces the new entry on `db.idempotencyRecords`,
 * and enforces a bounded cap.
 */
export function upsertIdempotencyRecord(
  db: StudySpaceDatabase,
  entry: Omit<IdempotencyRecord, "createdAt" | "expiresAt"> & {
    ttlMs?: number;
    nowMs?: number;
  }
): IdempotencyRecord {
  const nowMs = entry.nowMs ?? Date.now();
  const ttlMs = entry.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;

  const record: IdempotencyRecord = {
    key: entry.key,
    tenantId: entry.tenantId,
    scope: entry.scope,
    requestHash: entry.requestHash,
    statusCode: entry.statusCode,
    responseBody: entry.responseBody,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
  };

  const sameTenant = (db.idempotencyRecords || []).filter(
    (rec) =>
      rec.tenantId === record.tenantId &&
      Date.parse(rec.expiresAt) > nowMs &&
      !(rec.scope === record.scope && rec.key === record.key)
  );
  const otherTenants = (db.idempotencyRecords || []).filter(
    (rec) =>
      rec.tenantId !== record.tenantId && Date.parse(rec.expiresAt) > nowMs
  );

  db.idempotencyRecords = [
    record,
    ...sameTenant.slice(0, MAX_IDEMPOTENCY_RECORDS - 1),
    ...otherTenants,
  ];
  return record;
}
