import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import {
  computeEnrichedAttendanceState,
  summarizeOverstayStatuses,
} from "@/lib/domain/overstay";
import { isModuleEnabled } from "@/lib/domain/tenant-meta";

export async function GET(request?: Request) {
  try {
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

    const db = await getTenantDatabase(context.tenantId, { readonly: true });
    const attendanceEnabled = isModuleEnabled(db, context.tenantId, "attendance");
    if (!attendanceEnabled) {
      return NextResponse.json({
        success: true,
        attendanceEnabled: false,
        tenantId: context.tenantId,
        attendance: [],
        activeSessions: [],
        overstaySummary: summarizeOverstayStatuses([]),
      });
    }
    const { activeSessions: enrichedSessions, overstaySummary } =
      computeEnrichedAttendanceState({
        tenantId: context.tenantId,
        rawSessions: db.activeSessions || [],
        students: db.students,
        shifts: db.shifts,
      });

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
