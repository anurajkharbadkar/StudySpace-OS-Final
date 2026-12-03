import { NextResponse } from "next/server";
import { getTenantDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { paiseToRupees } from "@/lib/money";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { computeDuesAgeing } from "@/lib/domain/dues-ageing";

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

    const db = await getTenantDatabase(context.tenantId);

    let totalCashPaise = 0;
    let totalUpiPaise = 0;
    let totalCardPaise = 0;
    let totalBankTransferPaise = 0;
    let totalCollectionsPaise = 0;

    for (const payment of db.payments) {
      const amt = payment.amountPaise || 0;
      totalCollectionsPaise += amt;
      if (payment.method === "CASH") totalCashPaise += amt;
      else if (payment.method === "UPI") totalUpiPaise += amt;
      else if (payment.method === "CARD") totalCardPaise += amt;
      else if (payment.method === "BANK_TRANSFER") totalBankTransferPaise += amt;
    }

    let totalExpensesPaise = 0;
    const expensesByCategory: Record<string, number> = {};
    for (const exp of db.expenses || []) {
      const amt = exp.amountPaise || 0;
      totalExpensesPaise += amt;
      expensesByCategory[exp.category] = (expensesByCategory[exp.category] || 0) + amt;
    }

    const netOperatingBalancePaise = totalCollectionsPaise - totalExpensesPaise;

    const derivedSeats = db.seats.map((s) =>
      deriveSeatStatusForShift(s, db.students)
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
    const studentCsvRows = db.students
      .map((s) => {
        const m = s.activeMembership;
        return `"${s.studentCode}","${s.fullName}","${s.phone}","${s.email}","${s.status}","${s.joinDate}",${s.deposit || 0},"${m?.planName || "None"}","${m?.shiftName || "None"}","${m?.seatCode || "None"}",${m?.balanceDue || 0}`;
      })
      .join("\n");
    const studentCsv = studentCsvHeader + studentCsvRows;

    const paymentCsvHeader =
      "ReceiptNo,Date,StudentName,Phone,Amount,Method,RefId,PlanName,SeatCode,BalanceRemaining\n";
    const paymentCsvRows = db.payments
      .map((p) => {
        return `"${p.receiptNo}","${p.date}","${p.studentName}","${p.studentPhone}",${p.amount},"${p.method}","${p.refId || ""}","${p.planName}","${p.seatCode}",${p.balanceRemaining}`;
      })
      .join("\n");
    const paymentCsv = paymentCsvHeader + paymentCsvRows;

    const attendanceCsvHeader = "Date,Time,StudentName,Phone,SeatCode,Shift,Type\n";
    const attendanceCsvRows = (db.attendance || [])
      .map((a) => {
        return `"${a.date}","${a.timestamp}","${a.studentName}","${a.studentPhone}","${a.seatCode}","${a.shiftName}","${a.type}"`;
      })
      .join("\n");
    const attendanceCsv = attendanceCsvHeader + attendanceCsvRows;

    return NextResponse.json({
      success: true,
      tenantId: context.tenantId,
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
      duesAgeing: computeDuesAgeing(db.students),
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
