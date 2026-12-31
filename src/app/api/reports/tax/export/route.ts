import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest, contextHasPermission } from "@/lib/auth";
import { createCsvResponse, type CsvCellValue } from "@/lib/csv";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { computeSignedTaxRegisterRow } from "@/lib/domain/gst-invoice";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { rupeesToPaise } from "@/lib/money";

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

function paiseToDecimalInr(paise: number): string {
  return (paise / 100).toFixed(2);
}

/**
 * Exports a CA-ready GST / GSTR-1 tax register CSV for all payments and refunds
 * matching optional date range (`startDate`, `endDate`) and `branchId` filters.
 */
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
          error: "Forbidden: Tax register export requires Owner or Manager permissions.",
        },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const startDate = url.searchParams.get("startDate")?.trim() || undefined;
    const endDate = url.searchParams.get("endDate")?.trim() || undefined;
    const branchId = url.searchParams.get("branchId")?.trim() || undefined;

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

    const db = await getTenantDatabase(context.tenantId, { readonly: true });
    const studentById = new Map((db.students || []).map((s) => [s.id, s]));
    const branchById = new Map((db.branches || []).map((b) => [b.id, b]));
    const defaultBranch = (db.branches || []).find((b) => b.isDefault) || db.branches?.[0];

    const filteredPayments = (db.payments || []).filter((p) => {
      if (isSampleRecord(p) || isSampleRecord(p.studentId)) return false;
      const student = studentById.get(p.studentId);
      if (branchId && student?.branchId && student.branchId !== branchId) return false;
      const txnDate = typeof p.date === "string" ? p.date.slice(0, 10) : "";
      if (startDate && txnDate < startDate) return false;
      if (endDate && txnDate > endDate) return false;
      return true;
    });

    const headers = [
      "ReceiptNo",
      "Date",
      "SupplyCategory",
      "SacCode",
      "PlaceOfSupply",
      "MemberName",
      "TransactionType",
      "GrossINR",
      "TaxableValueINR",
      "CgstRatePercent",
      "CgstINR",
      "SgstRatePercent",
      "SgstINR",
      "TotalTaxINR",
      "PaymentMode",
      "BranchGstin",
    ];

    const rows: CsvCellValue[][] = filteredPayments.map((p) => {
      const student = studentById.get(p.studentId);
      const branch =
        (student?.branchId ? branchById.get(student.branchId) : undefined) ||
        defaultBranch;
      const branchGstin = branch?.gstin?.trim().toUpperCase() || "";
      const amtPaise =
        typeof p.amountPaise === "number" ? p.amountPaise : rupeesToPaise(p.amount || 0);
      const txnType = p.transactionType || (amtPaise < 0 ? "REFUND" : "ADMISSION");
      const tax = computeSignedTaxRegisterRow({
        amountPaise: amtPaise,
        branchGstin,
        transactionType: txnType,
      });

      return [
        p.receiptNo,
        p.date,
        tax.supplyCategory,
        tax.sacCode,
        tax.placeOfSupply,
        p.studentName,
        txnType,
        paiseToDecimalInr(tax.grossPaise),
        paiseToDecimalInr(tax.taxableValuePaise),
        tax.cgstRatePercent,
        paiseToDecimalInr(tax.cgstPaise),
        tax.sgstRatePercent,
        paiseToDecimalInr(tax.sgstPaise),
        paiseToDecimalInr(tax.totalTaxPaise),
        p.method,
        branchGstin,
      ];
    });

    const dateStamp = getIstTodayDate();
    return createCsvResponse(`studyspace-gst-register-${dateStamp}.csv`, headers, rows);
  } catch (err: unknown) {
    console.error("Failed to export GST tax register CSV:", err);
    return NextResponse.json(
      { success: false, error: "Internal Server Error: Unable to export GST tax register" },
      { status: 500 }
    );
  }
}
