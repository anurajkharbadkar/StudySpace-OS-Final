import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authenticateStudentRequest } from "@/lib/student-auth";
import { getIstTodayDateString } from "@/lib/domain/student-checkin";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import { parseTimeToMinutes } from "@/lib/domain/overstay";

export async function GET(request: Request) {
  const sessionCheck = await authenticateStudentRequest(request);
  if (!sessionCheck.authorized) return sessionCheck.response;
  const { auth } = sessionCheck;

  const { searchParams } = new URL(request.url);
  const istToday = getIstTodayDateString();
  const monthParam = searchParams.get("month")?.trim() || istToday.slice(0, 7);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 60));
  const offset = Math.max(0, Number(searchParams.get("offset")) || 0);

  const db = await getTenantDatabase(auth.cookiePayload.tenantId);
  const modBlocked = requireModuleEnabled(db, auth.cookiePayload.tenantId, "attendance");
  if (modBlocked) return modBlocked;

  const studentRows = (db.attendance || [])
    .filter((a) => a.studentId === auth.student!.id)
    .sort((a, b) => {
      const dateCmp = (b.date || "").localeCompare(a.date || "");
      if (dateCmp !== 0) return dateCmp;
      return b.id.localeCompare(a.id);
    });

  const monthRows = studentRows.filter((a) => (a.date || "").startsWith(monthParam));

  // Compute distinct present days and approximate hours studied in the month
  const presentDatesSet = new Set(
    monthRows.filter((a) => a.type === "CHECK_IN").map((a) => a.date)
  );
  let totalMinutes = 0;
  for (const dateStr of presentDatesSet) {
    const dayIns = monthRows.filter((r) => r.date === dateStr && r.type === "CHECK_IN");
    const dayOuts = monthRows.filter((r) => r.date === dateStr && r.type === "CHECK_OUT");
    const firstIn = dayIns[dayIns.length - 1];
    const lastOut = dayOuts[0];
    if (firstIn && lastOut) {
      try {
        const diff = parseTimeToMinutes(lastOut.timestamp) - parseTimeToMinutes(firstIn.timestamp);
        if (diff > 0 && diff <= 16 * 60) totalMinutes += diff;
      } catch {
        // ignore unparseable timestamp
      }
    }
  }

  // Consecutive check-in streak ending today or yesterday
  const allPresentDates = Array.from(
    new Set(studentRows.filter((a) => a.type === "CHECK_IN").map((a) => a.date))
  ).sort((a, b) => b.localeCompare(a));

  let streakDays = 0;
  if (allPresentDates.length > 0) {
    let cursorMs = Date.parse(`${istToday}T00:00:00Z`);
    if (!presentDatesSet.has(istToday)) {
      cursorMs -= 86_400_000;
    }
    const setAll = new Set(allPresentDates);
    while (setAll.has(new Date(cursorMs).toISOString().slice(0, 10))) {
      streakDays += 1;
      cursorMs -= 86_400_000;
    }
  }

  const paged = monthRows.slice(offset, offset + limit);

  return NextResponse.json({
    success: true,
    month: monthParam,
    total: monthRows.length,
    summary: {
      daysPresent: presentDatesSet.size,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      streakDays,
    },
    presentDates: Array.from(presentDatesSet),
    rows: paged,
  });
}
