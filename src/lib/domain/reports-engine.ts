import type {
  AttendanceRecord,
  Branch,
  Expense,
  MembershipPlan,
  PaymentTransaction,
  Seat,
  Shift,
  Student,
  StudySpaceDatabase,
} from "@/types";
import { rupeesToPaise } from "@/lib/money";
import { diffCalendarDays, extractIsoDatePart } from "@/lib/domain/formatters";
import { computeMembershipMetrics } from "@/lib/domain/membership-metrics";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import {
  computeDuesAgeing,
  type StandardAgeingBucket,
} from "@/lib/domain/dues-ageing";
import { computeSignedTaxRegisterRow } from "@/lib/domain/gst-invoice";
import { isSampleRecord } from "@/lib/domain/sample-data";

export type ReportId =
  | "summary"
  | "occupancy"
  | "attendance"
  | "collections"
  | "dues"
  | "renewals"
  | "expenses"
  | "student"
  | "tax";

export type ReportCategory =
  | "summary"
  | "seats"
  | "money"
  | "members"
  | "accountant";

export type ReportPeriodPreset =
  | "today"
  | "7d"
  | "month"
  | "last_month"
  | "30d"
  | "fy"
  | "custom";

export interface ReportCatalogMeta {
  id: ReportId;
  category: ReportCategory;
  title: string;
  question: string;
  requiresFinancials: boolean;
  requiresGst?: boolean;
  definitionNote: string;
}

export const REPORT_CATALOG: readonly ReportCatalogMeta[] = [
  {
    id: "summary",
    category: "summary",
    title: "Business Summary",
    question: "How is my library doing overall compared to last period?",
    requiresFinancials: true,
    definitionNote:
      "Collections count paid receipts by payment date; Profit = Collections minus Expenses; Occupancy = active passes / active seats.",
  },
  {
    id: "occupancy",
    category: "seats",
    title: "Occupancy & Shifts",
    question: "How full are shifts and rooms, and where are seats free?",
    requiresFinancials: false,
    definitionNote:
      "Shift occupancy counts active member passes assigned to each shift divided by active physical seats.",
  },
  {
    id: "attendance",
    category: "seats",
    title: "Attendance & Inactive",
    question: "Who checks in regularly and who has stopped coming?",
    requiresFinancials: false,
    definitionNote:
      "Inactive members have an active pass today with zero gate check-ins during the last 7 days.",
  },
  {
    id: "collections",
    category: "money",
    title: "Collections",
    question: "How much did we collect by payment mode, plan, and receipt?",
    requiresFinancials: true,
    definitionNote:
      "Sum of receipts recorded within the selected dates in IST. Refunds appear with negative amounts.",
  },
  {
    id: "dues",
    category: "money",
    title: "Pending Dues",
    question: "Who owes fees, how much, and for how long?",
    requiresFinancials: true,
    definitionNote:
      "Unpaid membership balances grouped by days overdue (0–30, 31–60, 61–90, and over 90 days).",
  },
  {
    id: "expenses",
    category: "money",
    title: "Expenses & Profit",
    question: "What did we spend and what remains as cash profit?",
    requiresFinancials: true,
    definitionNote:
      "Cash Profit = Period Collections minus recorded Operating Expenses (cash-date view).",
  },
  {
    id: "renewals",
    category: "members",
    title: "Renewals & Expiries",
    question: "Whose passes are ending soon or recently expired?",
    requiresFinancials: false,
    definitionNote:
      "Lists active passes ending within 15 days and expired passes awaiting renewal.",
  },
  {
    id: "student",
    category: "members",
    title: "Member Statement",
    question: "What did one member pay, attend, and hold on pass?",
    requiresFinancials: false,
    definitionNote:
      "Combined statement of the selected member's current pass, attendance count, and payment receipts.",
  },
  {
    id: "tax",
    category: "accountant",
    title: "GST Register",
    question: "Taxable values and CGST / SGST totals ready for filing.",
    requiresFinancials: true,
    requiresGst: true,
    definitionNote:
      "Computed per receipt using each branch's configured GSTIN status and HSN/SAC classification.",
  },
];

export interface DeltaValue {
  current: number;
  previous: number;
  deltaPercent: number | null;
  direction: "up" | "down" | "flat";
}

export interface ReportsWorkspacePayload {
  asOf: string;
  libraryName: string;
  branchLabel: string;
  filters: {
    from: string;
    to: string;
    compareFrom: string;
    compareTo: string;
    branchId: string | null;
    shiftId: string | null;
    paymentMethod: string | null;
    studentId: string | null;
  };
  capabilities: {
    canViewFinancials: boolean;
    gstEnabled: boolean;
    attendanceEnabled: boolean;
  };
  branches: Array<{ id: string; name: string; code: string }>;
  shifts: Array<{ id: string; name: string }>;
  membersIndex: Array<{
    id: string;
    name: string;
    code: string;
    seatCode: string;
    status: string;
  }>;
  businessSummary: {
    activeMembers: number;
    occupiedSeats: number;
    totalSeats: number;
    occupancyPercent: number;
    renewalRatePercent: number;
    collections: DeltaValue | null;
    expenses: DeltaValue | null;
    profit: DeltaValue | null;
    pendingDuesPaise: number | null;
    refundsPaise: number | null;
  };
  occupancyReport: {
    totalSeats: number;
    occupiedSeats: number;
    vacantSeats: number;
    blockedSeats: number;
    occupancyPercent: number;
    byShift: Array<{
      shiftId: string;
      shiftName: string;
      occupied: number;
      free: number;
      total: number;
      percent: number;
    }>;
    byZone: Array<{
      zone: string;
      total: number;
      occupied: number;
      vacant: number;
      percent: number;
    }>;
  };
  attendanceReport: {
    totalCheckIns: number;
    uniqueMembers: number;
    avgMinutes: number;
    overstays: number;
    inactiveMembers: Array<{
      studentId: string;
      name: string;
      code: string;
      seatCode: string;
      lastCheckInDate: string | null;
      daysSilent: number | null;
    }>;
  };
  collectionsReport: {
    totalPaise: number;
    refundsPaise: number;
    receiptCount: number;
    collectionRatePercent: number | null;
    byMethod: Array<{ method: string; count: number; amountPaise: number }>;
    rows: Array<{
      id: string;
      receiptNo: string;
      date: string;
      studentName: string;
      studentCode: string;
      planName: string;
      seatCode: string;
      method: string;
      amountPaise: number;
    }>;
  } | null;
  duesReport: {
    totalDuesPaise: number;
    memberCount: number;
    buckets: Array<{
      key: StandardAgeingBucket;
      label: string;
      count: number;
      totalPaise: number;
    }>;
    rows: Array<{
      studentId: string;
      name: string;
      code: string;
      phone: string;
      seatCode: string;
      endDate: string;
      daysOverdue: number;
      bucket: StandardAgeingBucket;
      balanceDuePaise: number;
    }>;
  } | null;
  renewalsReport: {
    renewalRatePercent: number;
    expiringSoonCount: number;
    expiredCount: number;
    rows: Array<{
      studentId: string;
      name: string;
      code: string;
      seatCode: string;
      shiftName: string;
      planName: string;
      endDate: string;
      daysLeft: number;
      status: "EXPIRING" | "EXPIRED";
    }>;
  };
  expensesReport: {
    totalCollectionsPaise: number;
    totalExpensesPaise: number;
    profitPaise: number;
    marginPercent: number;
    byCategory: Array<{ category: string; totalPaise: number; count: number }>;
    rows: Array<{
      id: string;
      date: string;
      category: string;
      description: string;
      reference?: string;
      recordedBy: string;
      amountPaise: number;
    }>;
  } | null;
  studentStatement: {
    studentId: string;
    name: string;
    code: string;
    status: string;
    seatCode: string;
    shiftName: string;
    planName: string;
    startDate: string | null;
    endDate: string | null;
    checkInsCount: number;
    totalPaidPaise: number | null;
    balanceDuePaise: number | null;
    depositPaise: number | null;
    payments: Array<{
      id: string;
      receiptNo: string;
      date: string;
      method: string;
      amountPaise: number;
      planName: string;
    }> | null;
  } | null;
  taxReport: {
    grossPaise: number;
    taxablePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalTaxPaise: number;
    rows: Array<{
      id: string;
      receiptNo: string;
      date: string;
      studentName: string;
      supplyCategory: string;
      sacCode: string;
      grossPaise: number;
      taxablePaise: number;
      cgstPaise: number;
      sgstPaise: number;
      totalTaxPaise: number;
    }>;
  } | null;
}

function isoDay(val?: string | null): string {
  return extractIsoDatePart(val) || "";
}

function addDaysIsoUtc(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

/**
 * Computes inclusive YYYY-MM-DD bounds for standard Indian reading-room periods.
 */
export function computeReportDateRange(
  preset: ReportPeriodPreset,
  todayIso: string
): { from: string; to: string } {
  if (preset === "today") return { from: todayIso, to: todayIso };
  if (preset === "7d") return { from: addDaysIsoUtc(todayIso, -6), to: todayIso };
  if (preset === "month") {
    return { from: `${todayIso.slice(0, 7)}-01`, to: todayIso };
  }
  if (preset === "last_month") {
    const [y, m] = todayIso.slice(0, 7).split("-").map(Number);
    const firstPrev = new Date(Date.UTC(y, (m || 1) - 2, 1));
    const lastPrev = new Date(Date.UTC(y, (m || 1) - 1, 0));
    return {
      from: firstPrev.toISOString().slice(0, 10),
      to: lastPrev.toISOString().slice(0, 10),
    };
  }
  if (preset === "fy") {
    const [y, m] = todayIso.slice(0, 7).split("-").map(Number);
    const fyStartYear = m >= 4 ? y : y - 1;
    return { from: `${fyStartYear}-04-01`, to: todayIso };
  }
  return { from: addDaysIsoUtc(todayIso, -29), to: todayIso };
}

/**
 * Returns the equal-length comparison window immediately preceding [from, to].
 */
export function computePreviousPeriodRange(
  from: string,
  to: string
): { compareFrom: string; compareTo: string } {
  const days = Math.max(1, diffCalendarDays(to, from) + 1);
  const compareTo = addDaysIsoUtc(from, -1);
  const compareFrom = addDaysIsoUtc(compareTo, -(days - 1));
  return { compareFrom, compareTo };
}

function buildDelta(current: number, previous: number): DeltaValue {
  if (previous === 0) {
    return {
      current,
      previous,
      deltaPercent: current === 0 ? 0 : null,
      direction: current > 0 ? "up" : current < 0 ? "down" : "flat",
    };
  }
  const deltaPercent = Math.round(((current - previous) / Math.abs(previous)) * 100);
  return {
    current,
    previous,
    deltaPercent,
    direction: deltaPercent > 0 ? "up" : deltaPercent < 0 ? "down" : "flat",
  };
}

function resolvePaymentPaise(p: PaymentTransaction): number {
  return typeof p.amountPaise === "number"
    ? p.amountPaise
    : rupeesToPaise(p.amount || 0);
}

function resolveExpensePaise(e: Expense): number {
  return typeof e.amountPaise === "number"
    ? e.amountPaise
    : rupeesToPaise(e.amount || 0);
}

const STANDARD_DUES_LABELS: Record<StandardAgeingBucket, string> = {
  "0-30d": "0 to 30 days",
  "31-60d": "31 to 60 days",
  "61-90d": "61 to 90 days",
  "90+d": "Over 90 days",
};

/**
 * Computes the complete server-scoped Reports Workspace payload sharing the
 * same domain definitions as Dashboard, Analytics, and CSV/GST exports.
 */
export function computeReportsPayload(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  todayIso: string;
  libraryName: string;
  canViewFinancials: boolean;
  attendanceEnabled: boolean;
  filters?: {
    from?: string;
    to?: string;
    branchId?: string;
    shiftId?: string;
    paymentMethod?: string;
    studentId?: string;
  };
}): ReportsWorkspacePayload {
  const { db, tenantId, todayIso, libraryName, canViewFinancials, attendanceEnabled } =
    params;
  const f = params.filters ?? {};
  const defaultRange = computeReportDateRange("month", todayIso);
  const from = f.from || defaultRange.from;
  const to = f.to || defaultRange.to;
  const { compareFrom, compareTo } = computePreviousPeriodRange(from, to);

  const branches = (db.branches || []).filter(
    (b: Branch) => (b.tenantId || "tenant-apex") === tenantId && b.isActive !== false
  );
  const shifts = (db.shifts || []).filter(
    (sh: Shift) => (sh.tenantId || "tenant-apex") === tenantId
  );
  const activeBranchObj = f.branchId
    ? branches.find((b) => b.id === f.branchId) || null
    : null;
  const branchLabel = activeBranchObj
    ? `${activeBranchObj.name} (${activeBranchObj.code})`
    : branches.length > 1
    ? `All Branches (${branches.length})`
    : branches[0]?.name || "Main Branch";

  const gstEnabled = branches.some((b) => Boolean(b.gstin && b.gstin.trim().length >= 15));

  const students = (db.students || []).filter((s: Student) => {
    if (isSampleRecord(s)) return false;
    if ((s.tenantId || "tenant-apex") !== tenantId) return false;
    if (f.branchId && s.branchId && s.branchId !== f.branchId) return false;
    if (f.shiftId && s.activeMembership?.shiftId !== f.shiftId) return false;
    return true;
  });
  const studentById = new Map(students.map((s) => [s.id, s]));
  const scopedIds = new Set(students.map((s) => s.id));

  const seats = (db.seats || []).filter((seat: Seat) => {
    if ((seat.tenantId || "tenant-apex") !== tenantId) return false;
    if (seat.isActive === false) return false;
    if (f.branchId && seat.branchId && seat.branchId !== f.branchId) return false;
    return true;
  });

  const derivedSeats = seats.map((seat) =>
    deriveSeatStatusForShift(seat, students, f.shiftId || undefined)
  );
  const totalSeats = derivedSeats.length;
  const occupiedSeats = derivedSeats.filter(
    (s) => s.status === "OCCUPIED" || s.status === "EXPIRING"
  ).length;
  const blockedSeats = derivedSeats.filter((s) => s.status === "BLOCKED").length;
  const vacantSeats = Math.max(0, totalSeats - occupiedSeats - blockedSeats);
  const occupancyPercent = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

  const byShift = shifts.map((sh) => {
    const derived = seats.map((seat) => deriveSeatStatusForShift(seat, students, sh.id));
    const occ = derived.filter(
      (s) => s.status === "OCCUPIED" || s.status === "EXPIRING"
    ).length;
    const blk = derived.filter((s) => s.status === "BLOCKED").length;
    const free = Math.max(0, seats.length - occ - blk);
    const pct = seats.length > 0 ? Math.round((occ / seats.length) * 100) : 0;
    return {
      shiftId: sh.id,
      shiftName: sh.name,
      occupied: occ,
      free,
      total: seats.length,
      percent: pct,
    };
  });

  const zoneMap = new Map<string, { total: number; occupied: number; blocked: number }>();
  derivedSeats.forEach((s, idx) => {
    const rawSeat = seats[idx];
    const zoneKey = rawSeat?.zone === "AC" ? "AC Zone" : "Non-AC Zone";
    const cur = zoneMap.get(zoneKey) || { total: 0, occupied: 0, blocked: 0 };
    cur.total += 1;
    if (s.status === "OCCUPIED" || s.status === "EXPIRING") cur.occupied += 1;
    else if (s.status === "BLOCKED") cur.blocked += 1;
    zoneMap.set(zoneKey, cur);
  });
  const byZone = Array.from(zoneMap.entries()).map(([zone, v]) => ({
    zone,
    total: v.total,
    occupied: v.occupied,
    vacant: Math.max(0, v.total - v.occupied - v.blocked),
    percent: v.total > 0 ? Math.round((v.occupied / v.total) * 100) : 0,
  }));

  const membershipMetrics = computeMembershipMetrics({
    students,
    payments: (db.payments || []).filter(
      (p) => (p.tenantId || "tenant-apex") === tenantId
    ),
    shifts,
    seats,
    plans: (db.plans || []).filter(
      (pl: MembershipPlan) => (pl.tenantId || "tenant-apex") === tenantId
    ),
    todayIso,
  });
  const activeMembers = students.filter((s) => s.status === "ACTIVE").length;

  // Attendance calculation
  const allAttendance = (db.attendance || []).filter((a: AttendanceRecord) => {
    if (isSampleRecord(a) || isSampleRecord(a.studentId)) return false;
    if ((a.tenantId || "tenant-apex") !== tenantId) return false;
    if (f.branchId || f.shiftId) {
      if (!scopedIds.has(a.studentId)) return false;
    }
    return true;
  });

  const periodAttendance = allAttendance.filter((a) => {
    const d = isoDay(a.date);
    return d >= from && d <= to;
  });
  const checkIns = periodAttendance.filter((a) => a.type === "CHECK_IN");
  const checkOuts = periodAttendance.filter((a) => a.type === "CHECK_OUT");
  const uniqueMembers = new Set(checkIns.map((a) => a.studentId)).size;
  const durations = checkOuts
    .map((a) => a.durationMinutes)
    .filter((m): m is number => typeof m === "number" && m > 0);
  const avgMinutes =
    durations.length > 0
      ? Math.round(durations.reduce((acc, m) => acc + m, 0) / durations.length)
      : 0;
  const overstays = periodAttendance.filter(
    (a) =>
      a.overstayStatus === "CRITICAL_OVERSTAY" ||
      (typeof a.overstayMinutes === "number" && a.overstayMinutes > 0)
  ).length;

  const latestCheckInByStudent = new Map<string, string>();
  for (const a of allAttendance) {
    if (a.type !== "CHECK_IN") continue;
    const d = isoDay(a.date);
    const prev = latestCheckInByStudent.get(a.studentId);
    if (!prev || d > prev) latestCheckInByStudent.set(a.studentId, d);
  }
  const inactiveMembers = students
    .filter((s) => s.status === "ACTIVE" && s.activeMembership)
    .map((s) => {
      const lastDate = latestCheckInByStudent.get(s.id) || null;
      const daysSilent = lastDate ? diffCalendarDays(todayIso, lastDate) : null;
      return {
        studentId: s.id,
        name: s.fullName,
        code: s.studentCode,
        seatCode: s.activeMembership?.seatCode || "FLEX",
        lastCheckInDate: lastDate,
        daysSilent,
      };
    })
    .filter((item) => item.daysSilent === null || item.daysSilent >= 7)
    .sort((a, b) => (b.daysSilent ?? 9999) - (a.daysSilent ?? 9999));

  // Renewals & Expiries
  const renewalRows = students
    .filter((s) => Boolean(s.activeMembership))
    .map((s) => {
      const m = s.activeMembership!;
      const daysLeft = diffCalendarDays(m.endDate, todayIso);
      if (daysLeft < 0 || s.status === "EXPIRED") {
        return {
          studentId: s.id,
          name: s.fullName,
          code: s.studentCode,
          seatCode: m.seatCode,
          shiftName: m.shiftName,
          planName: m.planName,
          endDate: m.endDate,
          daysLeft,
          status: "EXPIRED" as const,
        };
      }
      if (daysLeft <= 15) {
        return {
          studentId: s.id,
          name: s.fullName,
          code: s.studentCode,
          seatCode: m.seatCode,
          shiftName: m.shiftName,
          planName: m.planName,
          endDate: m.endDate,
          daysLeft,
          status: "EXPIRING" as const,
        };
      }
      return null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  // Financial scopes (stripped if !canViewFinancials)
  const scopedPayments = (db.payments || []).filter((p: PaymentTransaction) => {
    if (isSampleRecord(p) || isSampleRecord(p.studentId)) return false;
    if ((p.tenantId || "tenant-apex") !== tenantId) return false;
    if ((f.branchId || f.shiftId) && !scopedIds.has(p.studentId)) return false;
    if (f.paymentMethod && p.method !== f.paymentMethod) return false;
    return true;
  });

  const periodPayments = scopedPayments.filter((p) => {
    const d = isoDay(p.date);
    return d >= from && d <= to;
  });
  const comparePayments = scopedPayments.filter((p) => {
    const d = isoDay(p.date);
    return d >= compareFrom && d <= compareTo;
  });

  const scopedExpenses = (db.expenses || []).filter((exp: Expense) => {
    if ((exp.tenantId || "tenant-apex") !== tenantId) return false;
    const expBranch = (exp as { branchId?: string }).branchId;
    if (f.branchId && expBranch && expBranch !== f.branchId) return false;
    return true;
  });
  const periodExpenses = scopedExpenses.filter((e) => {
    const d = isoDay(e.date);
    return d >= from && d <= to;
  });
  const compareExpenses = scopedExpenses.filter((e) => {
    const d = isoDay(e.date);
    return d >= compareFrom && d <= compareTo;
  });

  const sumPayments = (list: PaymentTransaction[]) => {
    let totalPaise = 0;
    let refundsPaise = 0;
    for (const p of list) {
      const amt = resolvePaymentPaise(p);
      totalPaise += amt;
      if (amt < 0 || p.transactionType === "REFUND") {
        refundsPaise += Math.abs(amt);
      }
    }
    return { totalPaise, refundsPaise };
  };

  const currPay = sumPayments(periodPayments);
  const prevPay = sumPayments(comparePayments);
  const currExpPaise = periodExpenses.reduce((acc, e) => acc + resolveExpensePaise(e), 0);
  const prevExpPaise = compareExpenses.reduce((acc, e) => acc + resolveExpensePaise(e), 0);
  const currProfitPaise = currPay.totalPaise - currExpPaise;
  const prevProfitPaise = prevPay.totalPaise - prevExpPaise;

  const duesSummary = canViewFinancials ? computeDuesAgeing(students, todayIso) : null;

  // Collections report
  let collectionsReport: ReportsWorkspacePayload["collectionsReport"] = null;
  let expensesReport: ReportsWorkspacePayload["expensesReport"] = null;
  let duesReport: ReportsWorkspacePayload["duesReport"] = null;
  let taxReport: ReportsWorkspacePayload["taxReport"] = null;

  if (canViewFinancials) {
    const methodMap = new Map<string, { count: number; amountPaise: number }>();
    for (const p of periodPayments) {
      const cur = methodMap.get(p.method) || { count: 0, amountPaise: 0 };
      cur.count += 1;
      cur.amountPaise += resolvePaymentPaise(p);
      methodMap.set(p.method, cur);
    }

    const totalOutstandingDues = duesSummary?.totalDuesPaise ?? 0;
    const billedTotal = currPay.totalPaise + totalOutstandingDues;
    const collectionRatePercent =
      billedTotal > 0 ? Math.round((currPay.totalPaise / billedTotal) * 100) : null;

    collectionsReport = {
      totalPaise: currPay.totalPaise,
      refundsPaise: currPay.refundsPaise,
      receiptCount: periodPayments.length,
      collectionRatePercent,
      byMethod: Array.from(methodMap.entries()).map(([method, v]) => ({
        method,
        count: v.count,
        amountPaise: v.amountPaise,
      })),
      rows: [...periodPayments]
        .sort((a, b) => isoDay(b.date).localeCompare(isoDay(a.date)))
        .slice(0, 150)
        .map((p) => ({
          id: p.id,
          receiptNo: p.receiptNo,
          date: isoDay(p.date),
          studentName: p.studentName,
          studentCode: studentById.get(p.studentId)?.studentCode || "—",
          planName: p.planName,
          seatCode: p.seatCode || "FLEX",
          method: p.method,
          amountPaise: resolvePaymentPaise(p),
        })),
    };

    const bucketOrder: StandardAgeingBucket[] = ["0-30d", "31-60d", "61-90d", "90+d"];
    duesReport = {
      totalDuesPaise: duesSummary?.totalDuesPaise ?? 0,
      memberCount: duesSummary?.items.length ?? 0,
      buckets: bucketOrder.map((key) => ({
        key,
        label: STANDARD_DUES_LABELS[key],
        count: duesSummary?.standardBuckets[key].count ?? 0,
        totalPaise: duesSummary?.standardBuckets[key].totalPaise ?? 0,
      })),
      rows: (duesSummary?.items ?? []).map((item) => ({
        studentId: item.studentId,
        name: item.studentName,
        code: item.studentCode,
        phone: item.phone,
        seatCode: item.seatCode,
        endDate: item.endDate,
        daysOverdue: item.daysOverdue,
        bucket: item.standardBucket,
        balanceDuePaise: item.balanceDuePaise,
      })),
    };

    const catMap = new Map<string, { totalPaise: number; count: number }>();
    for (const exp of periodExpenses) {
      const cur = catMap.get(exp.category) || { totalPaise: 0, count: 0 };
      cur.totalPaise += resolveExpensePaise(exp);
      cur.count += 1;
      catMap.set(exp.category, cur);
    }
    const marginPercent =
      currPay.totalPaise > 0
        ? Math.round((currProfitPaise / currPay.totalPaise) * 100)
        : 0;

    expensesReport = {
      totalCollectionsPaise: currPay.totalPaise,
      totalExpensesPaise: currExpPaise,
      profitPaise: currProfitPaise,
      marginPercent,
      byCategory: Array.from(catMap.entries())
        .map(([category, v]) => ({ category, ...v }))
        .sort((a, b) => b.totalPaise - a.totalPaise),
      rows: [...periodExpenses]
        .sort((a, b) => isoDay(b.date).localeCompare(isoDay(a.date)))
        .slice(0, 150)
        .map((e) => ({
          id: e.id,
          date: isoDay(e.date),
          category: e.category,
          description: e.description,
          reference: e.reference,
          recordedBy: e.recordedBy,
          amountPaise: resolveExpensePaise(e),
        })),
    };

    if (gstEnabled) {
      const branchById = new Map(branches.map((b) => [b.id, b]));
      const defaultBranch = branches.find((b) => b.isDefault) || branches[0];
      let grossPaise = 0;
      let taxablePaise = 0;
      let cgstPaise = 0;
      let sgstPaise = 0;
      let totalTaxPaise = 0;
      const taxRows = periodPayments.slice(0, 150).map((p) => {
        const stu = studentById.get(p.studentId);
        const br = (stu?.branchId ? branchById.get(stu.branchId) : undefined) || defaultBranch;
        const gstin = br?.gstin?.trim().toUpperCase() || "";
        const amtPaise = resolvePaymentPaise(p);
        const txnType = p.transactionType || (amtPaise < 0 ? "REFUND" : "ADMISSION");
        const tax = computeSignedTaxRegisterRow({
          amountPaise: amtPaise,
          branchGstin: gstin,
          transactionType: txnType,
        });
        grossPaise += tax.grossPaise;
        taxablePaise += tax.taxableValuePaise;
        cgstPaise += tax.cgstPaise;
        sgstPaise += tax.sgstPaise;
        totalTaxPaise += tax.totalTaxPaise;
        return {
          id: p.id,
          receiptNo: p.receiptNo,
          date: isoDay(p.date),
          studentName: p.studentName,
          supplyCategory: tax.supplyCategory,
          sacCode: tax.sacCode,
          grossPaise: tax.grossPaise,
          taxablePaise: tax.taxableValuePaise,
          cgstPaise: tax.cgstPaise,
          sgstPaise: tax.sgstPaise,
          totalTaxPaise: tax.totalTaxPaise,
        };
      });
      taxReport = {
        grossPaise,
        taxablePaise,
        cgstPaise,
        sgstPaise,
        totalTaxPaise,
        rows: taxRows,
      };
    }
  }

  // Member statement
  const targetStudent =
    (f.studentId ? studentById.get(f.studentId) : null) || students[0] || null;
  let studentStatement: ReportsWorkspacePayload["studentStatement"] = null;
  if (targetStudent) {
    const stuPayments = scopedPayments
      .filter((p) => p.studentId === targetStudent.id)
      .sort((a, b) => isoDay(b.date).localeCompare(isoDay(a.date)));
    const stuCheckIns = allAttendance.filter(
      (a) => a.studentId === targetStudent.id && a.type === "CHECK_IN"
    ).length;
    const totalPaidPaise = stuPayments.reduce((acc, p) => acc + resolvePaymentPaise(p), 0);
    const balanceDuePaise = targetStudent.activeMembership
      ? targetStudent.activeMembership.balanceDuePaise ??
        rupeesToPaise(targetStudent.activeMembership.balanceDue || 0)
      : 0;
    const depositPaise =
      targetStudent.depositPaise ?? rupeesToPaise(targetStudent.deposit || 0);

    studentStatement = {
      studentId: targetStudent.id,
      name: targetStudent.fullName,
      code: targetStudent.studentCode,
      status: targetStudent.status,
      seatCode: targetStudent.activeMembership?.seatCode || "Unassigned",
      shiftName: targetStudent.activeMembership?.shiftName || "—",
      planName: targetStudent.activeMembership?.planName || "—",
      startDate: targetStudent.activeMembership?.startDate || null,
      endDate: targetStudent.activeMembership?.endDate || null,
      checkInsCount: stuCheckIns,
      totalPaidPaise: canViewFinancials ? totalPaidPaise : null,
      balanceDuePaise: canViewFinancials ? balanceDuePaise : null,
      depositPaise: canViewFinancials ? depositPaise : null,
      payments: canViewFinancials
        ? stuPayments.map((p) => ({
            id: p.id,
            receiptNo: p.receiptNo,
            date: isoDay(p.date),
            method: p.method,
            amountPaise: resolvePaymentPaise(p),
            planName: p.planName,
          }))
        : null,
    };
  }

  return {
    asOf: todayIso,
    libraryName,
    branchLabel,
    filters: {
      from,
      to,
      compareFrom,
      compareTo,
      branchId: f.branchId || null,
      shiftId: f.shiftId || null,
      paymentMethod: f.paymentMethod || null,
      studentId: targetStudent?.id || null,
    },
    capabilities: {
      canViewFinancials,
      gstEnabled,
      attendanceEnabled,
    },
    branches: branches.map((b) => ({ id: b.id, name: b.name, code: b.code })),
    shifts: shifts.map((s) => ({ id: s.id, name: s.name })),
    membersIndex: students.slice(0, 200).map((s) => ({
      id: s.id,
      name: s.fullName,
      code: s.studentCode,
      seatCode: s.activeMembership?.seatCode || "—",
      status: s.status,
    })),
    businessSummary: {
      activeMembers,
      occupiedSeats,
      totalSeats,
      occupancyPercent,
      renewalRatePercent: membershipMetrics.renewalRatePercent,
      collections: canViewFinancials ? buildDelta(currPay.totalPaise, prevPay.totalPaise) : null,
      expenses: canViewFinancials ? buildDelta(currExpPaise, prevExpPaise) : null,
      profit: canViewFinancials ? buildDelta(currProfitPaise, prevProfitPaise) : null,
      pendingDuesPaise: canViewFinancials ? (duesSummary?.totalDuesPaise ?? 0) : null,
      refundsPaise: canViewFinancials ? currPay.refundsPaise : null,
    },
    occupancyReport: {
      totalSeats,
      occupiedSeats,
      vacantSeats,
      blockedSeats,
      occupancyPercent,
      byShift,
      byZone,
    },
    attendanceReport: {
      totalCheckIns: checkIns.length,
      uniqueMembers,
      avgMinutes,
      overstays,
      inactiveMembers,
    },
    collectionsReport,
    duesReport,
    renewalsReport: {
      renewalRatePercent: membershipMetrics.renewalRatePercent,
      expiringSoonCount: renewalRows.filter((r) => r.status === "EXPIRING").length,
      expiredCount: renewalRows.filter((r) => r.status === "EXPIRED").length,
      rows: renewalRows,
    },
    expensesReport,
    studentStatement,
    taxReport,
  };
}
