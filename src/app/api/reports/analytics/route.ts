import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { rupeesToPaise } from "@/lib/money";
import { isSampleRecord } from "@/lib/domain/sample-data";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "REPORTS_FINANCIAL_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getTenantDatabase(auth.context.tenantId, { readonly: true });

  // RPT-04: Hourly Attendance Heatmap (06:00..23:00)
  const hourlyMap = new Map<number, number>();
  for (let h = 6; h <= 23; h++) hourlyMap.set(h, 0);

  for (const att of db.attendance || []) {
    if (att.type !== "CHECK_IN") continue;
    const match = att.timestamp.match(/^(\d{1,2}):\d{2}\s*(AM|PM)?/i);
    if (!match) continue;
    let hr = Number(match[1]);
    const meridiem = (match[2] || "").toUpperCase();
    if (meridiem === "PM" && hr < 12) hr += 12;
    if (meridiem === "AM" && hr === 12) hr = 0;
    if (hourlyMap.has(hr)) {
      hourlyMap.set(hr, (hourlyMap.get(hr) || 0) + 1);
    }
  }

  const attendanceHeatmap = Array.from(hourlyMap.entries()).map(([hour, checkIns]) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    checkIns,
  }));

  // RPT-05: Shift Occupancy Distribution
  const shiftOccupancy = db.shifts.map((sh) => {
    const activeInShift = db.students.filter(
      (s) =>
        !isSampleRecord(s) &&
        s.activeMembership &&
        (s.activeMembership.shiftId === sh.id || s.activeMembership.shiftName === sh.name) &&
        (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE")
    ).length;
    const totalSeats = db.seats.length;
    return {
      shiftId: sh.id,
      shiftName: sh.name,
      occupiedSeats: activeInShift,
      totalSeats,
      occupancyPercent: totalSeats > 0 ? Math.round((activeInShift / totalSeats) * 100) : 0,
    };
  });

  // RPT-06: Member Cohort Retention (by join YYYY-MM)
  const cohortMap = new Map<string, { month: string; totalJoined: number; stillActive: number }>();
  for (const s of db.students) {
    if (isSampleRecord(s)) continue;
    const m = (s.joinDate || "").slice(0, 7) || "unknown";
    const row = cohortMap.get(m) || { month: m, totalJoined: 0, stillActive: 0 };
    row.totalJoined++;
    if (s.status === "ACTIVE" || s.status === "EXPIRING" || s.status === "GRACE") {
      row.stillActive++;
    }
    cohortMap.set(m, row);
  }
  const cohortRetention = Array.from(cohortMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 6)
    .map((c) => ({
      ...c,
      retentionPercent: c.totalJoined > 0 ? Math.round((c.stillActive / c.totalJoined) * 100) : 0,
    }));

  // RPT-07: Expense Category Breakdown
  const expByCat: Record<string, number> = {};
  let totalExpensesPaise = 0;
  for (const exp of db.expenses || []) {
    const amt = exp.amountPaise ?? rupeesToPaise(exp.amount);
    expByCat[exp.category] = (expByCat[exp.category] || 0) + amt;
    totalExpensesPaise += amt;
  }

  return NextResponse.json({
    success: true,
    attendanceHeatmap,
    shiftOccupancy,
    cohortRetention,
    expensesSummary: {
      totalExpensesPaise,
      byCategory: expByCat,
    },
  });
}
