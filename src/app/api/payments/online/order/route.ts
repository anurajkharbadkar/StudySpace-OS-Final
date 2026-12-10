import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { createGatewayOrder } from "@/lib/domain/payment-gateway";
import { computeGstBreakupPaise } from "@/lib/domain/gst-invoice";
import { rupeesToPaise } from "@/lib/money";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  const body = (await request.json().catch(() => null)) as {
    studentId?: string;
    amountPaise?: number;
    amount?: number;
    receipt?: string;
  } | null;

  const amountPaise =
    typeof body?.amountPaise === "number"
      ? Math.round(body.amountPaise)
      : typeof body?.amount === "number"
      ? rupeesToPaise(body.amount)
      : 0;

  if (!body?.studentId || amountPaise <= 0) {
    return NextResponse.json(
      { success: false, error: "studentId and positive amountPaise are required." },
      { status: 400 }
    );
  }

  const db = await getDatabase();
  const branch =
    (db.branches || []).find((b) => b.tenantId === sec.tenantId && b.isDefault) ||
    (db.branches || []).find((b) => b.tenantId === sec.tenantId);

  const order = createGatewayOrder({
    tenantId: sec.tenantId,
    studentId: body.studentId,
    amountPaise,
    receipt: body.receipt || `ORD-${Date.now()}`,
  });
  const gstBreakup = computeGstBreakupPaise({
    grossTotalPaise: amountPaise,
    gstin: branch?.gstin,
  });

  return NextResponse.json({ success: true, order, gstBreakup }, { status: 201 });
}
