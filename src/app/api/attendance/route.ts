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

    const url = request ? new URL(request.url) : null;
    const rawLimit = url?.searchParams.get("limit");
    const rawOffset = url?.searchParams.get("offset");
    const hasPagination = rawLimit !== null || rawOffset !== null;
    const limit = Math.min(500, Math.max(1, Number(rawLimit || "200") || 200));
    const offset = Math.max(0, Number(rawOffset || "0") || 0);

    const allAttendance = db.attendance || db.attendances || [];
    const effectiveLimit = hasPagination ? limit : Math.min(allAttendance.length, 1000);
    const pagedAttendance = allAttendance.slice(offset, offset + effectiveLimit);

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      attendance: pagedAttendance,
      pagination: {
        totalCount: allAttendance.length,
        limit: effectiveLimit,
        offset,
        hasMore: offset + pagedAttendance.length < allAttendance.length,
      },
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
