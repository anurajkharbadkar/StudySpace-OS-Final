import { NextResponse } from "next/server";
import { getDatabase, getTenantDatabase } from "@/lib/db";
import { validateStudentSessionInDb } from "@/lib/student-auth";

export async function GET(request: Request) {
  const fullDb = await getDatabase();
  const auth = validateStudentSessionInDb(request, fullDb);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 25));
  const offset = Math.max(0, Number(searchParams.get("offset")) || 0);

  const db = await getTenantDatabase(auth.cookiePayload.tenantId);
  const sorted = (db.payments || [])
    .filter((p) => p.studentId === auth.student!.id)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const orders = (db.paymentOrders || [])
    .filter((o) => o.studentId === auth.student!.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 10);

  const branch =
    (db.branches || []).find((b) => b.id === auth.student!.branchId) ||
    (db.branches || []).find((b) => b.isDefault) ||
    db.branches?.[0];

  return NextResponse.json({
    success: true,
    total: sorted.length,
    payments: sorted.slice(offset, offset + limit),
    orders,
    gstin: branch?.gstin || "",
  });
}
