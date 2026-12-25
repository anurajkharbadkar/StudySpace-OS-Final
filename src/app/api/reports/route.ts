import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { paiseToRupees } from "@/lib/money";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";
import { isSampleRecord } from "@/lib/domain/sample-data";

export async function GET(request: Request) {
  try {
    const auth = await authorizeRequest(request, [
      "REPORTS_FINANCIAL_VIEW",
      "CSV_EXPORT",
    ]);
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

    const db = await getTenantDatabase(context.tenantId, { readonly: true });

    const url = new URL(request.url);
    const fromParam = url.searchParams.get("from")?.trim() || "";
    const toParam = url.searchParams.get("to")?.trim() || "";
    const branchIdParam = url.searchParams.get("branchId")?.trim() || "";
    const planIdParam = url.searchParams.get("planId")?.trim() || "";
    const monthParam = url.searchParams.get("month")?.trim() || "";

    const effectiveFrom = fromParam || (monthParam ? `${monthParam}-01` : "");
    const effectiveTo = toParam || (monthParam ? `${monthParam}-31` : "");

    const filteredStudents = db.students.filter((s) => {
      if (isSampleRecord(s)) return false;
      if (branchIdParam && s.branchId !== branchIdParam) return false;
      if (planIdParam && s.activeMembership?.planId !== planIdParam) return false;
      return true;
    });
    const allowedStudentIds =
      branchIdParam || planIdParam ? new Set(filteredStudents.map((s) => s.id)) : null;

    const filteredPayments = db.payments.filter((p) => {
      if (isSampleRecord(p) || isSampleRecord(p.studentId)) return false;
      if (allowedStudentIds && !allowedStudentIds.has(p.studentId)) return false;
      const pDate = (p.date || "").slice(0, 10);
      if (effectiveFrom && pDate < effectiveFrom) return false;
      if (effectiveTo && pDate > effectiveTo) return false;
      return true;
    });

    const filteredExpenses = (db.expenses || []).filter((exp) => {
      if (branchIdParam && (exp as { branchId?: string }).branchId && (exp as { branchId?: string }).branchId !== branchIdParam) {
        return false;
      }
      const eDate = (exp.date || "").slice(0, 10);
      if (effectiveFrom && eDate < effectiveFrom) return false;
      if (effectiveTo && eDate > effectiveTo) return false;
      return true;
    });

    const filteredSeats = branchIdParam
      ? db.seats.filter((s) => s.branchId === branchIdParam)
      : db.seats;

    const filteredAttendance = (db.attendance || []).filter((a) => {
      if (isSampleRecord(a) || isSampleRecord(a.studentId)) return false;
      if (allowedStudentIds && !allowedStudentIds.has(a.studentId)) return false;
      if (effectiveFrom && a.date < effectiveFrom) return false;
      if (effectiveTo && a.date > effectiveTo) return false;
      return true;
    });

    let totalCashPaise = 0;
    let totalUpiPaise = 0;
    let totalCardPaise = 0;
    let totalBankTransferPaise = 0;
    let totalCollectionsPaise = 0;

    const monthlyMap = new Map<
      string,
      { month: string; collectionsPaise: number; expensesPaise: number }
    >();

    for (const payment of filteredPayments) {
      const amt = payment.amountPaise || 0;
      totalCollectionsPaise += amt;
      if (payment.method === "CASH") totalCashPaise += amt;
      else if (payment.method === "UPI") totalUpiPaise += amt;
      else if (payment.method === "CARD") totalCardPaise += amt;
      else if (payment.method === "BANK_TRANSFER") totalBankTransferPaise += amt;

      const monthKey = (payment.date || "").slice(0, 7) || "unknown";
      const entry = monthlyMap.get(monthKey) || {
        month: monthKey,
        collectionsPaise: 0,
        expensesPaise: 0,
      };
      entry.collectionsPaise += amt;
      monthlyMap.set(monthKey, entry);
    }

    let totalExpensesPaise = 0;
    const expensesByCategory: Record<string, number> = {};
    for (const exp of filteredExpenses) {
      const amt = exp.amountPaise || 0;
      totalExpensesPaise += amt;
      expensesByCategory[exp.category] = (expensesByCategory[exp.category] || 0) + amt;

      const monthKey = (exp.date || "").slice(0, 7) || "unknown";
      const entry = monthlyMap.get(monthKey) || {
        month: monthKey,
        collectionsPaise: 0,
        expensesPaise: 0,
      };
      entry.expensesPaise += amt;
      monthlyMap.set(monthKey, entry);
    }

    const monthlyPnL = Array.from(monthlyMap.values())
      .sort((a, b) => b.month.localeCompare(a.month))
      .map((m) => ({
        ...m,
        netOperatingPaise: m.collectionsPaise - m.expensesPaise,
      }));

    const netOperatingBalancePaise = totalCollectionsPaise - totalExpensesPaise;

    const derivedSeats = filteredSeats.map((s) =>
      deriveSeatStatusForShift(s, filteredStudents)
    );
    const totalSeats = derivedSeats.length;
    const occupiedSeats = derivedSeats.filter(
      (s) => s.status === "OCCUPIED" || s.status === "EXPIRING"
    ).length;
    const availableSeats = derivedSeats.filter((s) => s.status === "AVAILABLE").length;
    const blockedSeats = derivedSeats.filter((s) => s.status === "BLOCKED").length;
    const occupancyRate = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

    const studentCsvHeader =
      "StudentCode,FullName,Phone,Email,Status,JoinDate,Deposit,Plan,Shift,SeatCode,BalanceDue\n";
    const studentCsvRows = filteredStudents
      .map((s) => {
        const m = s.activeMembership;
        return `"${s.studentCode}","${s.fullName}","${s.phone}","${s.email}","${s.status}","${s.joinDate}",${s.deposit || 0},"${m?.planName || "None"}","${m?.shiftName || "None"}","${m?.seatCode || "None"}",${m?.balanceDue || 0}`;
      })
      .join("\n");
    const studentCsv = studentCsvHeader + studentCsvRows;

    const paymentCsvHeader =
      "ReceiptNo,Date,StudentName,Phone,Amount,Method,RefId,PlanName,SeatCode,BalanceRemaining\n";
    const paymentCsvRows = filteredPayments
      .map((p) => {
        return `"${p.receiptNo}","${p.date}","${p.studentName}","${p.studentPhone}",${p.amount},"${p.method}","${p.refId || ""}","${p.planName}","${p.seatCode}",${p.balanceRemaining}`;
      })
      .join("\n");
    const paymentCsv = paymentCsvHeader + paymentCsvRows;

    const attendanceCsvHeader = "Date,Time,StudentName,Phone,SeatCode,Shift,Type\n";
    const attendanceCsvRows = filteredAttendance
      .map((a) => {
        return `"${a.date}","${a.timestamp}","${a.studentName}","${a.studentPhone}","${a.seatCode}","${a.shiftName}","${a.type}"`;
      })
      .join("\n");
    const attendanceCsv = attendanceCsvHeader + attendanceCsvRows;

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
      filters: {
        from: effectiveFrom || null,
        to: effectiveTo || null,
        branchId: branchIdParam || null,
        planId: planIdParam || null,
      },
      metrics: {
        totalSeats,
        occupiedSeats,
        availableSeats,
        blockedSeats,
        occupancyRate,
        totalCollections: paiseToRupees(totalCollectionsPaise),
        totalCollectionsPaise,
        totalCash: paiseToRupees(totalCashPaise),
        totalCashPaise,
        totalUpi: paiseToRupees(totalUpiPaise),
        totalUpiPaise,
        totalCard: paiseToRupees(totalCardPaise),
        totalBankTransfer: paiseToRupees(totalBankTransferPaise),
        totalExpenses: paiseToRupees(totalExpensesPaise),
        totalExpensesPaise,
        netOperatingBalance: paiseToRupees(netOperatingBalancePaise),
        netOperatingBalancePaise,
        expensesByCategory,
      },
      monthlyPnL,
      duesAgeing: computeDuesAgeing(filteredStudents),
      csvExports: {
        students: studentCsv,
        payments: paymentCsv,
        attendance: attendanceCsv,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Failed to generate reports",
      },
      { status: 500 }
    );
  }
}
