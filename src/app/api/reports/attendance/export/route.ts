import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { createCsvResponse, type CsvCellValue } from "@/lib/csv";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { isSampleRecord } from "@/lib/domain/sample-data";

function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request, "CSV_EXPORT");
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

    const url = new URL(request.url);
    const startDate = url.searchParams.get("startDate")?.trim() || undefined;
    const endDate = url.searchParams.get("endDate")?.trim() || undefined;

    if (startDate && !isValidIsoCalendarDate(startDate)) {
      return NextResponse.json(
        { success: false, error: `Invalid startDate "${startDate}": expected YYYY-MM-DD.` },
        { status: 400 }
      );
    }
    if (endDate && !isValidIsoCalendarDate(endDate)) {
      return NextResponse.json(
        { success: false, error: `Invalid endDate "${endDate}": expected YYYY-MM-DD.` },
        { status: 400 }
      );
    }
    if (startDate && endDate && startDate > endDate) {
      return NextResponse.json(
        { success: false, error: "Invalid date range: startDate cannot be after endDate." },
        { status: 400 }
      );
    }

    const db = await getTenantDatabase(context.tenantId);
    const records = db.attendance || db.attendances || [];

    const filtered = records.filter((a) => {
      if (isSampleRecord(a) || isSampleRecord(a.studentId)) return false;
      if (startDate && a.date < startDate) return false;
      if (endDate && a.date > endDate) return false;
      return true;
    });

    const headers = [
      "Date",
      "Time",
      "StudentName",
      "StudentPhone",
      "SeatCode",
      "ShiftName",
      "Type",
      "DurationMinutes",
      "OverstayStatus",
      "OverstayMinutes",
      "Source",
    ];

    const rows: CsvCellValue[][] = filtered.map((a) => [
      a.date,
      a.timestamp,
      a.studentName,
      a.studentPhone,
      a.seatCode,
      a.shiftName,
      a.type,
      typeof a.durationMinutes === "number" ? a.durationMinutes : "",
      a.overstayStatus || "ON_TIME",
      a.overstayMinutes ?? 0,
      a.source || "MANUAL",
    ]);

    return createCsvResponse(
      `studyspace-attendance-${getIstTodayDate()}.csv`,
      headers,
      rows
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to export attendance CSV",
      },
      { status: 500 }
    );
  }
}
