import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { getSecurityContext } from "@/lib/auth";
import {
  calculateSessionOverstay,
  resolveShiftWindow,
  summarizeOverstayStatuses,
} from "@/lib/domain/overstay";
import type { ActiveSession } from "@/types";

export async function GET(request?: Request) {
  try {
    const context = getSecurityContext(request);
    if (!context.isAuthorized) {
      return NextResponse.json(
        { success: false, error: context.authError || "Access Denied: Invalid user role." },
        { status: 403 }
      );
    }

    const db = await getTenantDatabase(context.tenantId);
    const now = new Date();
    const rawSessions = db.activeSessions || [];

    const enrichedSessions: ActiveSession[] = rawSessions.map((session) => {
      const student = db.students.find((s) => s.id === session.studentId);
      const shiftLookupKey =
        session.shiftId || student?.activeMembership?.shiftId || session.shiftName;
      const matchedShift = db.shifts.find(
        (sh) =>
          sh.id === shiftLookupKey ||
          sh.code.toLowerCase() === shiftLookupKey.toLowerCase() ||
          sh.name.toLowerCase() === shiftLookupKey.toLowerCase()
      );

      try {
        const shiftWindow = resolveShiftWindow(shiftLookupKey, db.shifts);
        const calc = calculateSessionOverstay({
          checkInDate: session.date,
          checkInTime: session.checkInTime,
          shift: shiftWindow,
          now,
        });

        return {
          ...session,
          tenantId: session.tenantId || context.tenantId,
          shiftId: matchedShift?.id || session.shiftId || student?.activeMembership?.shiftId,
          shiftEndTime: matchedShift?.endTime || shiftWindow.endTime,
          scheduledEndIso: calc.scheduledEndIso,
          elapsedMinutes: calc.elapsedMinutes,
          isOverstaying: calc.isOverstaying,
          overstayStatus: calc.status,
          overstayMinutes: calc.overstayMinutes,
        };
      } catch {
        return {
          ...session,
          tenantId: session.tenantId || context.tenantId,
          shiftId: matchedShift?.id || session.shiftId,
          shiftEndTime: matchedShift?.endTime || session.shiftEndTime,
          elapsedMinutes: session.elapsedMinutes ?? 0,
          isOverstaying: session.isOverstaying ?? false,
          overstayStatus: session.overstayStatus ?? "ON_TIME",
          overstayMinutes: session.overstayMinutes ?? 0,
        };
      }
    });

    const overstaySummary = summarizeOverstayStatuses(
      enrichedSessions.map((s) => ({ status: s.overstayStatus ?? "ON_TIME" }))
    );

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      attendance: db.attendance || db.attendances || [],
      activeSessions: enrichedSessions,
      overstaySummary,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch attendance",
      },
      { status: 500 }
    );
  }
}
