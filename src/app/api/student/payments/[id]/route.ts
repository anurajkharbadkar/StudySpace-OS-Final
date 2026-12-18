import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { validateStudentSessionInDb } from "@/lib/student-auth";
import type { StudentRequest } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const order = (db.paymentOrders || []).find(
    (o) =>
      o.id === decodeURIComponent(id).trim() &&
      o.tenantId === auth.cookiePayload!.tenantId &&
      o.studentId === auth.student!.id
  );
  if (!order) {
    return NextResponse.json({ success: false, error: "Payment order not found." }, { status: 404 });
  }

  return NextResponse.json({ success: true, order });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const orderId = decodeURIComponent(id).trim();

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    if (auth.isGuardian && auth.guardianLink && !auth.guardianLink.canPay) {
      return NextResponse.json(
        { success: false, error: "Guardian account has view-only permission." },
        { status: 403 }
      );
    }

    const order = (db.paymentOrders || []).find(
      (o) =>
        o.id === orderId &&
        o.tenantId === auth.cookiePayload!.tenantId &&
        o.studentId === auth.student!.id
    );
    if (!order) {
      return NextResponse.json({ success: false, error: "Payment order not found." }, { status: 404 });
    }

    if (order.status === "PAID") {
      return NextResponse.json({
        success: true,
        order,
        idempotentReplay: true,
        message: "Payment already confirmed.",
      });
    }

    const body = (await request.json().catch(() => null)) as { utrNumber?: string } | null;

    if (order.gatewayProvider === "UPI_DIRECT") {
      const cleanUtr = body?.utrNumber?.trim().toUpperCase() || "";
      if (!/^[A-Z0-9]{6,32}$/.test(cleanUtr)) {
        return NextResponse.json(
          { success: false, error: "Enter a valid 6+ character UPI UTR / reference number." },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      order.utrSubmitted = cleanUtr;
      order.status = "PENDING";
      order.updatedAt = nowIso;

      // Record in StudentRequest queue so reception can verify and reconcile UTR cleanly
      const verifyReq: StudentRequest = {
        id: `sreq-utr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenantId: order.tenantId,
        branchId: auth.student.branchId,
        studentId: auth.student.id,
        studentCode: auth.student.studentCode,
        studentName: auth.student.fullName,
        type: "RENEW",
        status: "SENT",
        title: `Verify UPI Payment (${cleanUtr})`,
        payload: {
          orderId: order.id,
          utrNumber: cleanUtr,
          amountPaise: order.amountPaise,
          kind: order.kind,
        },
        comments: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.studentRequests = [verifyReq, ...(db.studentRequests || [])].slice(0, 500);
      await saveDatabase(db);

      return NextResponse.json({
        success: true,
        order,
        message: "UTR submitted! The library desk will verify and issue your receipt shortly.",
      });
    }

    if (order.gatewayProvider === "SANDBOX") {
      const settled = await settlePaymentOrderInDb({
        db,
        tenantId: order.tenantId,
        order,
        gatewayRef: `SBX-${order.gatewayOrderId}`,
        method: "UPI",
        actorId: auth.student.id,
        actorName: `${auth.student.fullName} (Student App)`,
        actorRole: "FRONT_DESK_OPERATOR",
        notes: "Sandbox instant payment verified",
      });

      if (!settled.ok) {
        return NextResponse.json(
          { success: false, error: settled.error || "Settlement failed." },
          { status: settled.statusCode }
        );
      }

      await saveDatabase(db);
      return NextResponse.json({
        success: true,
        order: settled.order,
        payment: settled.payment,
        message: "Payment successful! Receipt saved to your portal.",
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: "Waiting for gateway webhook confirmation.",
      },
      { status: 409 }
    );
  });
}
