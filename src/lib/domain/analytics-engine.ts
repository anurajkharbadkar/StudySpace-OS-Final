import type {
  AttendanceRecord,
  Branch,
  Expense,
  LeadsConfig,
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
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import {
  computeLeadFunnelReport,
  type LeadFunnelReport,
} from "@/lib/domain/student-leads";
import { isSampleRecord } from "@/lib/domain/sample-data";

export interface AnalyticsFilterInput {
  from?: string;
  to?: string;
  branchId?: string;
  planId?: string;
  shiftId?: string;
}

export interface AnalyticsHourlyPoint {
  hour: string;
  checkIns: number;
}

export interface AnalyticsWeekdayPoint {
  day: string;
  checkIns: number;
}

export interface AnalyticsFloorZoneRow {
  floor: number;
  zone: string;
  totalSeats: number;
  occupiedSeats: number;
  occupancyPercent: number;
  revenuePaise: number;
}

export interface AnalyticsLifecycleMonth {
  month: string;
  admissions: number;
  renewals: number;
  exits: number;
  netGrowth: number;
}

export interface AnalyticsCohortRow {
  month: string;
  totalJoined: number;
  stillActive: number;
  retentionPercent: number;
}

export interface AnalyticsChurnRiskItem {
  studentId: string;
  studentCode: string;
  displayLabel: string;
  seatCode: string;
  daysSinceLastCheckIn: number | null;
  endDate: string;
  daysLeft: number | null;
  reason: "NO_RECENT_CHECKIN" | "LOW_USAGE_EXPIRING";
}

export interface AnalyticsBranchRow {
  branchId: string;
  branchName: string;
  activeMembers: number;
  totalSeats: number;
  occupiedSeats: number;
  occupancyPercent: number;
  collectionsPaise: number;
  expensesPaise: number;
  netMarginPercent: number;
  overdueDuesPaise: number;
}

export interface AnalyticsPaymentMethodRow {
  method: string;
  count: number;
  amountPaise: number;
  sharePercent: number;
}

export interface AnalyticsPlanMixRow {
  planId: string;
  planName: string;
  memberCount: number;
  revenuePaise: number;
}

export interface AnalyticsModulePayload {
  asOf: string;
  filters: {
    from: string;
    to: string;
    branchId: string | null;
    planId: string | null;
    shiftId: string | null;
  };
  headline: {
    collectionsPaise: number | null;
    priorCollectionsPaise: number | null;
    collectionsDeltaPercent: number | null;
    occupancyRatePercent: number;
    occupiedSeats: number;
    totalActiveSeats: number;
    arpsPaise: number | null;
    renewalRatePercent: number;
    activeMembers: number;
    checkInsCount: number | null;
    avgSessionMinutes: number | null;
  };
  spaceUtilization: {
    attendanceHeatmap: AnalyticsHourlyPoint[];
    peakHour: AnalyticsHourlyPoint | null;
    weekdayDistribution: AnalyticsWeekdayPoint[];
    shiftOccupancy: Array<{
      shiftId: string;
      shiftName: string;
      occupiedSeats: number;
      totalSeats: number;
      occupancyPercent: number;
    }>;
    floorZoneBreakdown: AnalyticsFloorZoneRow[];
    seatTypeBreakdown: {
      reservedTotal: number;
      reservedOccupied: number;
      floatingTotal: number;
      floatingOccupied: number;
      acTotal: number;
      acOccupied: number;
      nonAcTotal: number;
      nonAcOccupied: number;
    };
  };
  attendancePatterns: {
    enabled: boolean;
    totalCheckIns: number;
    avgSessionMinutes: number;
    medianSessionMinutes: number;
    overstayCount: number;
    avgOverstayMinutes: number;
    sourceBreakdown: Array<{
      source: string;
      count: number;
      sharePercent: number;
    }>;
  } | null;
  retentionAndChurn: {
    renewalRatePercent: number;
    activeCount: number;
    pausedCount: number;
    expiredCount: number;
    churnCount: number;
    monthlyLifecycle: AnalyticsLifecycleMonth[];
    cohortRetention: AnalyticsCohortRow[];
    silentChurnRiskCount: number;
    silentChurnRisk: AnalyticsChurnRiskItem[];
  };
  leadFunnel: LeadFunnelReport | null;
  revenueIntelligence: {
    totalCollectionsPaise: number;
    totalExpensesPaise: number;
    netMarginPercent: number;
    byMethod: AnalyticsPaymentMethodRow[];
    byPlan: AnalyticsPlanMixRow[];
    expensesByCategory: Record<string, number>;
    branchComparison: AnalyticsBranchRow[];
  } | null;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function addDaysIsoUtc(isoDate: string, deltaDays: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function parseTimestampHour(ts?: string | null): number | null {
  if (!ts) return null;
  const isoMatch = ts.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) return Number(isoMatch[1]);
  const match = ts.match(/(\d{1,2}):\d{2}\s*(AM|PM)?/i);
  if (!match) return null;
  let hr = Number(match[1]);
  const meridiem = (match[2] || "").toUpperCase();
  if (meridiem === "PM" && hr < 12) hr += 12;
  if (meridiem === "AM" && hr === 12) hr = 0;
  return hr;
}

function formatAnonymizedLabel(fullName: string, code: string): string {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return code;
  const first = parts[0];
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : "";
  return `${first}${lastInitial}`;
}

function getMonthRangeLastN(todayIso: string, count: number): string[] {
  const [y, m] = todayIso.slice(0, 7).split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(y, (m || 1) - 1 - i, 1));
    out.push(dt.toISOString().slice(0, 7));
  }
  return out;
}

/**
 * Computes pure server-side Analytics Module datasets without exposing raw PII.
 */
export function computeAnalyticsPayload(params: {
  db: StudySpaceDatabase;
  todayIso: string;
  filters: AnalyticsFilterInput;
  permissions: {
    canViewFinancials: boolean;
    canViewLeads: boolean;
    attendanceEnabled: boolean;
  };
  leadsConfig?: LeadsConfig;
}): AnalyticsModulePayload {
  const { db, todayIso, filters, permissions, leadsConfig } = params;
  const to = filters.to || todayIso;
  const from = filters.from || addDaysIsoUtc(to, -29);
  const windowDays = Math.max(1, diffCalendarDays(to, from) + 1);
  const priorTo = addDaysIsoUtc(from, -1);
  const priorFrom = addDaysIsoUtc(priorTo, -(windowDays - 1));

  const branchId = filters.branchId && filters.branchId !== "ALL" ? filters.branchId : null;
  const planId = filters.planId || null;
  const shiftId = filters.shiftId || null;

  const studentsAll = (db.students || []).filter((s) => !isSampleRecord(s));
  const seatsAll = (db.seats || []).filter((s) => s.isActive !== false);
  const shiftsAll = (db.shifts || []) as Shift[];
  const plansAll = (db.plans || []) as MembershipPlan[];
  const branchesAll = ((db.branches || []) as Branch[]).filter((b) => b.isActive !== false);

  const studentMatchesDims = (s: Student) => {
    if (branchId && s.branchId && s.branchId !== branchId) return false;
    if (planId && s.activeMembership?.planId !== planId) return false;
    if (shiftId && s.activeMembership?.shiftId !== shiftId) return false;
    return true;
  };

  const scopedStudents = studentsAll.filter(studentMatchesDims);
  const studentById = new Map(studentsAll.map((s) => [s.id, s]));
  const scopedStudentIds =
    branchId || planId || shiftId ? new Set(scopedStudents.map((s) => s.id)) : null;

  const scopedSeats = seatsAll.filter((seat) => {
    if (branchId && seat.branchId && seat.branchId !== branchId) return false;
    return true;
  });

  const paymentMatchesDims = (p: PaymentTransaction) => {
    if (isSampleRecord(p) || isSampleRecord(p.studentId)) return false;
    if (!scopedStudentIds) return true;
    return scopedStudentIds.has(p.studentId);
  };

  const allScopedPayments = (db.payments || []).filter(paymentMatchesDims);
  const windowPayments = allScopedPayments.filter((p) => {
    const d = extractIsoDatePart(p.date);
    return Boolean(d && d >= from && d <= to);
  });
  const priorPayments = allScopedPayments.filter((p) => {
    const d = extractIsoDatePart(p.date);
    return Boolean(d && d >= priorFrom && d <= priorTo);
  });

  const windowExpenses = (db.expenses || []).filter((exp: Expense) => {
    const expBranchId = (exp as { branchId?: string }).branchId;
    if (branchId && expBranchId && expBranchId !== branchId) return false;
    const d = extractIsoDatePart(exp.date);
    return Boolean(d && d >= from && d <= to);
  });

  const allAttendances = ((db.attendance || db.attendances || []) as AttendanceRecord[]).filter(
    (a) => {
      if (isSampleRecord(a) || isSampleRecord(a.studentId)) return false;
      const st = studentById.get(a.studentId);
      const aBranch = a.branchId || st?.branchId;
      if (branchId && aBranch && aBranch !== branchId) return false;
      if (planId && st?.activeMembership?.planId !== planId) return false;
      if (shiftId && st?.activeMembership?.shiftId !== shiftId && a.shiftName) {
        const matchedShift = shiftsAll.find((sh) => sh.id === shiftId);
        if (matchedShift && a.shiftName !== matchedShift.name) return false;
      }
      return true;
    }
  );
  const windowAttendances = allAttendances.filter((a) => {
    const d = extractIsoDatePart(a.date);
    return Boolean(d && d >= from && d <= to);
  });

  // 1. Space & Seat Utilization
  const hourlyMap = new Map<number, number>();
  for (let h = 6; h <= 23; h++) hourlyMap.set(h, 0);
  const weekdayMap = new Map<number, number>();
  for (let d = 0; d < 7; d++) weekdayMap.set(d, 0);

  let checkInsCount = 0;
  const durations: number[] = [];
  let overstayCount = 0;
  let totalOverstayMinutes = 0;
  const sourceCounts = new Map<string, number>();

  for (const att of windowAttendances) {
    if (att.type === "CHECK_IN") {
      checkInsCount++;
      const hr = parseTimestampHour(att.timestamp);
      if (hr !== null && hourlyMap.has(hr)) {
        hourlyMap.set(hr, (hourlyMap.get(hr) || 0) + 1);
      }
      const d = extractIsoDatePart(att.date);
      if (d) {
        const wd = new Date(`${d}T00:00:00.000Z`).getUTCDay();
        weekdayMap.set(wd, (weekdayMap.get(wd) || 0) + 1);
      }
      const src = att.source || "MANUAL";
      sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
    } else if (att.type === "CHECK_OUT") {
      if (typeof att.durationMinutes === "number" && att.durationMinutes > 0) {
        durations.push(att.durationMinutes);
      }
      if (att.overstayStatus === "OVERSTAY" || (att.overstayMinutes ?? 0) > 0) {
        overstayCount++;
        totalOverstayMinutes += att.overstayMinutes ?? 0;
      }
    }
  }

  const attendanceHeatmap: AnalyticsHourlyPoint[] = Array.from(hourlyMap.entries()).map(
    ([hour, checkIns]) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      checkIns,
    })
  );
  const peakHour = attendanceHeatmap.reduce<AnalyticsHourlyPoint | null>(
    (best, cur) => (!best || cur.checkIns > best.checkIns ? cur : best),
    null
  );
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayDistribution: AnalyticsWeekdayPoint[] = weekdayOrder.map((wd) => ({
    day: WEEKDAY_NAMES[wd],
    checkIns: weekdayMap.get(wd) || 0,
  }));

  const seatRevenueMap = new Map<string, number>();
  for (const p of windowPayments) {
    const amt = p.amountPaise ?? rupeesToPaise(p.amount);
    const key = p.seatCode || "";
    if (key) {
      seatRevenueMap.set(key, (seatRevenueMap.get(key) || 0) + amt);
    }
  }

  const floorZoneMap = new Map<
    string,
    { floor: number; zone: string; totalSeats: number; occupiedSeats: number; revenuePaise: number }
  >();
  let occupiedSeats = 0;
  let reservedTotal = 0;
  let reservedOccupied = 0;
  let floatingTotal = 0;
  let floatingOccupied = 0;
  let acTotal = 0;
  let acOccupied = 0;
  let nonAcTotal = 0;
  let nonAcOccupied = 0;

  for (const seat of scopedSeats) {
    const derived = deriveSeatStatusForShift(
      seat,
      scopedStudents,
      shiftId || undefined,
      shiftsAll
    );
    const isOccupied = derived.status === "OCCUPIED" || derived.status === "EXPIRING";
    if (isOccupied) occupiedSeats++;

    if (seat.type === "ROTATIONAL") {
      floatingTotal++;
      if (isOccupied) floatingOccupied++;
    } else {
      reservedTotal++;
      if (isOccupied) reservedOccupied++;
    }

    const isAc = seat.zone === "SILENT_AC" || seat.zone === "AC_CABIN";
    if (isAc) {
      acTotal++;
      if (isOccupied) acOccupied++;
    } else {
      nonAcTotal++;
      if (isOccupied) nonAcOccupied++;
    }

    const floor = seat.floor || 1;
    const zone = seat.zone || "GENERAL";
    const fzKey = `${floor}::${zone}`;
    const row = floorZoneMap.get(fzKey) || {
      floor,
      zone,
      totalSeats: 0,
      occupiedSeats: 0,
      revenuePaise: 0,
    };
    row.totalSeats++;
    if (isOccupied) row.occupiedSeats++;
    if (permissions.canViewFinancials) {
      row.revenuePaise += seatRevenueMap.get(seat.seatCode) || 0;
    }
    floorZoneMap.set(fzKey, row);
  }

  const floorZoneBreakdown: AnalyticsFloorZoneRow[] = Array.from(floorZoneMap.values())
    .sort((a, b) => a.floor - b.floor || a.zone.localeCompare(b.zone))
    .map((r) => ({
      ...r,
      occupancyPercent: r.totalSeats > 0 ? Math.round((r.occupiedSeats / r.totalSeats) * 100) : 0,
    }));

  const membershipMetrics = computeMembershipMetrics({
    students: scopedStudents,
    payments: allScopedPayments,
    shifts: shiftsAll,
    seats: scopedSeats,
    plans: plansAll,
    todayIso,
  });

  const shiftOccupancy = membershipMetrics.occupancyByShift.map((sh) => ({
    shiftId: sh.shiftId,
    shiftName: sh.shiftName,
    occupiedSeats: sh.occupiedCount,
    totalSeats: sh.totalSeats,
    occupancyPercent: sh.occupancyPercent,
  }));

  // 2. Attendance patterns
  durations.sort((a, b) => a - b);
  const avgSessionMinutes =
    durations.length > 0
      ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
      : 0;
  const medianSessionMinutes =
    durations.length > 0 ? durations[Math.floor(durations.length / 2)] : 0;
  const avgOverstayMinutes =
    overstayCount > 0 ? Math.round(totalOverstayMinutes / overstayCount) : 0;

  const totalSourceCheckIns = Array.from(sourceCounts.values()).reduce((a, b) => a + b, 0);
  const sourceBreakdown = Array.from(sourceCounts.entries())
    .map(([source, count]) => ({
      source,
      count,
      sharePercent:
        totalSourceCheckIns > 0 ? Math.round((count / totalSourceCheckIns) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // 3. Retention, Lifecycle & Silent Churn Risk
  const last6Months = getMonthRangeLastN(to, 6);
  const lifecycleMap = new Map<string, AnalyticsLifecycleMonth>();
  for (const m of last6Months) {
    lifecycleMap.set(m, {
      month: m,
      admissions: 0,
      renewals: 0,
      exits: 0,
      netGrowth: 0,
    });
  }

  for (const s of scopedStudents) {
    const joinMonth = (extractIsoDatePart(s.joinDate) || "").slice(0, 7);
    if (joinMonth && lifecycleMap.has(joinMonth)) {
      lifecycleMap.get(joinMonth)!.admissions++;
    }
    if (s.status === "EXITED" || s.status === "INACTIVE") {
      const endMonth = (extractIsoDatePart(s.activeMembership?.endDate) || "").slice(0, 7);
      if (endMonth && lifecycleMap.has(endMonth)) {
        lifecycleMap.get(endMonth)!.exits++;
      }
    }
  }
  for (const p of allScopedPayments) {
    const m = (extractIsoDatePart(p.date) || "").slice(0, 7);
    if (!m || !lifecycleMap.has(m)) continue;
    const isRenewal =
      p.transactionType === "RENEWAL" ||
      (p.notes && p.notes.toLowerCase().includes("renewal"));
    if (isRenewal) {
      lifecycleMap.get(m)!.renewals++;
    }
  }
  const monthlyLifecycle = last6Months.map((m) => {
    const row = lifecycleMap.get(m)!;
    return {
      ...row,
      netGrowth: row.admissions - row.exits,
    };
  });

  const cohortMap = new Map<string, { month: string; totalJoined: number; stillActive: number }>();
  for (const s of scopedStudents) {
    const m = (s.joinDate || "").slice(0, 7) || "unknown";
    if (m === "unknown") continue;
    const row = cohortMap.get(m) || { month: m, totalJoined: 0, stillActive: 0 };
    row.totalJoined++;
    if (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE") {
      row.stillActive++;
    }
    cohortMap.set(m, row);
  }
  const cohortRetention: AnalyticsCohortRow[] = Array.from(cohortMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 6)
    .map((c) => ({
      ...c,
      retentionPercent: c.totalJoined > 0 ? Math.round((c.stillActive / c.totalJoined) * 100) : 0,
    }));

  // Silent churn risk: active/expiring students with 0 check-ins in 14d or expiring <= 7d with low check-ins
  const lastCheckInByStudent = new Map<string, string>();
  const recentCheckInCount14d = new Map<string, number>();
  const cutoff14Iso = addDaysIsoUtc(todayIso, -14);
  for (const att of allAttendances) {
    if (att.type !== "CHECK_IN") continue;
    const d = extractIsoDatePart(att.date);
    if (!d) continue;
    const prev = lastCheckInByStudent.get(att.studentId);
    if (!prev || d > prev) {
      lastCheckInByStudent.set(att.studentId, d);
    }
    if (d >= cutoff14Iso) {
      recentCheckInCount14d.set(
        att.studentId,
        (recentCheckInCount14d.get(att.studentId) || 0) + 1
      );
    }
  }

  const silentChurnRisk: AnalyticsChurnRiskItem[] = [];
  for (const s of scopedStudents) {
    if (s.status !== "ACTIVE" && s.status !== "EXPIRING") continue;
    const m = s.activeMembership;
    if (!m || m.status === "PAUSED") continue;
    const joinIso = extractIsoDatePart(s.joinDate);
    if (joinIso && diffCalendarDays(todayIso, joinIso) < 7) continue;

    const lastDate = lastCheckInByStudent.get(s.id) || null;
    const daysSinceLast = lastDate ? Math.max(0, diffCalendarDays(todayIso, lastDate)) : null;
    const endIso = extractIsoDatePart(m.endDate);
    const daysLeft = endIso ? diffCalendarDays(endIso, todayIso) : null;
    const count14d = recentCheckInCount14d.get(s.id) || 0;

    let reason: AnalyticsChurnRiskItem["reason"] | null = null;
    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 && count14d <= 1) {
      reason = "LOW_USAGE_EXPIRING";
    } else if (daysSinceLast === null || daysSinceLast >= 14) {
      reason = "NO_RECENT_CHECKIN";
    }
    if (!reason) continue;

    silentChurnRisk.push({
      studentId: s.id,
      studentCode: s.studentCode,
      displayLabel: formatAnonymizedLabel(s.fullName, s.studentCode),
      seatCode: m.seatCode || "FLEX",
      daysSinceLastCheckIn: daysSinceLast,
      endDate: m.endDate,
      daysLeft,
      reason,
    });
  }
  silentChurnRisk.sort((a, b) => (b.daysSinceLastCheckIn ?? 999) - (a.daysSinceLastCheckIn ?? 999));

  // 4. Enquiry Funnel (scoped by branch + date window)
  let leadFunnel: LeadFunnelReport | null = null;
  if (permissions.canViewLeads && leadsConfig) {
    const scopedLeads = (db.studentLeads || []).filter((l) => {
      if (branchId && l.branchId && l.branchId !== branchId) return false;
      const created = extractIsoDatePart(l.createdAt);
      if (created && (created < from || created > to)) return false;
      return true;
    });
    const leadIds = new Set(scopedLeads.map((l) => l.id));
    const scopedActivities = (db.leadActivities || []).filter((a) => leadIds.has(a.leadId));
    leadFunnel = computeLeadFunnelReport({
      leads: scopedLeads,
      activities: scopedActivities,
      config: leadsConfig,
    });
  }

  // 5. Financial & Multi-Branch Intelligence
  let totalCollectionsPaise: number | null = null;
  let priorCollectionsPaise: number | null = null;
  let collectionsDeltaPercent: number | null = null;
  let revenueIntelligence: AnalyticsModulePayload["revenueIntelligence"] = null;

  if (permissions.canViewFinancials) {
    let winTotal = 0;
    const methodAgg = new Map<string, { count: number; amountPaise: number }>();
    for (const p of windowPayments) {
      const amt = p.amountPaise ?? rupeesToPaise(p.amount);
      winTotal += amt;
      const m = p.method || "OTHER";
      const cur = methodAgg.get(m) || { count: 0, amountPaise: 0 };
      cur.count++;
      cur.amountPaise += amt;
      methodAgg.set(m, cur);
    }

    let prevTotal = 0;
    for (const p of priorPayments) {
      prevTotal += p.amountPaise ?? rupeesToPaise(p.amount);
    }

    totalCollectionsPaise = winTotal;
    priorCollectionsPaise = prevTotal;
    collectionsDeltaPercent =
      prevTotal > 0 ? Math.round(((winTotal - prevTotal) / prevTotal) * 100) : null;

    const expByCat: Record<string, number> = {};
    let totalExpensesPaise = 0;
    for (const exp of windowExpenses) {
      const amt = exp.amountPaise ?? rupeesToPaise(exp.amount);
      expByCat[exp.category] = (expByCat[exp.category] || 0) + amt;
      totalExpensesPaise += amt;
    }

    const byMethod: AnalyticsPaymentMethodRow[] = Array.from(methodAgg.entries())
      .map(([method, v]) => ({
        method,
        count: v.count,
        amountPaise: v.amountPaise,
        sharePercent: winTotal > 0 ? Math.max(0, Math.round((v.amountPaise / winTotal) * 100)) : 0,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);

    const planAgg = new Map<string, { planId: string; planName: string; memberCount: number; revenuePaise: number }>();
    for (const p of plansAll) {
      planAgg.set(p.id, { planId: p.id, planName: p.name, memberCount: 0, revenuePaise: 0 });
    }
    for (const s of scopedStudents) {
      if (!s.activeMembership) continue;
      if (s.status === "INACTIVE" || s.status === "EXITED") continue;
      const pId = s.activeMembership.planId;
      const cur = planAgg.get(pId) || {
        planId: pId,
        planName: s.activeMembership.planName || "Plan",
        memberCount: 0,
        revenuePaise: 0,
      };
      cur.memberCount++;
      planAgg.set(pId, cur);
    }
    for (const p of windowPayments) {
      const st = studentById.get(p.studentId);
      const pId = st?.activeMembership?.planId;
      if (pId && planAgg.has(pId)) {
        planAgg.get(pId)!.revenuePaise += p.amountPaise ?? rupeesToPaise(p.amount);
      }
    }
    const byPlan = Array.from(planAgg.values())
      .filter((r) => r.memberCount > 0 || r.revenuePaise > 0)
      .sort((a, b) => b.revenuePaise - a.revenuePaise);

    const branchComparison: AnalyticsBranchRow[] =
      !branchId && branchesAll.length > 1
        ? branchesAll.map((b) => {
            const bStudents = studentsAll.filter((s) => s.branchId === b.id);
            const bStudentIds = new Set(bStudents.map((s) => s.id));
            const bSeats = seatsAll.filter((seat) => seat.branchId === b.id);
            const bOccupied = bSeats.filter((seat) => {
              const d = deriveSeatStatusForShift(seat, bStudents, shiftId || undefined, shiftsAll);
              return d.status === "OCCUPIED" || d.status === "EXPIRING";
            }).length;
            const bCollections = (db.payments || [])
              .filter((p) => {
                if (isSampleRecord(p) || !bStudentIds.has(p.studentId)) return false;
                const d = extractIsoDatePart(p.date);
                return Boolean(d && d >= from && d <= to);
              })
              .reduce((acc, p) => acc + (p.amountPaise ?? rupeesToPaise(p.amount)), 0);
            const bExpenses = (db.expenses || [])
              .filter((e: Expense) => {
                const eb = (e as { branchId?: string }).branchId;
                if (eb !== b.id) return false;
                const d = extractIsoDatePart(e.date);
                return Boolean(d && d >= from && d <= to);
              })
              .reduce((acc, e) => acc + (e.amountPaise ?? rupeesToPaise(e.amount)), 0);
            const bActive = bStudents.filter(
              (s) => s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE"
            ).length;
            const bDues = computeDuesAgeing(bStudents, todayIso).totalDuesPaise;
            const netMarginPercent =
              bCollections > 0
                ? Math.round(((bCollections - bExpenses) / bCollections) * 100)
                : 0;
            return {
              branchId: b.id,
              branchName: b.name,
              activeMembers: bActive,
              totalSeats: bSeats.length,
              occupiedSeats: bOccupied,
              occupancyPercent:
                bSeats.length > 0 ? Math.round((bOccupied / bSeats.length) * 100) : 0,
              collectionsPaise: bCollections,
              expensesPaise: bExpenses,
              netMarginPercent,
              overdueDuesPaise: bDues,
            };
          })
        : [];

    const netMarginPercent =
      winTotal > 0 ? Math.round(((winTotal - totalExpensesPaise) / winTotal) * 100) : 0;

    revenueIntelligence = {
      totalCollectionsPaise: winTotal,
      totalExpensesPaise,
      netMarginPercent,
      byMethod,
      byPlan,
      expensesByCategory: expByCat,
      branchComparison,
    };
  }

  const totalActiveSeats = scopedSeats.length;
  const occupancyRatePercent =
    totalActiveSeats > 0 ? Math.round((occupiedSeats / totalActiveSeats) * 100) : 0;
  const arpsPaise =
    totalCollectionsPaise !== null && totalActiveSeats > 0
      ? Math.round(totalCollectionsPaise / totalActiveSeats)
      : null;

  return {
    asOf: new Date().toISOString(),
    filters: {
      from,
      to,
      branchId,
      planId,
      shiftId,
    },
    headline: {
      collectionsPaise: totalCollectionsPaise,
      priorCollectionsPaise,
      collectionsDeltaPercent,
      occupancyRatePercent,
      occupiedSeats,
      totalActiveSeats,
      arpsPaise,
      renewalRatePercent: membershipMetrics.renewalRatePercent,
      activeMembers: membershipMetrics.activeCount,
      checkInsCount: permissions.attendanceEnabled ? checkInsCount : null,
      avgSessionMinutes: permissions.attendanceEnabled ? avgSessionMinutes : null,
    },
    spaceUtilization: {
      attendanceHeatmap,
      peakHour,
      weekdayDistribution,
      shiftOccupancy,
      floorZoneBreakdown,
      seatTypeBreakdown: {
        reservedTotal,
        reservedOccupied,
        floatingTotal,
        floatingOccupied,
        acTotal,
        acOccupied,
        nonAcTotal,
        nonAcOccupied,
      },
    },
    attendancePatterns: permissions.attendanceEnabled
      ? {
          enabled: true,
          totalCheckIns: checkInsCount,
          avgSessionMinutes,
          medianSessionMinutes,
          overstayCount,
          avgOverstayMinutes,
          sourceBreakdown,
        }
      : null,
    retentionAndChurn: {
      renewalRatePercent: membershipMetrics.renewalRatePercent,
      activeCount: membershipMetrics.activeCount,
      pausedCount: membershipMetrics.pausedCount,
      expiredCount: membershipMetrics.expiredCount,
      churnCount: membershipMetrics.churnCount,
      monthlyLifecycle,
      cohortRetention,
      silentChurnRiskCount: silentChurnRisk.length,
      silentChurnRisk: silentChurnRisk.slice(0, 12),
    },
    leadFunnel,
    revenueIntelligence,
  };
}
