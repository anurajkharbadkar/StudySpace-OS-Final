import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { createCsvResponse, type CsvCellValue } from "@/lib/csv";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { rupeesToPaise } from "@/lib/money";
import type { PaymentMethod } from "@/types";

const VALID_METHODS: readonly PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];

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
    const auth = await authorizeRequest(request);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

    if (!contextHasPermission(context, "REPORTS_FINANCIAL_VIEW")) {
      return NextResponse.json(
        {
          success: false,
          error: "Forbidden: Financial report export requires Owner or Manager permissions.",
        },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const startDate = url.searchParams.get("startDate")?.trim() || undefined;
    const endDate = url.searchParams.get("endDate")?.trim() || undefined;
    const methodParam = url.searchParams.get("method")?.trim().toUpperCase() || undefined;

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
    if (methodParam && !VALID_METHODS.includes(methodParam as PaymentMethod)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid payment method "${methodParam}". Must be one of: ${VALID_METHODS.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const db = await getTenantDatabase(context.tenantId);

    const filteredPayments = (db.payments || []).filter((p) => {
      if (isSampleRecord(p) || isSampleRecord(p.studentId)) return false;
      const txnDate = typeof p.date === "string" ? p.date.slice(0, 10) : "";
      if (startDate && txnDate < startDate) return false;
      if (endDate && txnDate > endDate) return false;
      if (methodParam && p.method !== methodParam) return false;
      return true;
    });

    const headers = [
      "ReceiptNo",
      "Date",
      "StudentName",
      "StudentPhone",
      "TransactionType",
      "AmountINR",
      "Method",
      "RefId",
      "PlanName",
      "SeatCode",
      "BalanceRemainingINR",
      "Notes",
    ];

    const rows: CsvCellValue[][] = filteredPayments.map((p) => {
      const amtPaise =
        typeof p.amountPaise === "number" ? p.amountPaise : rupeesToPaise(p.amount || 0);
      const balPaise =
        typeof p.balanceRemainingPaise === "number"
          ? p.balanceRemainingPaise
          : rupeesToPaise(p.balanceRemaining || 0);
      const txnType =
        p.transactionType || (amtPaise < 0 ? "REFUND" : "ADMISSION");

      return [
        p.receiptNo,
        p.date,
        p.studentName,
        p.studentPhone,
        txnType,
        (amtPaise / 100).toFixed(2),
        p.method,
        p.refId || "",
        p.planName,
        p.seatCode,
        (balPaise / 100).toFixed(2),
        p.notes || "",
      ];
    });

    return createCsvResponse(
      `studyspace-payments-${getIstTodayDate()}.csv`,
      headers,
      rows
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to export payments CSV",
      },
      { status: 500 }
    );
  }
}
