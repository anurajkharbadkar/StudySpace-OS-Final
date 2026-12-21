import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { createCsvResponse, type CsvCellValue } from "@/lib/csv";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { rupeesToPaise } from "@/lib/money";

function getIstTodayDate(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/**
 * GET /api/reports/memberships/export
 * Permission-gated (CSV_EXPORT) export of active/expired memberships and dues.
 */
export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request, "CSV_EXPORT");
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }

    const db = await getTenantDatabase(auth.context.tenantId);
    const students = (db.students || []).filter(
      (s) => !isSampleRecord(s) && Boolean(s.activeMembership)
    );

    const headers = [
      "StudentCode",
      "StudentName",
      "Phone",
      "Plan",
      "Shift",
      "Seat",
      "StartDate",
      "EndDate",
      "PassStatus",
      "TotalFeeINR",
      "PaidINR",
      "BalanceDueINR",
    ];

    const rows: CsvCellValue[][] = students.map((s) => {
      const m = s.activeMembership!;
      const feePaise = m.feePaise ?? rupeesToPaise(m.fee || 0);
      const paidPaise = m.paidAmountPaise ?? rupeesToPaise(m.paidAmount || 0);
      const duePaise = m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
      return [
        s.studentCode,
        s.fullName,
        s.phone,
        m.planName,
        m.shiftName,
        m.seatCode,
        m.startDate,
        m.endDate,
        m.status,
        (feePaise / 100).toFixed(2),
        (paidPaise / 100).toFixed(2),
        (duePaise / 100).toFixed(2),
      ];
    });

    return createCsvResponse(
      `studyspace-memberships-${getIstTodayDate()}.csv`,
      headers,
      rows
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to export memberships CSV.",
      },
      { status: 500 }
    );
  }
}
