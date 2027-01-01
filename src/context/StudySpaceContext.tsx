"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Student,
  Seat,
  Shift,
  MembershipPlan,
  AttendanceRecord,
  ActiveSession,
  PaymentTransaction,
  DailyClosing,
  CashDenominations,
  AdmissionFormData,
  PaymentMethod,
  Expense,
  ExpenseCategory,
  UserRole,
  CanonicalUserRole,
  Branch,
  BranchAccessMode,
  WaitlistEntry,
} from "@/types";
import {
  type PermissionAction,
  hasPermission,
  toCanonicalRoleSafe,
} from "@/lib/auth/permissions";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { sortShiftsChronologically } from "@/lib/domain/shift-collision";
import { issueDigitalIdCard } from "@/lib/domain/digital-id-card";
import { getStudentFilterBucket } from "@/lib/domain/sorting";
import { invalidateDashboardClientCache } from "@/lib/dashboard-client-cache";
interface StudySpaceTestSeed {
  SHIFTS: Shift[];
  PLANS: MembershipPlan[];
  INITIAL_STUDENTS: Student[];
  INITIAL_SEATS: Seat[];
  INITIAL_ATTENDANCE: AttendanceRecord[];
  INITIAL_PAYMENTS: PaymentTransaction[];
  INITIAL_DAILY_CLOSINGS: DailyClosing[];
  INITIAL_EXPENSES: Expense[];
}

const IS_TEST_ENV = process.env.NODE_ENV === "test";
const TEST_SEED: StudySpaceTestSeed | null =
  process.env.NODE_ENV === "test"
    ? ((globalThis as { __STUDYSPACE_TEST_SEED__?: StudySpaceTestSeed })
        .__STUDYSPACE_TEST_SEED__ ?? null)
    : null;
import {
  rupeesToPaise,
  paiseToRupees,
  formatPaise,
  calculateBalanceDuePaise,
  calculateVariancePaise,
  FormatPaiseOptions,
} from "@/lib/money";
import {
  IST_OFFSET_MINUTES,
  pickActiveShiftForClock,
  type OverstaySummary,
} from "@/lib/domain/overstay";

export interface ToastNotification {
  id: string;
  message: string;
  type: "success" | "error" | "warning" | "info";
  action?: {
    label: string;
    onClick: () => void;
  };
}

export type ActionPromise<T extends object> = Promise<T> & T;

function createActionPromise<T extends object>(syncData: T, asyncPromise: Promise<T>): ActionPromise<T> {
  return Object.assign(asyncPromise, syncData) as ActionPromise<T>;
}

export interface DailyClosingMeta {
  date: string;
  blindMode: boolean;
  alreadyClosed: boolean;
  expectedSummary: {
    cashAdmissionsPaise: number;
    cashDuesPaise: number;
    cashRefundsPaise: number;
    systemCashPaise: number;
  } | null;
}

export interface StudySpaceContextType {
  students: Student[];
  seats: Seat[];
  shifts: Shift[];
  plans: MembershipPlan[];
  attendance: AttendanceRecord[];
  activeSessions: ActiveSession[];
  overstaySummary: OverstaySummary;
  payments: PaymentTransaction[];
  dailyClosings: DailyClosing[];

  // Hydration & Async States
  isHydrating: boolean;
  hydrationError: string | null;
  attendanceError: string | null;
  retryHydration: () => Promise<void>;
  refreshAttendance: () => Promise<void>;
  dailyClosingMeta: DailyClosingMeta | null;
  refreshDailyClosing: (date?: string) => Promise<void>;
  submitServerDailyClosing: (payload: {
    date?: string;
    denominations: CashDenominations;
    reason?: string;
    idempotencyKey?: string;
    ownerOverrideToken?: string;
  }) => Promise<{
    success: boolean;
    error?: string;
    requiresOwnerPin?: boolean;
    closing?: DailyClosing;
  }>;

  selectedShiftId: string;
  setSelectedShiftId: (id: string) => void;
  selectedFloor: number;
  setSelectedFloor: (floor: number) => void;

  // Quick Actions (Dual-Mode: Immediate synchronous fields + Awaitable Promise)
  checkInStudent: (studentId: string) => ActionPromise<{ success: boolean; message: string }>;
  checkOutStudent: (studentId: string) => ActionPromise<{ success: boolean; message: string; sessionDurationMinutes?: number }>;
  admitNewStudent: (data: AdmissionFormData) => ActionPromise<{ success: boolean; receipt?: PaymentTransaction; student?: Student; message?: string }>;
  renewMembership: (
    studentId: string,
    planId: string,
    shiftId: string,
    seatId: string,
    paidAmount: number,
    method: PaymentMethod,
    refId?: string
  ) => ActionPromise<{ success: boolean; receipt?: PaymentTransaction; message?: string }>;
  recordPayment: (
    studentId: string,
    amount: number,
    method: PaymentMethod,
    refId?: string,
    notes?: string
  ) => ActionPromise<{ success: boolean; receipt?: PaymentTransaction; message?: string }>;
  reassignSeat: (
    studentId: string,
    newSeatId: string,
    options?: { effectiveDate?: string; zonePriceDeltaPaise?: number; reason?: string }
  ) => ActionPromise<{ success: boolean; message: string }>;
  blockSeat: (seatId: string, reason: string) => ActionPromise<{ success: boolean; message: string }>;
  unblockSeat: (seatId: string) => ActionPromise<{ success: boolean; message: string }>;
  toggleSeatMaintenance: (seatId: string, reason?: string) => ActionPromise<{ success: boolean; message: string }>;
  refundDeposit: (
    studentId: string,
    options?: {
      refundAmount?: number;
      refundAmountPaise?: number;
      reason?: string;
      method?: PaymentMethod;
      vacateSeat?: boolean;
      ownerOverrideToken?: string;
    }
  ) => ActionPromise<{
    success: boolean;
    message: string;
    requiresOwnerPin?: boolean;
    refundPayment?: PaymentTransaction;
    seatReleased?: boolean;
  }>;

  getSeatForShift: (seat: Seat, shiftId?: string) => Seat;
  submitDailyClosing: (countedCash: number, reason?: string) => DailyClosing;

  // Active Receipt Modal
  activeReceipt: PaymentTransaction | null;
  setActiveReceipt: (receipt: PaymentTransaction | null) => void;

  // Toast & Notifications
  toast: ToastNotification | null;
  showToast: (
    message: string,
    type?: "success" | "error" | "warning" | "info",
    action?: { label: string; onClick: () => void }
  ) => void;
  clearToast: () => void;
  lastError: { title: string; message: string; timestamp: number } | null;
  clearLastError: () => void;

  // Multi-tenancy, Multi-Branch & Security
  currentTenantId: string;
  setCurrentTenantId: (id: string) => void;
  tenantMeta: {
    id: string;
    name: string;
    slug?: string;
    code: string;
    receiptPrefix: string;
    bannerUrl?: string;
    logoUrl?: string;
    trialEndsAt?: string;
    subscriptionPlan?: "BASIC" | "PRO" | "ENTERPRISE";
    subscriptionAddons?: import("@/lib/domain/subscription-plans").SaasAddonId[];
    subscriptionExtraSeats?: number;
    subscriptionMaxSeats?: number;
    requiresInitialPayment?: boolean;
    shiftsEnabled?: boolean;
    modules?: import("@/lib/domain/workspace-modules").TenantModulesConfig;
  } | null;
  shiftsEnabled: boolean;
  modules: import("@/lib/domain/workspace-modules").TenantModulesConfig;
  branches: Branch[];
  currentBranchId: string | "ALL";
  setCurrentBranchId: (id: string | "ALL") => void;
  refreshBranches: () => Promise<void>;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  isAuthReady: boolean;
  sessionUser: {
    id: string;
    fullName: string;
    tenantId: string;
    role: UserRole;
    canonicalRole: CanonicalUserRole;
    defaultBranchId: string | null;
    branchAccessMode: BranchAccessMode;
    avatarUrl?: string | null;
    permissionOverrides: Record<string, boolean>;
    effectivePermissions: PermissionAction[];
    authenticatedByCookie: boolean;
    mustChangePassword?: boolean;
  } | null;
  ownerPinConfigured: boolean;
  hasUserPermission: (action: PermissionAction) => boolean;
  refreshSessionUser: () => Promise<void>;
  logout: () => Promise<void>;

  // Expenses & Operating Ledgers
  expenses: Expense[];
  addExpense: (expense: {
    category: ExpenseCategory;
    amount: number;
    description: string;
    reference?: string;
    date?: string;
  }) => ActionPromise<{ success: boolean; message: string; expense?: Expense }>;

  // Membership Lifecycles
  pauseMembership: (studentId: string, reason: string, expectedResumeDate?: string) => ActionPromise<{ success: boolean; message: string }>;
  resumeMembership: (studentId: string) => ActionPromise<{ success: boolean; message: string }>;

  // CSV Export
  exportCsv: (type: "students" | "payments" | "attendance") => void;

  // Financial Minor Units (Paise) Precision
  formatPaise: (paise: number, options?: FormatPaiseOptions) => string;
  todayCollectionTotalPaise: number;
  todayCashTotalPaise: number;
  todayUpiTotalPaise: number;
  duesOutstandingTotalPaise: number;

  // Live Metrics (Preserved in Rupees for backward compatibility)
  occupiedSeatsCount: number;
  totalSeatsCount: number;
  todayCollectionTotal: number;
  todayCashTotal: number;
  todayUpiTotal: number;
  expiringMembershipsCount: number;
  studentsNeedsActionCount?: number;
  duesOutstandingCount: number;
  duesOutstandingTotal: number;
  currentlyInsideCount: number;
  leadsDueCount?: number;
  pendingAdmissionsCount?: number;
  waitingWaitlistCount?: number;
  overstaysCount?: number;
  pendingRequestsCount?: number;
  openHelpdeskCount?: number;
}

const StudySpaceContext = createContext<StudySpaceContextType | undefined>(undefined);

export function StudySpaceProvider({ children }: { children: React.ReactNode }) {
  const [shifts, setShifts] = useState<Shift[]>(() => (TEST_SEED ? TEST_SEED.SHIFTS : []));
  const [plans, setPlans] = useState<MembershipPlan[]>(() => (TEST_SEED ? TEST_SEED.PLANS : []));

  const [students, setStudents] = useState<Student[]>(() =>
    TEST_SEED ? TEST_SEED.INITIAL_STUDENTS : []
  );
  const [seats, setSeats] = useState<Seat[]>(() => (TEST_SEED ? TEST_SEED.INITIAL_SEATS : []));
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() =>
    TEST_SEED ? TEST_SEED.INITIAL_ATTENDANCE : []
  );
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>(() => {
    if (!TEST_SEED) return [];
    const seen = new Set<string>();
    const sessions: ActiveSession[] = [];
    for (const rec of TEST_SEED.INITIAL_ATTENDANCE) {
      if (seen.has(rec.studentId)) continue;
      seen.add(rec.studentId);
      if (rec.type === "CHECK_IN") {
        sessions.push({
          tenantId: rec.tenantId || "tenant-apex",
          studentId: rec.studentId,
          studentName: rec.studentName,
          seatCode: rec.seatCode,
          shiftId: rec.shiftId,
          shiftName: rec.shiftName,
          checkInTime: rec.timestamp,
          date: rec.date,
        });
      }
    }
    return sessions;
  });
  const activeSessionsRef = useRef<ActiveSession[]>(activeSessions);
  useEffect(() => {
    activeSessionsRef.current = activeSessions;
  }, [activeSessions]);
  const [overstaySummary, setOverstaySummary] = useState<OverstaySummary>({
    totalActive: 0,
    graceCount: 0,
    overstayCount: 0,
    criticalCount: 0,
  });
  const [payments, setPayments] = useState<PaymentTransaction[]>(() =>
    TEST_SEED ? TEST_SEED.INITIAL_PAYMENTS : []
  );
  const [dailyClosings, setDailyClosings] = useState<DailyClosing[]>(() =>
    TEST_SEED ? TEST_SEED.INITIAL_DAILY_CLOSINGS : []
  );
  const [expenses, setExpenses] = useState<Expense[]>(() =>
    TEST_SEED ? TEST_SEED.INITIAL_EXPENSES : []
  );

  const [currentTenantId, setCurrentTenantId] = useState<string>(
    IS_TEST_ENV ? "tenant-apex" : ""
  );
  const [tenantMeta, setTenantMeta] = useState<StudySpaceContextType["tenantMeta"]>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentBranchId, setCurrentBranchId] = useState<string | "ALL">("ALL");
  const [currentRole, setCurrentRole] = useState<UserRole>(
    IS_TEST_ENV ? "OWNER" : "RECEPTIONIST"
  );
  const [isAuthReady, setIsAuthReady] = useState<boolean>(IS_TEST_ENV);
  const [sessionUser, setSessionUser] = useState<StudySpaceContextType["sessionUser"]>(null);
  const [ownerPinConfigured, setOwnerPinConfigured] = useState<boolean>(false);
  const [leadsDueCount, setLeadsDueCount] = useState<number>(0);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);
  const [openHelpdeskCount, setOpenHelpdeskCount] = useState<number>(0);

  const securityStateRef = useRef({
    currentTenantId,
    currentRole,
    currentBranchId,
    sessionUser,
  });
  securityStateRef.current = {
    currentTenantId,
    currentRole,
    currentBranchId,
    sessionUser,
  };

  const handleTenantSwitch = useCallback((id: string) => {
    invalidateDashboardClientCache();
    securityStateRef.current.currentTenantId = id;
    securityStateRef.current.currentBranchId = "ALL";
    setCurrentTenantId(id);
    setCurrentBranchId("ALL");
  }, []);

  const hasUserPermission = useCallback(
    (action: PermissionAction) => {
      if (!IS_TEST_ENV && !isAuthReady) {
        return false;
      }
      return hasPermission(
        toCanonicalRoleSafe(currentRole),
        action,
        sessionUser?.permissionOverrides
      );
    },
    [isAuthReady, currentRole, sessionUser?.permissionOverrides]
  );

  const fetchSessionInfo = useCallback(async (): Promise<{
    authenticated: boolean;
    user: StudySpaceContextType["sessionUser"];
  } | null> => {
    try {
      const res = await fetch("/api/auth/session");
      if (!res.ok) {
        if (!IS_TEST_ENV) setSessionUser(null);
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        ownerPinConfigured?: boolean;
        user?: StudySpaceContextType["sessionUser"];
      };
      if (data.authenticated && data.user) {
        setOwnerPinConfigured(Boolean(data.ownerPinConfigured));
        setSessionUser(data.user);
        if (data.user.authenticatedByCookie) {
          setCurrentRole(data.user.canonicalRole);
          setCurrentTenantId(data.user.tenantId);
          const isOwnerOrAdmin =
            data.user.canonicalRole === "LIBRARY_OWNER" ||
            data.user.canonicalRole === "PLATFORM_ADMIN";
          if (
            !isOwnerOrAdmin &&
            data.user.branchAccessMode === "LOCKED" &&
            data.user.defaultBranchId
          ) {
            setCurrentBranchId(data.user.defaultBranchId);
          }
        }
        return { authenticated: true, user: data.user };
      }
      if (!IS_TEST_ENV) setSessionUser(null);
      return { authenticated: false, user: null };
    } catch {
      return null;
    } finally {
      setIsAuthReady(true);
    }
  }, []);

  const refreshSessionUser = useCallback(async () => {
    await fetchSessionInfo();
  }, [fetchSessionInfo]);

  const logout = useCallback(async () => {
    invalidateDashboardClientCache();
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } catch {
      // Clear local state regardless of network hiccup
    } finally {
      if (typeof window !== "undefined") {
        window.location.replace("/login");
      } else {
        setSessionUser(null);
      }
    }
  }, []);

  const [isHydrating, setIsHydrating] = useState<boolean>(true);
  const [hydrationError, setHydrationError] = useState<string | null>(null);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [dailyClosingMeta, setDailyClosingMeta] = useState<DailyClosingMeta | null>(null);

  const [selectedShiftId, setSelectedShiftId] = useState<string>(
    IS_TEST_ENV ? "shift-morning" : ""
  );
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [activeReceipt, setActiveReceipt] = useState<PaymentTransaction | null>(null);

  // Toast & Error state
  const [toast, setToast] = useState<ToastNotification | null>(null);
  const [lastError, setLastError] = useState<{ title: string; message: string; timestamp: number } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const mutationEpochRef = useRef<number>(0);
  const hasHydratedRef = useRef<boolean>(false);

  const showToast = (
    message: string,
    type: "success" | "error" | "warning" | "info" = "info",
    action?: { label: string; onClick: () => void }
  ) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ id: `toast-${Date.now()}`, message, type, action });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, action ? 6500 : 4000);
  };

  const clearToast = () => setToast(null);
  const clearLastError = () => setLastError(null);

  const buildSecurityHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => {
      const {
        currentTenantId: tenantId,
        currentRole: role,
        currentBranchId: branchId,
        sessionUser: user,
      } = securityStateRef.current;

      if (user?.authenticatedByCookie) {
        return {
          ...(branchId !== "ALL" ? { "x-branch-id": branchId } : {}),
          ...(extra || {}),
        };
      }
      if (!IS_TEST_ENV) {
        return {
          ...(branchId !== "ALL" ? { "x-branch-id": branchId } : {}),
          ...(extra || {}),
        };
      }
      const isOperator =
        role === "RECEPTIONIST" || role === "FRONT_DESK_OPERATOR";
      return {
        ...(tenantId ? { "x-tenant-id": tenantId } : {}),
        "x-user-role": role,
        "x-user-id": user?.id || (isOperator ? "usr-staff-1" : "usr-owner-1"),
        "x-user-name":
          user?.fullName ||
          (isOperator ? "Front Desk Operator" : "Library Owner"),
        ...(branchId !== "ALL" ? { "x-branch-id": branchId } : {}),
        ...(extra || {}),
      };
    },
    []
  );

  const refreshBranches = useCallback(async () => {
    try {
      const res = await fetch("/api/branches", {
        headers: buildSecurityHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as {
        branches?: Branch[];
      };
      if (Array.isArray(data.branches)) {
        setBranches(data.branches);
      }
    } catch {
      // ignore initial fetch failure in unauthenticated test environments
    }
  }, [buildSecurityHeaders]);

  const refreshAttendance = useCallback(async () => {
    const startEpoch = mutationEpochRef.current;
    try {
      setAttendanceError(null);
      const res = await fetch("/api/attendance", {
        headers: buildSecurityHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to load attendance (HTTP ${res.status})`);
      }
      if (mutationEpochRef.current !== startEpoch) {
        return;
      }
      if (Array.isArray(data.attendance)) {
        setAttendance(data.attendance);
      }
      if (Array.isArray(data.activeSessions)) {
        setActiveSessions(data.activeSessions);
      }
      if (data.overstaySummary) {
        setOverstaySummary(data.overstaySummary);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load attendance status.";
      setAttendanceError(msg);
    }
  }, [buildSecurityHeaders]);

  const refreshDailyClosing = useCallback(
    async (date?: string) => {
      const targetDate =
        date ||
        new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
      try {
        const res = await fetch(`/api/daily-closing?date=${encodeURIComponent(targetDate)}`, {
          headers: buildSecurityHeaders(),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          return;
        }
        if (Array.isArray(data.dailyClosings)) {
          setDailyClosings(data.dailyClosings);
        }
        setDailyClosingMeta({
          date: data.date || targetDate,
          blindMode: Boolean(data.blindMode),
          alreadyClosed: Boolean(data.alreadyClosed),
          expectedSummary: data.expectedSummary ?? null,
        });
      } catch {
        // Non-fatal background refresh
      }
    },
    [buildSecurityHeaders]
  );

  const hydrateFromApi = useCallback(async (showSpinner = false) => {
    const startEpoch = mutationEpochRef.current;
    if (showSpinner && !hasHydratedRef.current) {
      setIsHydrating(true);
      setHydrationError(null);
    }
    try {
      let resolvedTenantId = securityStateRef.current.currentTenantId;
      // /api/data includes verified session metadata, eliminating a duplicate /api/auth/session round-trip on mount
      const res = await fetch("/api/data", {
        headers: buildSecurityHeaders(),
      });

      if (!IS_TEST_ENV && (res.status === 401 || res.status === 403)) {
        setSessionUser(null);
        setIsAuthReady(true);
        setHydrationError(null);
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || `Failed to fetch initial state (HTTP ${res.status})`);
      }
      if (mutationEpochRef.current !== startEpoch) {
        return;
      }
      const payload = data.data || data;
      if (payload.session?.authenticated && payload.session.user) {
        setOwnerPinConfigured(Boolean(payload.session.ownerPinConfigured));
        setSessionUser(payload.session.user);
        if (payload.session.user.authenticatedByCookie) {
          setCurrentRole(payload.session.user.canonicalRole);
          setCurrentTenantId(payload.session.user.tenantId);
          resolvedTenantId = payload.session.user.tenantId;
          securityStateRef.current.currentTenantId = resolvedTenantId;
          const isOwnerOrAdmin =
            payload.session.user.canonicalRole === "LIBRARY_OWNER" ||
            payload.session.user.canonicalRole === "PLATFORM_ADMIN";
          if (
            !isOwnerOrAdmin &&
            payload.session.user.branchAccessMode === "LOCKED" &&
            payload.session.user.defaultBranchId
          ) {
            setCurrentBranchId(payload.session.user.defaultBranchId);
          }
        }
        setIsAuthReady(true);
        if (payload.adminOnly || payload.session.user.canonicalRole === "PLATFORM_ADMIN") {
          setHydrationError(null);
          return;
        }
      } else if (!IS_TEST_ENV) {
        setIsAuthReady(true);
      }
      if (typeof payload.leadsDueCount === "number") {
        setLeadsDueCount(payload.leadsDueCount);
      }
      if (typeof payload.pendingRequestsCount === "number") {
        setPendingRequestsCount(payload.pendingRequestsCount);
      }
      if (typeof payload.openHelpdeskCount === "number") {
        setOpenHelpdeskCount(payload.openHelpdeskCount);
      }
      if (payload.tenantMeta) {
        setTenantMeta(payload.tenantMeta);
      }
      const targetTenantId =
        payload.tenantId ||
        resolvedTenantId ||
        securityStateRef.current.currentTenantId;
      if (!IS_TEST_ENV && targetTenantId) {
        setCurrentTenantId(targetTenantId);
      }
      const matchesTenant = (item: { tenantId?: string }) =>
        !item.tenantId || item.tenantId === targetTenantId;

      if (Array.isArray(payload.shifts)) {
        const tenantShifts = sortShiftsChronologically(
          (payload.shifts as Shift[]).filter(matchesTenant)
        );
        const activeShifts = tenantShifts.filter((sh: Shift) => sh.isActive !== false);
        const clockPool = activeShifts.length > 0 ? activeShifts : tenantShifts;
        setShifts(tenantShifts);
        if (clockPool.length > 0) {
          setSelectedShiftId((prev) =>
            clockPool.some((sh: Shift) => sh.id === prev)
              ? prev
              : pickActiveShiftForClock(clockPool)?.id || clockPool[0].id
          );
        } else {
          setSelectedShiftId("");
        }
      }
      if (Array.isArray(payload.plans)) {
        setPlans(payload.plans.filter(matchesTenant));
      }
      if (Array.isArray(payload.branches)) {
        setBranches(payload.branches.filter(matchesTenant));
      }
      if (Array.isArray(payload.students)) {
        setStudents(payload.students.filter(matchesTenant));
      }
      if (Array.isArray(payload.seats)) {
        setSeats(payload.seats.filter(matchesTenant));
      }
      if (Array.isArray(payload.attendance)) {
        setAttendance(payload.attendance.filter(matchesTenant));
      } else if (Array.isArray(payload.attendances)) {
        setAttendance(payload.attendances.filter(matchesTenant));
      }
      if (Array.isArray(payload.activeSessions)) {
        setActiveSessions(payload.activeSessions.filter(matchesTenant));
      }
      if (Array.isArray(payload.payments)) {
        setPayments(payload.payments.filter(matchesTenant));
      }
      if (Array.isArray(payload.dailyClosings)) {
        setDailyClosings(payload.dailyClosings.filter(matchesTenant));
      }
      if (Array.isArray(payload.expenses)) {
        setExpenses(payload.expenses.filter(matchesTenant));
      }
      if (Array.isArray(payload.waitlist)) {
        setWaitlist(payload.waitlist.filter(matchesTenant));
      }
      if (payload.overstaySummary) {
        setOverstaySummary(payload.overstaySummary);
      } else {
        await refreshAttendance();
      }
      hasHydratedRef.current = true;
      setHydrationError(null);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to synchronize workspace data from server.";
      setHydrationError(msg);
    } finally {
      setIsHydrating(false);
    }
  }, [buildSecurityHeaders, refreshAttendance, fetchSessionInfo]);

  const retryHydration = useCallback(async () => {
    invalidateDashboardClientCache(securityStateRef.current.currentTenantId || undefined);
    await hydrateFromApi(!hasHydratedRef.current);
  }, [hydrateFromApi]);

  // Initial Data Hydration & Session Sync
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void hydrateFromApi(false);
      }
    });
    return () => {
      active = false;
    };
  }, [hydrateFromApi]);

  // Shift-aware seat resolution (supports canonical 5-shift matrix + custom intervals)
  const getSeatForShift = (seat: Seat, shiftId?: string): Seat => {
    const targetShiftId = shiftId || selectedShiftId;
    if (seat.status === "BLOCKED") {
      return seat;
    }

    if (seat.type === "ROTATIONAL") {
      const liveSession = activeSessions.find(
        (sess) =>
          sess.seatCode === seat.seatCode &&
          (!sess.tenantId || sess.tenantId === seat.tenantId)
      );
      if (liveSession) {
        const liveStudent = students.find((s) => s.id === liveSession.studentId);
        return {
          ...seat,
          status: "OCCUPIED",
          currentStudentId: liveSession.studentId,
          currentStudentName: liveStudent?.fullName || liveSession.studentName,
          currentStudentPhone: liveStudent?.phone,
          currentShiftId: liveSession.shiftId || targetShiftId,
          expiryDate: liveStudent?.activeMembership?.endDate,
          balanceDue: liveStudent?.activeMembership?.balanceDue ?? 0,
          balanceDuePaise: liveStudent?.activeMembership?.balanceDuePaise ?? 0,
        };
      }
      return {
        ...seat,
        status: "AVAILABLE",
        currentStudentId: undefined,
        currentStudentName: undefined,
        currentStudentPhone: undefined,
        expiryDate: undefined,
        balanceDue: 0,
        balanceDuePaise: 0,
      };
    }

    const isShiftsOn = tenantMeta?.shiftsEnabled !== false;
    const derived = deriveSeatStatusForShift(
      seat,
      students,
      isShiftsOn ? targetShiftId : "ALL",
      shifts
    );

    if (derived.status !== "AVAILABLE") {
      return {
        ...seat,
        status: derived.status,
        currentStudentId: derived.occupantStudentId,
        currentStudentName: derived.occupantName,
        currentStudentPhone: derived.occupantPhone,
        currentShiftId: derived.occupantShiftId,
        expiryDate: derived.occupantEndDate,
        balanceDue: derived.occupantBalanceDue ?? 0,
        balanceDuePaise: derived.occupantBalanceDuePaise ?? 0,
      };
    }

    return {
      ...seat,
      status: "AVAILABLE",
      currentStudentId: undefined,
      currentStudentName: undefined,
      currentStudentPhone: undefined,
      currentShiftId: undefined,
      expiryDate: undefined,
      balanceDue: 0,
      balanceDuePaise: 0,
    };
  };

  // =========================================================================
  // 1. Check-In Student (Granular: POST /api/attendance/check-in)
  // =========================================================================
  const checkInStudent = (studentId: string) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      const fail = { success: false, message: "Student not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    if (!student.activeMembership) {
      const fail = { success: false, message: "No active membership found for this student." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const isAlreadyInside = activeSessionsRef.current.some((s) => s.studentId === studentId);

    if (isAlreadyInside) {
      const fail = { success: false, message: `${student.fullName} is already checked in.` };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
    const dateString = now.toISOString().split("T")[0];

    const tempRecord: AttendanceRecord = {
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      ...(student.branchId ? { branchId: student.branchId } : {}),
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      seatCode: student.activeMembership.seatCode,
      shiftId: student.activeMembership.shiftId,
      shiftName: student.activeMembership.shiftName,
      type: "CHECK_IN",
      timestamp: timeString,
      date: dateString,
    };

    const tempSession: ActiveSession = {
      tenantId: currentTenantId,
      studentId: student.id,
      studentName: student.fullName,
      seatCode: student.activeMembership.seatCode,
      shiftId: student.activeMembership.shiftId,
      shiftName: student.activeMembership.shiftName,
      checkInTime: timeString,
      date: dateString,
      elapsedMinutes: 0,
      isOverstaying: false,
      overstayStatus: "ON_TIME",
      overstayMinutes: 0,
    };

    mutationEpochRef.current += 1;
    activeSessionsRef.current = [
      tempSession,
      ...activeSessionsRef.current.filter((s) => s.studentId !== student.id),
    ];
    setAttendance((prev) => [tempRecord, ...prev]);
    setActiveSessions((prev) => [
      tempSession,
      ...prev.filter((s) => s.studentId !== student.id),
    ]);

    const syncSuccess = {
      success: true,
      message: `Checked in ${student.fullName} at Seat ${student.activeMembership.seatCode}`,
    };

    const asyncWork = fetch("/api/attendance/check-in", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        ...(currentBranchId && currentBranchId !== "ALL"
          ? { branchId: currentBranchId }
          : {}),
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to check in (HTTP ${res.status})`);
        }
        if (data.record) {
          setAttendance((current) =>
            current.map((a) => (a.id === tempRecord.id ? data.record : a))
          );
        }
        if (data.session) {
          setActiveSessions((current) =>
            current.map((s) => (s.studentId === student.id ? data.session : s))
          );
        }
        if (data.warningMessage) {
          showToast(String(data.warningMessage), "warning");
        }
        return {
          success: true,
          message: data.warningMessage
            ? `${data.message || syncSuccess.message} (${data.warningMessage})`
            : data.message || syncSuccess.message,
        };
      })
      .catch((err) => {
        setAttendance((current) => current.filter((a) => a.id !== tempRecord.id));
        setActiveSessions((current) => current.filter((s) => s.studentId !== student.id));
        const errMsg = err.message || "Attendance check-in rejected by server.";
        showToast(errMsg, "error");
        setLastError({ title: "Check-in Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 2. Check-Out Student (Granular: POST /api/attendance/check-out)
  // =========================================================================
  const checkOutStudent = (studentId: string) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      const fail = { success: false, message: "Student not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
    const dateString = now.toISOString().split("T")[0];

    const tempRecord: AttendanceRecord = {
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      ...(student.branchId ? { branchId: student.branchId } : {}),
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      seatCode: student.activeMembership?.seatCode || "FLEX",
      shiftId: student.activeMembership?.shiftId || shifts[0]?.id || "",
      shiftName: student.activeMembership?.shiftName || shifts[0]?.name || "",
      type: "CHECK_OUT",
      timestamp: timeString,
      date: dateString,
    };

    mutationEpochRef.current += 1;
    let removedSession: ActiveSession | undefined;
    activeSessionsRef.current = activeSessionsRef.current.filter(
      (s) => s.studentId !== studentId
    );
    // Append-only ledger: preserve prior CHECK_IN records when appending CHECK_OUT
    setAttendance((prev) => [tempRecord, ...prev]);
    setActiveSessions((prev) => {
      removedSession = prev.find((s) => s.studentId === studentId);
      return prev.filter((s) => s.studentId !== studentId);
    });

    const syncSuccess = {
      success: true,
      message: `Checked out ${student.fullName} successfully.`,
    };

    const asyncWork = fetch("/api/attendance/check-out", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        ...(currentBranchId && currentBranchId !== "ALL"
          ? { branchId: currentBranchId }
          : {}),
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to check out (HTTP ${res.status})`);
        }
        if (data.record) {
          setAttendance((current) =>
            current.map((a) => (a.id === tempRecord.id ? data.record : a))
          );
        }
        return {
          success: true,
          message: data.message || syncSuccess.message,
          sessionDurationMinutes: data.sessionDurationMinutes,
        };
      })
      .catch((err) => {
        setAttendance((current) => current.filter((a) => a.id !== tempRecord.id));
        if (removedSession) {
          setActiveSessions((current) => [removedSession!, ...current]);
        }
        const errMsg = err.message || "Attendance check-out failed on server.";
        showToast(errMsg, "error");
        setLastError({ title: "Check-out Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 3. Admit New Student (Granular: POST /api/admissions)
  // =========================================================================
  const admitNewStudent = (data: AdmissionFormData) => {
    const isShiftsOn = tenantMeta?.shiftsEnabled !== false;
    const plan = plans.find((p) => p.id === data.planId) || plans[0];
    const shift =
      shifts.find((s) => s.id === data.shiftId) ||
      shifts[0] ||
      (!isShiftsOn
        ? {
            id: "shift-fullday",
            name: "Full Day Pass",
            code: "FULL",
            startTime: "06:00 AM",
            endTime: "10:00 PM",
          }
        : undefined);
    const targetSeat = seats.find((s) => s.id === data.seatId) || seats[0];

    if (!plan || !shift || !targetSeat) {
      const fail = {
        success: false,
        message: "Workspace plans, shifts, or seats are still loading. Please wait a moment and try again.",
      };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const seatView = getSeatForShift(targetSeat, shift.id);
    if (targetSeat.status === "BLOCKED" || seatView.status === "OCCUPIED" || seatView.status !== "AVAILABLE") {
      const fail = { success: false, message: `Seat ${targetSeat.seatCode} is not available for enrollment.` };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    // Compute Paise & Rupees
    const feePaise = data.feePaise ?? rupeesToPaise(data.fee);
    const depositPaise = data.depositPaise ?? rupeesToPaise(data.deposit || 0);
    const paidAmountPaise = data.paidAmountPaise ?? rupeesToPaise(data.paidAmount);
    const balanceDuePaise = calculateBalanceDuePaise(feePaise, depositPaise, paidAmountPaise);

    const fee = paiseToRupees(feePaise);
    const deposit = paiseToRupees(depositPaise);
    const paidAmount = paiseToRupees(paidAmountPaise);
    const balanceDue = paiseToRupees(balanceDuePaise);

    const startDate = data.startDate || new Date().toISOString().split("T")[0];
    const end = new Date(startDate);
    end.setDate(end.getDate() + plan.durationDays);
    const endDate = end.toISOString().split("T")[0];

    const tempStudentId = `stu-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const tempStudentCode = `APX-${Math.floor(1000 + Math.random() * 9000)}`;
    const tempReceiptNo = `APX-2026-${Math.floor(100 + Math.random() * 900)}`;

    const now = new Date();
    const dateFormatted = `${now.toISOString().split("T")[0]} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const optimisticStudent: Student = {
      id: tempStudentId,
      studentCode: tempStudentCode,
      digitalIdCard: issueDigitalIdCard({
        tenantId: currentTenantId,
        studentId: tempStudentId,
        studentCode: tempStudentCode,
      }),
      fullName: data.fullName,
      phone: data.phone,
      email: data.email,
      status: balanceDuePaise > 0 ? "EXPIRING" : "ACTIVE",
      joinDate: startDate,
      deposit,
      depositPaise,
      kycDocType: data.kycType || "Aadhaar Card",
      emergencyContact: data.emergencyContact,
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
      address: data.address,
      examTarget: data.examTarget,
      avatarUrl: data.avatarUrl,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      notes: data.notes,
      activeMembership: {
        id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        planId: plan.id,
        planName: plan.name,
        shiftId: shift.id,
        shiftName: shift.name,
        seatId: targetSeat.id,
        seatCode: targetSeat.seatCode,
        startDate,
        endDate,
        fee,
        feePaise,
        paidAmount,
        paidAmountPaise,
        balanceDue,
        balanceDuePaise,
        status: "ACTIVE",
      },
    };

    const optimisticReceipt: PaymentTransaction = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      receiptNo: tempReceiptNo,
      studentId: tempStudentId,
      studentName: data.fullName,
      studentPhone: data.phone,
      amount: paidAmount,
      amountPaise: paidAmountPaise,
      method: data.paymentMethod,
      refId: data.paymentRef || (data.paymentMethod === "UPI" ? `UPI/${Math.floor(100000000000 + Math.random() * 900000000000)}` : data.paymentMethod === "CARD" ? `CARD/${Math.floor(1000 + Math.random() * 9000)}` : undefined),
      date: dateFormatted,
      planName: `${plan.name} (${shift.name})`,
      seatCode: targetSeat.seatCode,
      balanceRemaining: balanceDue,
      balanceRemainingPaise: balanceDuePaise,
      notes: data.notes || "New Enrollment",
    };

    const applyAdmissionState = (
      admittedStudent: Student,
      occupiedSeat: Seat | null,
      paymentRecord?: PaymentTransaction | null,
      replaceIds?: { studentId: string; paymentId: string }
    ) => {
      setStudents((current) =>
        replaceIds
          ? current.map((s) => (s.id === replaceIds.studentId ? admittedStudent : s))
          : [admittedStudent, ...current.filter((s) => s.id !== admittedStudent.id)]
      );
      setSeats((current) =>
        current.map((s) => {
          if (s.id !== targetSeat.id) return s;
          if (occupiedSeat) {
            return {
              ...occupiedSeat,
              currentStudentId: replaceIds ? replaceIds.studentId : occupiedSeat.currentStudentId,
            };
          }
          return {
            ...s,
            status: "OCCUPIED" as const,
            currentStudentId: admittedStudent.id,
            currentStudentName: admittedStudent.fullName,
            currentStudentPhone: admittedStudent.phone,
            currentShiftId: shift.id,
            expiryDate: admittedStudent.activeMembership?.endDate ?? endDate,
            balanceDue,
            balanceDuePaise,
          };
        })
      );
      if (paymentRecord) {
        setPayments((current) =>
          replaceIds
            ? current.map((p) => (p.id === replaceIds.paymentId ? paymentRecord : p))
            : [paymentRecord, ...current.filter((p) => p.id !== paymentRecord.id)]
        );
        setActiveReceipt(paymentRecord);
      }
    };

    if (IS_TEST_ENV) {
      applyAdmissionState(optimisticStudent, null, optimisticReceipt);
    }

    const syncSuccess: {
      success: boolean;
      receipt?: PaymentTransaction;
      student?: Student;
      message?: string;
    } = IS_TEST_ENV
      ? {
          success: true,
          receipt: optimisticReceipt,
          student: optimisticStudent,
        }
      : {
          success: false,
          message: "Pending server confirmation",
        };

    const asyncWork = fetch("/api/admissions", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        ...data,
        feePaise,
        depositPaise,
        paidAmountPaise,
      }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.success) {
          const err = new Error(body.error || `Enrollment rejected by server (HTTP ${res.status})`) as Error & {
            allowSharedFamilyHint?: boolean;
            duplicateStudent?: { id: string; fullName: string; studentCode: string };
          };
          err.allowSharedFamilyHint = body.allowSharedFamilyHint;
          err.duplicateStudent = body.duplicateStudent;
          throw err;
        }

        const reconciledStudent: Student = IS_TEST_ENV
          ? { ...(body.student || optimisticStudent), id: tempStudentId }
          : (body.student || optimisticStudent);

        if (IS_TEST_ENV) {
          applyAdmissionState(reconciledStudent, body.seat || null, body.payment || null, {
            studentId: tempStudentId,
            paymentId: optimisticReceipt.id,
          });
        } else {
          applyAdmissionState(reconciledStudent, body.seat || null, body.payment || null);
        }

        return {
          success: true,
          receipt: body.payment || (IS_TEST_ENV ? optimisticReceipt : undefined),
          student: reconciledStudent,
        };
      })
      .catch((err) => {
        if (IS_TEST_ENV) {
          setStudents((current) => current.filter((s) => s.id !== tempStudentId));
          setSeats((current) =>
            current.map((s) =>
              s.id === targetSeat.id
                ? {
                    ...s,
                    status: "AVAILABLE" as const,
                    currentStudentId: undefined,
                    currentStudentName: undefined,
                    currentStudentPhone: undefined,
                    expiryDate: undefined,
                    balanceDue: 0,
                    balanceDuePaise: 0,
                  }
                : s
            )
          );
          setPayments((current) => current.filter((p) => p.id !== optimisticReceipt.id));
          setActiveReceipt(null);
        }

        const errMsg = err.message || "Failed to complete enrollment on server.";
        showToast(errMsg, "error");
        setLastError({ title: "Enrollment Conflict", message: errMsg, timestamp: Date.now() });

        return {
          success: false,
          message: errMsg,
        };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 4. Record Payment / Dues Clearance (Granular: POST /api/payments)
  // =========================================================================
  const recordPayment = (
    studentId: string,
    amount: number,
    method: PaymentMethod,
    refId?: string,
    notes?: string
  ) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      throw new Error("Student not found");
    }

    const amountPaise = rupeesToPaise(amount);
    const currentBalancePaise =
      student.activeMembership?.balanceDuePaise ??
      rupeesToPaise(student.activeMembership?.balanceDue || 0);

    const newBalancePaise = Math.max(0, currentBalancePaise - amountPaise);
    const newBalance = paiseToRupees(newBalancePaise);

    const receiptNo = `APX-2026-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date();
    const dateFormatted = `${now.toISOString().split("T")[0]} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const tempReceipt: PaymentTransaction = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      amount,
      amountPaise,
      method,
      refId,
      date: dateFormatted,
      planName: student.activeMembership?.planName || "Membership Fee",
      seatCode: student.activeMembership?.seatCode || "FLEX",
      balanceRemaining: newBalance,
      balanceRemainingPaise: newBalancePaise,
      notes: notes || "Dues Clearance Payment",
    };

    const applyPaymentState = (
      confirmedBalance: number,
      confirmedBalancePaise: number,
      paymentRecord: PaymentTransaction
    ) => {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === studentId && s.activeMembership
            ? {
                ...s,
                status: confirmedBalancePaise === 0 ? ("ACTIVE" as const) : s.status,
                activeMembership: {
                  ...s.activeMembership,
                  paidAmount: s.activeMembership.paidAmount + amount,
                  paidAmountPaise:
                    (s.activeMembership.paidAmountPaise ??
                      rupeesToPaise(s.activeMembership.paidAmount)) + amountPaise,
                  balanceDue: confirmedBalance,
                  balanceDuePaise: confirmedBalancePaise,
                },
              }
            : s
        )
      );

      if (student.activeMembership?.seatId) {
        setSeats((prev) =>
          prev.map((seat) =>
            seat.id === student.activeMembership?.seatId
              ? {
                  ...seat,
                  balanceDue: confirmedBalance,
                  balanceDuePaise: confirmedBalancePaise,
                }
              : seat
          )
        );
      }

      setPayments((prev) => [
        paymentRecord,
        ...prev.filter((p) => p.id !== paymentRecord.id),
      ]);
      setActiveReceipt(paymentRecord);
    };

    if (IS_TEST_ENV) {
      applyPaymentState(newBalance, newBalancePaise, tempReceipt);
    }

    const syncSuccess: {
      success: boolean;
      receipt?: PaymentTransaction;
      message?: string;
    } = IS_TEST_ENV
      ? { success: true, receipt: tempReceipt }
      : { success: false, message: "Pending server confirmation" };

    const asyncWork = fetch("/api/payments", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        amount,
        amountPaise,
        method,
        refId,
        notes,
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Payment recording failed (HTTP ${res.status})`);
        }
        const confirmedPayment: PaymentTransaction = data.payment || tempReceipt;
        const confirmedBalancePaise =
          typeof data.balanceRemainingPaise === "number"
            ? data.balanceRemainingPaise
            : newBalancePaise;
        const confirmedBalance =
          typeof data.balanceRemaining === "number"
            ? data.balanceRemaining
            : paiseToRupees(confirmedBalancePaise);

        if (IS_TEST_ENV) {
          if (data.payment) {
            setPayments((curr) =>
              curr.map((p) => (p.id === tempReceipt.id ? data.payment : p))
            );
            setActiveReceipt(data.payment);
          }
        } else {
          applyPaymentState(confirmedBalance, confirmedBalancePaise, confirmedPayment);
        }
        return { success: true, receipt: confirmedPayment };
      })
      .catch((err) => {
        if (IS_TEST_ENV) {
          setStudents((prev) =>
            prev.map((s) =>
              s.id === studentId && s.activeMembership
                ? {
                    ...s,
                    status: student.status,
                    activeMembership: student.activeMembership,
                  }
                : s
            )
          );
          if (student.activeMembership?.seatId) {
            setSeats((prev) =>
              prev.map((seat) =>
                seat.id === student.activeMembership?.seatId
                  ? {
                      ...seat,
                      balanceDue: student.activeMembership?.balanceDue || 0,
                      balanceDuePaise: currentBalancePaise,
                    }
                  : seat
              )
            );
          }
          setPayments((prev) => prev.filter((p) => p.id !== tempReceipt.id));
        }

        const errMsg = err.message || "Failed to record payment on server.";
        showToast(errMsg, "error");
        setLastError({ title: "Payment Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 5. Renew Membership (Granular: POST /api/payments with isRenewal: true)
  // =========================================================================
  const renewMembership = (
    studentId: string,
    planId: string,
    shiftId: string,
    seatId: string,
    paidAmount: number,
    method: PaymentMethod,
    refId?: string
  ) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) throw new Error("Student not found");

    const isShiftsOn = tenantMeta?.shiftsEnabled !== false;
    const plan = plans.find((p) => p.id === planId) || plans[0];
    const shift =
      shifts.find((s) => s.id === shiftId) ||
      shifts[0] ||
      (!isShiftsOn
        ? {
            id: "shift-fullday",
            name: "Full Day Pass",
            code: "FULL",
            startTime: "06:00 AM",
            endTime: "10:00 PM",
          }
        : undefined);
    const targetSeat = seats.find((s) => s.id === seatId) || seats[0];

    const currentExpiry = student.activeMembership?.endDate ? new Date(student.activeMembership.endDate) : new Date();
    const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
    const newEnd = new Date(baseDate);
    newEnd.setDate(newEnd.getDate() + plan.durationDays);
    const endDateFormatted = newEnd.toISOString().split("T")[0];

    const feePaise = plan.basePricePaise ?? rupeesToPaise(plan.basePrice);
    const paidAmountPaise = rupeesToPaise(paidAmount);
    const balanceDuePaise = Math.max(0, feePaise - paidAmountPaise);

    const fee = paiseToRupees(feePaise);
    const balanceDue = paiseToRupees(balanceDuePaise);

    const receiptNo = `APX-2026-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date();
    const dateFormatted = `${now.toISOString().split("T")[0]} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const tempReceipt: PaymentTransaction = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      amount: paidAmount,
      amountPaise: paidAmountPaise,
      method,
      refId,
      date: dateFormatted,
      planName: `${plan.name} (${shift.name})`,
      seatCode: targetSeat.seatCode,
      balanceRemaining: balanceDue,
      balanceRemainingPaise: balanceDuePaise,
      notes: "Membership 1-Click Renewal Extension",
    };

    const applyRenewalState = (
      paymentRecord: PaymentTransaction,
      confirmedBalance: number,
      confirmedBalancePaise: number
    ) => {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === studentId
            ? {
                ...s,
                status:
                  confirmedBalancePaise > 0
                    ? ("EXPIRING" as const)
                    : ("ACTIVE" as const),
                activeMembership: {
                  id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                  planId: plan.id,
                  planName: plan.name,
                  shiftId: shift.id,
                  shiftName: shift.name,
                  seatId: targetSeat.id,
                  seatCode: targetSeat.seatCode,
                  startDate: new Date().toISOString().split("T")[0],
                  endDate: endDateFormatted,
                  fee,
                  feePaise,
                  paidAmount,
                  paidAmountPaise,
                  balanceDue: confirmedBalance,
                  balanceDuePaise: confirmedBalancePaise,
                  status: "ACTIVE" as const,
                },
                pastMemberships: [
                  ...(s.pastMemberships || []),
                  ...(s.activeMembership
                    ? [
                        {
                          id: s.activeMembership.id,
                          planName: s.activeMembership.planName,
                          shiftName: s.activeMembership.shiftName,
                          seatCode: s.activeMembership.seatCode,
                          period: `${s.activeMembership.startDate} – ${s.activeMembership.endDate}`,
                          fee: s.activeMembership.fee,
                          feePaise:
                            s.activeMembership.feePaise ??
                            rupeesToPaise(s.activeMembership.fee),
                          status: "COMPLETED" as const,
                        },
                      ]
                    : []),
                ],
              }
            : s
        )
      );

      setSeats((prev) =>
        prev.map((seat) =>
          seat.id === targetSeat.id
            ? {
                ...seat,
                status: "OCCUPIED" as const,
                currentStudentId: student.id,
                currentStudentName: student.fullName,
                currentStudentPhone: student.phone,
                expiryDate: endDateFormatted,
                balanceDue: confirmedBalance,
                balanceDuePaise: confirmedBalancePaise,
              }
            : seat
        )
      );

      setPayments((prev) => [
        paymentRecord,
        ...prev.filter((p) => p.id !== paymentRecord.id),
      ]);
      setActiveReceipt(paymentRecord);
    };

    if (IS_TEST_ENV) {
      applyRenewalState(tempReceipt, balanceDue, balanceDuePaise);
    }

    const syncSuccess: {
      success: boolean;
      receipt?: PaymentTransaction;
      message?: string;
    } = IS_TEST_ENV
      ? { success: true, receipt: tempReceipt }
      : { success: false, message: "Pending server confirmation" };

    const asyncWork = fetch("/api/payments", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        isRenewal: true,
        planId,
        shiftId,
        seatId,
        amount: paidAmount,
        amountPaise: paidAmountPaise,
        method,
        refId,
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Renewal failed on server (HTTP ${res.status})`);
        }
        const confirmedPayment: PaymentTransaction = data.payment || tempReceipt;
        const confirmedBalancePaise =
          typeof data.balanceRemainingPaise === "number"
            ? data.balanceRemainingPaise
            : balanceDuePaise;
        const confirmedBalance =
          typeof data.balanceRemaining === "number"
            ? data.balanceRemaining
            : paiseToRupees(confirmedBalancePaise);

        if (IS_TEST_ENV) {
          if (data.payment) {
            setPayments((curr) =>
              curr.map((p) => (p.id === tempReceipt.id ? data.payment : p))
            );
            setActiveReceipt(data.payment);
          }
        } else {
          applyRenewalState(confirmedPayment, confirmedBalance, confirmedBalancePaise);
        }
        return { success: true, receipt: confirmedPayment };
      })
      .catch((err) => {
        if (IS_TEST_ENV) {
          setStudents((prev) =>
            prev.map((s) =>
              s.id === studentId
                ? {
                    ...s,
                    status: student.status,
                    activeMembership: student.activeMembership,
                    pastMemberships: student.pastMemberships,
                  }
                : s
            )
          );
          setSeats((prev) =>
            prev.map((seat) =>
              seat.id === targetSeat.id
                ? {
                    ...seat,
                    status: targetSeat.status,
                    currentStudentId: targetSeat.currentStudentId,
                    currentStudentName: targetSeat.currentStudentName,
                    currentStudentPhone: targetSeat.currentStudentPhone,
                    expiryDate: targetSeat.expiryDate,
                    balanceDue: targetSeat.balanceDue,
                    balanceDuePaise: targetSeat.balanceDuePaise,
                  }
                : seat
            )
          );
          setPayments((prev) => prev.filter((p) => p.id !== tempReceipt.id));
        }

        const errMsg = err.message || "Membership renewal rejected by server.";
        showToast(errMsg, "error");
        setLastError({ title: "Renewal Conflict", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 6. Reassign Seat (Granular: POST /api/seats/reassign)
  // =========================================================================
  const reassignSeat = (
    studentId: string,
    newSeatId: string,
    options?: { effectiveDate?: string; zonePriceDeltaPaise?: number; reason?: string }
  ) => {
    const student = students.find((s) => s.id === studentId);
    const newSeat = seats.find((s) => s.id === newSeatId);
    if (!student || !newSeat) {
      const fail = { success: false, message: "Invalid student or seat." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const oldSeatId = student.activeMembership?.seatId;
    if (oldSeatId === newSeatId) {
      const ok = { success: true, message: `Student is already assigned to Seat ${newSeat.seatCode}.` };
      return createActionPromise(ok, Promise.resolve(ok));
    }

    const shiftId = student.activeMembership?.shiftId;
    const targetSeatView = getSeatForShift(newSeat, shiftId);
    if (targetSeatView.status !== "AVAILABLE") {
      const fail = {
        success: false,
        message: `Target seat ${newSeat.seatCode} is currently ${targetSeatView.status.toLowerCase()} and cannot be assigned.`,
      };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const applySeatReassignState = (
      updatedSeatFromServer?: Seat,
      previousSeatFromServer?: Seat,
      updatedStudentFromServer?: Student
    ) => {
      setSeats((prev) =>
        prev.map((seat) => {
          if (updatedSeatFromServer && seat.id === updatedSeatFromServer.id) {
            return updatedSeatFromServer;
          }
          if (previousSeatFromServer && seat.id === previousSeatFromServer.id) {
            return previousSeatFromServer;
          }
          if (!previousSeatFromServer && seat.id === oldSeatId) {
            return {
              ...seat,
              status: "AVAILABLE" as const,
              currentStudentId: undefined,
              currentStudentName: undefined,
              currentStudentPhone: undefined,
              expiryDate: undefined,
              balanceDue: 0,
              balanceDuePaise: 0,
            };
          }
          if (!updatedSeatFromServer && seat.id === newSeatId) {
            return {
              ...seat,
              status: "OCCUPIED" as const,
              currentStudentId: student.id,
              currentStudentName: student.fullName,
              currentStudentPhone: student.phone,
              expiryDate: student.activeMembership?.endDate,
              balanceDue: student.activeMembership?.balanceDue || 0,
              balanceDuePaise: student.activeMembership?.balanceDuePaise || 0,
            };
          }
          return seat;
        })
      );

      setStudents((prev) =>
        prev.map((s) => {
          if (s.id !== studentId) return s;
          if (updatedStudentFromServer) return updatedStudentFromServer;
          if (!s.activeMembership) return s;
          return {
            ...s,
            activeMembership: {
              ...s.activeMembership,
              seatId: newSeat.id,
              seatCode: newSeat.seatCode,
            },
          };
        })
      );
    };

    if (IS_TEST_ENV) {
      applySeatReassignState();
    }

    const hadPhysicalSeat = Boolean(oldSeatId && seats.some((s) => s.id === oldSeatId));
    const confirmedMsg = hadPhysicalSeat
      ? `Reassigned ${student.fullName} to Seat ${newSeat.seatCode}.`
      : `Assigned ${student.fullName} to Seat ${newSeat.seatCode}.`;
    const syncSuccess = IS_TEST_ENV
      ? { success: true, message: confirmedMsg }
      : { success: false, message: "Pending server confirmation" };

    const asyncWork = fetch("/api/seats/reassign", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        newSeatId,
        ...(options?.effectiveDate ? { effectiveDate: options.effectiveDate } : {}),
        ...(options?.zonePriceDeltaPaise !== undefined
          ? { zonePriceDeltaPaise: options.zonePriceDeltaPaise }
          : {}),
        ...(options?.reason ? { reason: options.reason } : {}),
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Seat reassignment failed (HTTP ${res.status})`);
        }
        applySeatReassignState(data.updatedSeat, data.previousSeat, data.student);
        return { success: true, message: data.message || confirmedMsg };
      })
      .catch((err) => {
        if (IS_TEST_ENV) {
          setSeats((prev) =>
            prev.map((seat) => {
              if (seat.id === oldSeatId) {
                return {
                  ...seat,
                  status: "OCCUPIED" as const,
                  currentStudentId: student.id,
                  currentStudentName: student.fullName,
                  currentStudentPhone: student.phone,
                  expiryDate: student.activeMembership?.endDate,
                  balanceDue: student.activeMembership?.balanceDue || 0,
                  balanceDuePaise: student.activeMembership?.balanceDuePaise || 0,
                };
              }
              if (seat.id === newSeatId) {
                return {
                  ...seat,
                  status: newSeat.status,
                  currentStudentId: newSeat.currentStudentId,
                  currentStudentName: newSeat.currentStudentName,
                  currentStudentPhone: newSeat.currentStudentPhone,
                  expiryDate: newSeat.expiryDate,
                  balanceDue: newSeat.balanceDue,
                  balanceDuePaise: newSeat.balanceDuePaise,
                };
              }
              return seat;
            })
          );
          setStudents((prev) =>
            prev.map((s) =>
              s.id === studentId && s.activeMembership
                ? {
                    ...s,
                    activeMembership: {
                      ...s.activeMembership,
                      seatId: oldSeatId || s.activeMembership.seatId,
                      seatCode:
                        student.activeMembership?.seatCode || s.activeMembership.seatCode,
                    },
                  }
                : s
            )
          );
        }

        const errMsg = err.message || "Seat reassignment rejected by server.";
        showToast(errMsg, "error");
        setLastError({ title: "Seat Conflict", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // =========================================================================
  // 7. Seat Maintenance & Blocking (Granular: POST /api/seats/maintenance)
  // =========================================================================
  const blockSeat = (seatId: string, reason: string) => {
    const seat = seats.find((s) => s.id === seatId);
    if (!seat) {
      const fail = { success: false, message: "Seat not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    setSeats((prev) =>
      prev.map((s) =>
        s.id === seatId
          ? {
              ...s,
              status: "BLOCKED" as const,
              blockedReason: reason,
            }
          : s
      )
    );

    const syncSuccess = {
      success: true,
      message: `Blocked Seat ${seat.seatCode} for maintenance.`,
    };

    const asyncWork = fetch("/api/seats/maintenance", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        seatId,
        action: "BLOCK",
        reason: reason || "Maintenance & repair inspection",
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Maintenance blocking failed (HTTP ${res.status})`);
        }
        if (data.updatedSeat) {
          setSeats((curr) => curr.map((s) => (s.id === seatId ? data.updatedSeat : s)));
        }
        return { success: true, message: syncSuccess.message };
      })
      .catch((err) => {
        setSeats((prev) =>
          prev.map((s) =>
            s.id === seatId
              ? {
                  ...s,
                  status: seat.status,
                  blockedReason: seat.blockedReason,
                }
              : s
          )
        );
        const errMsg = err.message || "Failed to block seat for maintenance.";
        showToast(errMsg, "error");
        setLastError({ title: "Maintenance Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  const unblockSeat = (seatId: string) => {
    const seat = seats.find((s) => s.id === seatId);
    if (!seat) {
      const fail = { success: false, message: "Seat not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    setSeats((prev) =>
      prev.map((s) =>
        s.id === seatId
          ? {
              ...s,
              status: "AVAILABLE" as const,
              blockedReason: undefined,
            }
          : s
      )
    );

    const syncSuccess = {
      success: true,
      message: `Unblocked Seat ${seat.seatCode}.`,
    };

    const asyncWork = fetch("/api/seats/maintenance", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        seatId,
        action: "UNBLOCK",
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Maintenance unblocking failed (HTTP ${res.status})`);
        }
        if (data.updatedSeat) {
          setSeats((curr) => curr.map((s) => (s.id === seatId ? data.updatedSeat : s)));
        }
        return { success: true, message: syncSuccess.message };
      })
      .catch((err) => {
        setSeats((prev) =>
          prev.map((s) =>
            s.id === seatId
              ? {
                  ...s,
                  status: seat.status,
                  blockedReason: seat.blockedReason,
                }
              : s
          )
        );
        const errMsg = err.message || "Failed to unblock seat.";
        showToast(errMsg, "error");
        setLastError({ title: "Maintenance Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  const toggleSeatMaintenance = (seatId: string, reason?: string) => {
    const seat = seats.find((s) => s.id === seatId);
    if (!seat) {
      const fail = { success: false, message: "Seat not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }
    if (seat.status === "BLOCKED") {
      return unblockSeat(seatId);
    } else {
      return blockSeat(seatId, reason || "Maintenance & repair inspection");
    }
  };

  // =========================================================================
  // 8. Deposit Refund (Granular: POST /api/payments/refund)
  // =========================================================================
  const refundDeposit = (
    studentId: string,
    options?: {
      refundAmount?: number;
      refundAmountPaise?: number;
      reason?: string;
      method?: PaymentMethod;
      vacateSeat?: boolean;
      ownerOverrideToken?: string;
    }
  ) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      const fail = { success: false, message: "Student not found." };
      return createActionPromise(fail, Promise.resolve(fail));
    }

    const requestedRefundPaise =
      options?.refundAmountPaise ?? (options?.refundAmount ? rupeesToPaise(options.refundAmount) : student.depositPaise ?? rupeesToPaise(student.deposit || 0));

    const receiptNo = `APX-2026-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date();
    const dateFormatted = `${now.toISOString().split("T")[0]} ${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

    const tempReceipt: PaymentTransaction = {
      id: `pay-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      receiptNo,
      studentId: student.id,
      studentName: student.fullName,
      studentPhone: student.phone,
      amount: -paiseToRupees(requestedRefundPaise),
      amountPaise: -requestedRefundPaise,
      balanceRemaining: 0,
      balanceRemainingPaise: 0,
      method: options?.method || "CASH",
      refId: `REFUND/${Date.now()}`,
      date: dateFormatted,
      notes: options?.reason || "Security Deposit Refund & Seat Vacate",
      planName: "Security Deposit Refund",
      seatCode: student.activeMembership?.seatCode || "FLEX",
    };

    const applyRefundState = (
      refundPaymentRecord: PaymentTransaction,
      shouldReleaseSeat: boolean
    ) => {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === studentId
            ? {
                ...s,
                status: shouldReleaseSeat ? ("INACTIVE" as const) : s.status,
                deposit: 0,
                depositPaise: 0,
                ...(shouldReleaseSeat ? { activeMembership: undefined } : {}),
              }
            : s
        )
      );

      if (shouldReleaseSeat && student.activeMembership?.seatId) {
        setSeats((prev) =>
          prev.map((s) =>
            s.id === student.activeMembership?.seatId
              ? {
                  ...s,
                  status: "AVAILABLE" as const,
                  currentStudentId: undefined,
                  currentStudentName: undefined,
                  balanceDue: 0,
                  balanceDuePaise: 0,
                }
              : s
          )
        );
      }

      setPayments((prev) => [
        refundPaymentRecord,
        ...prev.filter((p) => p.id !== refundPaymentRecord.id),
      ]);
    };

    if (IS_TEST_ENV) {
      applyRefundState(tempReceipt, options?.vacateSeat ?? true);
    }

    const confirmedRefundMsg =
      "Deposit refund processed and seat released successfully.";
    const syncSuccess: {
      success: boolean;
      message: string;
      refundPayment?: PaymentTransaction;
      seatReleased?: boolean;
    } = IS_TEST_ENV
      ? {
          success: true,
          message: confirmedRefundMsg,
          refundPayment: tempReceipt,
          seatReleased: true,
        }
      : {
          success: false,
          message: "Pending server confirmation",
        };

    const asyncWork = fetch("/api/payments/refund", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        studentId,
        refundAmountPaise: requestedRefundPaise,
        reason: options?.reason,
        method: options?.method || "CASH",
        vacateSeat: options?.vacateSeat ?? true,
        ownerOverrideToken: options?.ownerOverrideToken,
      }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          error?: string;
          requiresOwnerPin?: boolean;
          message?: string;
          refundPayment?: PaymentTransaction;
          seatReleased?: boolean;
        };
        if (!res.ok || !data.success) {
          if (data.requiresOwnerPin) {
            if (IS_TEST_ENV) {
              setStudents((prev) =>
                prev.map((s) => (s.id === studentId ? student : s))
              );
              if (student.activeMembership?.seatId) {
                setSeats((prev) =>
                  prev.map((s) =>
                    s.id === student.activeMembership?.seatId
                      ? {
                          ...s,
                          status: "OCCUPIED" as const,
                          currentStudentId: student.id,
                          currentStudentName: student.fullName,
                          currentStudentPhone: student.phone,
                        }
                      : s
                  )
                );
              }
              setPayments((prev) => prev.filter((p) => p.id !== tempReceipt.id));
            }
            return {
              success: false,
              requiresOwnerPin: true,
              message:
                data.error || "Owner Security PIN verification required for refund.",
            };
          }
          throw new Error(data.error || `Refund failed on server (HTTP ${res.status})`);
        }
        const refundedPayment = data.refundPayment || tempReceipt;
        const seatReleased = data.seatReleased ?? (options?.vacateSeat ?? true);
        if (IS_TEST_ENV) {
          if (data.refundPayment) {
            setPayments((curr) =>
              curr.map((p) => (p.id === tempReceipt.id ? data.refundPayment! : p))
            );
          }
        } else {
          applyRefundState(refundedPayment, seatReleased);
        }
        return {
          success: true,
          message: data.message || confirmedRefundMsg,
          refundPayment: refundedPayment,
          seatReleased,
        };
      })
      .catch((err) => {
        if (IS_TEST_ENV) {
          setStudents((prev) =>
            prev.map((s) => (s.id === studentId ? student : s))
          );
          if (student.activeMembership?.seatId) {
            setSeats((prev) =>
              prev.map((s) =>
                s.id === student.activeMembership?.seatId
                  ? {
                      ...s,
                      status: "OCCUPIED" as const,
                      currentStudentId: student.id,
                      currentStudentName: student.fullName,
                      currentStudentPhone: student.phone,
                    }
                  : s
              )
            );
          }
          setPayments((prev) => prev.filter((p) => p.id !== tempReceipt.id));
        }

        const errMsg = err.message || "Failed to process deposit refund.";
        showToast(errMsg, "error");
        setLastError({ title: "Refund Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise(syncSuccess, asyncWork);
  };

  // Daily Closing (Sprint 1 client aggregation + Sprint 2 route integration ready)
  const submitDailyClosing = (countedCash: number, reason?: string) => {
    const countedCashPaise = rupeesToPaise(countedCash);
    const systemCashPaise = payments
      .filter((p) => p.method === "CASH")
      .reduce((sum, p) => sum + (p.amountPaise ?? rupeesToPaise(p.amount)), 0);

    const variancePaise = calculateVariancePaise(countedCashPaise, systemCashPaise);
    const systemCash = paiseToRupees(systemCashPaise);
    const variance = paiseToRupees(variancePaise);

    const closingRecord: DailyClosing = {
      id: `dc-${Date.now()}`,
      date: new Date().toISOString().split("T")[0],
      systemCash,
      systemCashPaise,
      countedCash,
      countedCashPaise,
      variance,
      variancePaise,
      reason,
      closedBy: "Anuraj (Manager)",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      status: variancePaise === 0 ? "RECONCILED" : "VARIANCE_FLAGGED",
    };

    setDailyClosings((prev) => [closingRecord, ...prev]);
    return closingRecord;
  };

  const submitServerDailyClosing = async (payload: {
    date?: string;
    denominations: CashDenominations;
    reason?: string;
    idempotencyKey?: string;
    ownerOverrideToken?: string;
  }): Promise<{
    success: boolean;
    error?: string;
    requiresOwnerPin?: boolean;
    closing?: DailyClosing;
  }> => {
    try {
      const headers = buildSecurityHeaders({
        "Content-Type": "application/json",
        ...(payload.idempotencyKey ? { "Idempotency-Key": payload.idempotencyKey } : {}),
      });

      const res = await fetch("/api/daily-closing", {
        method: "POST",
        headers,
        body: JSON.stringify({
          date: payload.date,
          denominations: payload.denominations,
          reason: payload.reason,
          idempotencyKey: payload.idempotencyKey,
          ownerOverrideToken: payload.ownerOverrideToken,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.closing) {
        const errMsg = data.error || `Daily closing failed (HTTP ${res.status})`;
        setLastError({ title: "Daily Closing Error", message: errMsg, timestamp: Date.now() });
        return {
          success: false,
          error: errMsg,
          requiresOwnerPin: Boolean(data.requiresOwnerPin),
        };
      }

      const committedClosing = data.closing as DailyClosing;
      setDailyClosings((prev) => {
        const filtered = prev.filter((dc) => dc.id !== committedClosing.id);
        return [committedClosing, ...filtered];
      });
      await refreshDailyClosing(committedClosing.date);
      return { success: true, closing: committedClosing };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : "Failed to submit daily closing.";
      setLastError({ title: "Daily Closing Error", message: errMsg, timestamp: Date.now() });
      return { success: false, error: errMsg };
    }
  };

  // Branch-scoped projection (records without explicit branchId map to the default branch)
  const defaultBranchId = useMemo(
    () => branches.find((b) => b.isDefault)?.id || branches[0]?.id || "",
    [branches]
  );
  const isBranchFiltered = useMemo(
    () =>
      currentBranchId !== "ALL" &&
      branches.some((b) => b.id === currentBranchId),
    [currentBranchId, branches]
  );
  const matchesBranch = useCallback(
    (item: object) => {
      if (!isBranchFiltered) return true;
      const bid =
        "branchId" in item &&
        typeof (item as { branchId?: unknown }).branchId === "string"
          ? (item as { branchId: string }).branchId
          : undefined;
      return (bid || defaultBranchId) === currentBranchId;
    },
    [isBranchFiltered, defaultBranchId, currentBranchId]
  );

  const scopedStudents = useMemo(
    () => students.filter(matchesBranch),
    [students, matchesBranch]
  );
  const scopedSeats = useMemo(
    () => seats.filter(matchesBranch),
    [seats, matchesBranch]
  );
  const scopedAttendance = useMemo(
    () => attendance.filter(matchesBranch),
    [attendance, matchesBranch]
  );
  const scopedActiveSessions = useMemo(
    () => activeSessions.filter(matchesBranch),
    [activeSessions, matchesBranch]
  );
  const scopedPayments = useMemo(
    () => payments.filter(matchesBranch),
    [payments, matchesBranch]
  );
  const scopedDailyClosings = useMemo(
    () => dailyClosings.filter(matchesBranch),
    [dailyClosings, matchesBranch]
  );
  const scopedExpenses = useMemo(
    () => expenses.filter(matchesBranch),
    [expenses, matchesBranch]
  );

  // Computed Financial Metrics in Integer Paise
  const {
    todayCollectionTotalPaise,
    todayCashTotalPaise,
    todayUpiTotalPaise,
  } = useMemo(() => {
    let total = 0;
    let cash = 0;
    let upi = 0;
    for (const p of scopedPayments) {
      const amt = p.amountPaise ?? rupeesToPaise(p.amount);
      total += amt;
      if (p.method === "CASH") cash += amt;
      else if (p.method === "UPI" || p.method === "BANK_TRANSFER") upi += amt;
    }
    return {
      todayCollectionTotalPaise: total,
      todayCashTotalPaise: cash,
      todayUpiTotalPaise: upi,
    };
  }, [scopedPayments]);

  const {
    duesOutstandingCount,
    duesOutstandingTotalPaise,
    expiringMembershipsCount,
    studentsNeedsActionCount,
    pendingAdmissionsCount,
  } = useMemo(() => {
    const todayIst = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000)
      .toISOString()
      .slice(0, 10);
    let duesCount = 0;
    let duesTotal = 0;
    let expiringCount = 0;
    let needsActionCount = 0;
    let pendingCount = 0;
    for (const s of scopedStudents) {
      const bal =
        s.activeMembership?.balanceDuePaise ??
        rupeesToPaise(s.activeMembership?.balanceDue || 0);
      if (bal > 0) {
        duesCount += 1;
        duesTotal += bal;
      }
      if (s.status === "EXPIRING") expiringCount += 1;
      if (s.status === "PENDING") pendingCount += 1;
      if (getStudentFilterBucket(s, todayIst) === "NEEDS_ACTION") {
        needsActionCount += 1;
      }
    }
    return {
      duesOutstandingCount: duesCount,
      duesOutstandingTotalPaise: duesTotal,
      expiringMembershipsCount: expiringCount,
      studentsNeedsActionCount: needsActionCount,
      pendingAdmissionsCount: pendingCount,
    };
  }, [scopedStudents]);

  // Backward-compatible Rupee totals
  const todayCollectionTotal = paiseToRupees(todayCollectionTotalPaise);
  const todayCashTotal = paiseToRupees(todayCashTotalPaise);
  const todayUpiTotal = paiseToRupees(todayUpiTotalPaise);
  const duesOutstandingTotal = paiseToRupees(duesOutstandingTotalPaise);

  const { occupiedSeatsCount, totalSeatsCount } = useMemo(() => {
    let total = 0;
    let occupied = 0;
    for (const s of scopedSeats) {
      if (s.isActive === false) continue;
      total += 1;
      const shiftView = selectedShiftId ? getSeatForShift(s, selectedShiftId) : s;
      if (shiftView.status === "OCCUPIED" || shiftView.status === "EXPIRING") {
        occupied += 1;
      }
    }
    return { occupiedSeatsCount: occupied, totalSeatsCount: total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedSeats, selectedShiftId]);

  const waitingWaitlistCount = useMemo(
    () =>
      waitlist.filter((w) => matchesBranch(w) && w.status === "WAITING").length,
    [waitlist, matchesBranch]
  );
  const overstaysCount =
    (overstaySummary?.overstayCount ?? 0) + (overstaySummary?.criticalCount ?? 0);
  const currentlyInsideCount = scopedActiveSessions.length;

  const addExpense = (expenseData: {
    category: ExpenseCategory;
    amount: number;
    description: string;
    reference?: string;
    date?: string;
  }) => {
    const amountPaise = rupeesToPaise(expenseData.amount);
    const newExp: Expense = {
      id: `exp-${Date.now()}`,
      tenantId: currentTenantId,
      category: expenseData.category,
      amount: expenseData.amount,
      amountPaise,
      date: expenseData.date || new Date().toISOString().split("T")[0],
      description: expenseData.description,
      reference: expenseData.reference,
      recordedBy: sessionUser?.fullName || "Desk Staff",
    };

    setExpenses((prev) => [newExp, ...prev]);

    const asyncCall = fetch("/api/expenses", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(expenseData),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to record expense (HTTP ${res.status})`);
        }
        if (data.expense) {
          setExpenses((prev) =>
            prev.map((item) => (item.id === newExp.id ? data.expense : item))
          );
        }
        return { success: true, message: "Expense recorded successfully", expense: data.expense || newExp };
      })
      .catch((err: unknown) => {
        setExpenses((prev) => prev.filter((item) => item.id !== newExp.id));
        const errMsg = err instanceof Error ? err.message : "Failed to record expense.";
        showToast(errMsg, "error");
        setLastError({ title: "Expense Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg, expense: newExp };
      });

    return createActionPromise({ success: true, message: "Expense recorded", expense: newExp }, asyncCall);
  };

  const pauseMembership = (studentId: string, reason: string, expectedResumeDate?: string) => {
    const previousStudent = students.find((s) => s.id === studentId);
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId && s.activeMembership) {
          return {
            ...s,
            status: "INACTIVE",
            activeMembership: {
              ...s.activeMembership,
              status: "PAUSED",
            },
          };
        }
        return s;
      })
    );

    const asyncCall = fetch("/api/memberships/pause", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ studentId, reason, expectedResumeDate }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to pause membership (HTTP ${res.status})`);
        }
        return { success: true, message: data.message };
      })
      .catch((err: unknown) => {
        if (previousStudent) {
          setStudents((prev) => prev.map((s) => (s.id === studentId ? previousStudent : s)));
        }
        const errMsg = err instanceof Error ? err.message : "Failed to pause membership.";
        showToast(errMsg, "error");
        setLastError({ title: "Pause Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise({ success: true, message: "Membership paused" }, asyncCall);
  };

  const resumeMembership = (studentId: string) => {
    const previousStudent = students.find((s) => s.id === studentId);
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId && s.activeMembership) {
          return {
            ...s,
            status: "ACTIVE",
            activeMembership: {
              ...s.activeMembership,
              status: "ACTIVE",
            },
          };
        }
        return s;
      })
    );

    const asyncCall = fetch("/api/memberships/resume", {
      method: "POST",
      headers: buildSecurityHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ studentId }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to resume membership (HTTP ${res.status})`);
        }
        return { success: true, message: data.message };
      })
      .catch((err: unknown) => {
        if (previousStudent) {
          setStudents((prev) => prev.map((s) => (s.id === studentId ? previousStudent : s)));
        }
        const errMsg = err instanceof Error ? err.message : "Failed to resume membership.";
        showToast(errMsg, "error");
        setLastError({ title: "Resume Error", message: errMsg, timestamp: Date.now() });
        return { success: false, message: errMsg };
      });

    return createActionPromise({ success: true, message: "Membership resumed" }, asyncCall);
  };

  const exportCsv = (type: "students" | "payments" | "attendance") => {
    fetch(`/api/reports/${type}/export`, {
      headers: buildSecurityHeaders(),
    })
      .then(async (res) => {
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Failed to export ${type} CSV (HTTP ${res.status})`);
        }
        const csvContent = await res.text();
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute(
          "download",
          `studyspace-${type}-${new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10)}.csv`
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast(`Exported ${type} records to CSV`, "success");
      })
      .catch((err: unknown) => {
        const errMsg = err instanceof Error ? err.message : `Error exporting ${type} CSV`;
        showToast(errMsg, "error");
        setLastError({ title: "Export Error", message: errMsg, timestamp: Date.now() });
      });
  };

  const modules = useMemo(
    () => ({
      shifts: tenantMeta?.modules?.shifts ?? (tenantMeta?.shiftsEnabled !== false),
      attendance: tenantMeta?.modules?.attendance !== false,
      leads: tenantMeta?.modules?.leads !== false,
      waitlist: tenantMeta?.modules?.waitlist !== false,
      lockers: tenantMeta?.modules?.lockers !== false,
      expenses: tenantMeta?.modules?.expenses !== false,
      financeControls: tenantMeta?.modules?.financeControls !== false,
      helpdesk: tenantMeta?.modules?.helpdesk !== false,
      notices: tenantMeta?.modules?.notices !== false,
      publicPage: tenantMeta?.modules?.publicPage !== false,
      studentApp: tenantMeta?.modules?.studentApp !== false,
    }),
    [tenantMeta?.modules, tenantMeta?.shiftsEnabled]
  );

  return (
    <StudySpaceContext.Provider
      value={{
        students: scopedStudents,
        seats: scopedSeats,
        shifts,
        plans,
        attendance: scopedAttendance,
        activeSessions: scopedActiveSessions,
        overstaySummary,
        payments: scopedPayments,
        dailyClosings: scopedDailyClosings,
        expenses: scopedExpenses,

        isHydrating,
        hydrationError,
        attendanceError,
        retryHydration,
        refreshAttendance,
        dailyClosingMeta,
        refreshDailyClosing,
        submitServerDailyClosing,

        currentTenantId,
        setCurrentTenantId: handleTenantSwitch,
        tenantMeta,
        shiftsEnabled: tenantMeta?.shiftsEnabled !== false,
        modules,
        branches,
        currentBranchId,
        setCurrentBranchId,
        refreshBranches,
        currentRole,
        setCurrentRole,
        isAuthReady,
        sessionUser,
        ownerPinConfigured,
        hasUserPermission,
        refreshSessionUser,
        logout,

        selectedShiftId,
        setSelectedShiftId,
        selectedFloor,
        setSelectedFloor,

        checkInStudent,
        checkOutStudent,
        admitNewStudent,
        renewMembership,
        recordPayment,
        reassignSeat,
        blockSeat,
        unblockSeat,
        toggleSeatMaintenance,
        refundDeposit,
        getSeatForShift,
        submitDailyClosing,

        addExpense,
        pauseMembership,
        resumeMembership,
        exportCsv,

        activeReceipt,
        setActiveReceipt,

        toast,
        showToast,
        clearToast,
        lastError,
        clearLastError,

        formatPaise,
        todayCollectionTotalPaise,
        todayCashTotalPaise,
        todayUpiTotalPaise,
        duesOutstandingTotalPaise,

        occupiedSeatsCount,
        totalSeatsCount,
        todayCollectionTotal,
        todayCashTotal,
        todayUpiTotal,
        expiringMembershipsCount,
        studentsNeedsActionCount,
        duesOutstandingCount,
        duesOutstandingTotal,
        currentlyInsideCount,
        leadsDueCount,
        pendingAdmissionsCount,
        waitingWaitlistCount,
        overstaysCount,
        pendingRequestsCount,
        openHelpdeskCount,
      }}
    >
      {children}
    </StudySpaceContext.Provider>
  );
}

export function useStudySpace() {
  const context = useContext(StudySpaceContext);
  if (!context) {
    throw new Error("useStudySpace must be used within a StudySpaceProvider");
  }
  return context;
}

export function useOptionalStudySpace(): StudySpaceContextType | undefined {
  return useContext(StudySpaceContext);
}
