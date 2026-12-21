import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { createCsvResponse, type CsvCellValue } from "@/lib/csv";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { rupeesToPaise } from "@/lib/money";
import type { StudentStatus } from "@/types";

const VALID_STATUSES: readonly StudentStatus[] = [
  "ACTIVE",
  "EXPIRING",
  "OVERDUE",
  "INACTIVE",
];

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
    const statusParam = url.searchParams.get("status")?.trim().toUpperCase() || undefined;

    if (statusParam && !VALID_STATUSES.includes(statusParam as StudentStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid student status "${statusParam}". Must be one of: ${VALID_STATUSES.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const db = await getTenantDatabase(context.tenantId);

    const filteredStudents = (db.students || []).filter((s) => {
      if (isSampleRecord(s)) return false;
      if (statusParam && s.status !== statusParam) return false;
      return true;
    });

    const headers = [
      "StudentCode",
      "FullName",
      "Phone",
      "Email",
      "Status",
      "JoinDate",
      "KycDocType",
      "PlanName",
      "ShiftName",
      "SeatCode",
      "BalanceDueINR",
      "DepositINR",
    ];

    const rows: CsvCellValue[][] = filteredStudents.map((s) => {
      const m = s.activeMembership;
      const balancePaise = m
        ? typeof m.balanceDuePaise === "number"
          ? m.balanceDuePaise
          : rupeesToPaise(m.balanceDue || 0)
        : 0;
      const depositPaise =
        typeof s.depositPaise === "number" ? s.depositPaise : rupeesToPaise(s.deposit || 0);

      return [
        s.studentCode,
        s.fullName,
        s.phone,
        s.email,
        s.status,
        s.joinDate,
        s.kycDocType || "Not Recorded",
        m?.planName || "None",
        m?.shiftName || "None",
        m?.seatCode || "None",
        (balancePaise / 100).toFixed(2),
        (depositPaise / 100).toFixed(2),
      ];
    });

    return createCsvResponse(
      `studyspace-students-${getIstTodayDate()}.csv`,
      headers,
      rows
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to export students CSV",
      },
      { status: 500 }
    );
  }
}
