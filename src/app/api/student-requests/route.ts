import { NextResponse } from "next/server";
import { appendAuditLog, getDatabase, getTenantDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { transitionStudentRequestInDb } from "@/lib/domain/student-requests";
import { settlePaymentOrderInDb } from "@/lib/domain/student-payments";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { requireModuleEnabled } from "@/lib/domain/module-guard";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "STUDENT_APP_VIEW");
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status")?.trim();

  const db = await getTenantDatabase(sec.tenantId);
  const modBlocked = requireModuleEnabled(db, sec.tenantId, "studentApp");
  if (modBlocked) return modBlocked;
  const settings = getStudentAppSettings(db, sec.tenantId);
  const slaMs = Math.max(1, settings.requestSlaHours || 24) * 3600_000;
  const nowMs = Date.now();

  const requests = (db.studentRequests || [])
    .filter((r) => !statusFilter || statusFilter === "ALL" || r.status === statusFilter)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((r) => ({
      ...r,
      slaOverdue:
        (r.status === "SENT" || r.status === "SEEN") &&
        nowMs - Date.parse(r.createdAt) > slaMs,
    }));

  return NextResponse.json({ success: true, requests });
}

export async function PATCH(request: Request) {
  return withRouteMutex(async () => {
    const auth = await authorizeRequest(request, "STUDENT_REQUEST_DECIDE");
    if (!auth.authorized) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }
    const sec = auth.context;

    const body = (await request.json().catch(() => null)) as {
      requestId?: string;
      action?: "MARK_SEEN" | "APPROVE" | "DECLINE" | "MARK_DONE" | "COMMENT";
      reason?: string;
      commentText?: string;
    } | null;

    if (!body?.requestId || !body.action) {
      return NextResponse.json(
        { success: false, error: "requestId and action are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const target = (db.studentRequests || []).find(
      (r) => r.id === body.requestId && r.tenantId === sec.tenantId
    );
    if (!target) {
      return NextResponse.json({ success: false, error: "Request not found." }, { status: 404 });
    }

    // Enforce Front-Desk limits per ST-R05 / Section 8.3 Permission table
    if (body.action === "APPROVE" && sec.canonicalRole === "FRONT_DESK_OPERATOR") {
      const settings = getStudentAppSettings(db, sec.tenantId);
      if (target.type === "REFUND") {
        const reqAmt = Number(target.payload.amountPaise || 0);
        if (reqAmt > (settings.approvalRules.frontDeskMaxRefundPaise ?? 0)) {
          return NextResponse.json(
            {
              success: false,
              error: "Refund requests above the front-desk threshold require a Manager or Owner.",
            },
            { status: 403 }
          );
        }
      }
    }

    const res = transitionStudentRequestInDb({
      db,
      tenantId: sec.tenantId,
      requestId: body.requestId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorType: "STAFF",
      action: body.action,
      reason: body.reason,
      commentText: body.commentText,
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: res.error }, { status: res.statusCode });
    }

    // If this was a UPI_DIRECT UTR verification request and staff approved it, settle the linked PaymentOrder
    if (
      body.action === "APPROVE" &&
      target.type === "RENEW" &&
      typeof target.payload?.orderId === "string"
    ) {
      const ord = (db.paymentOrders || []).find(
        (o) => o.id === target.payload.orderId && o.tenantId === sec.tenantId
      );
      if (ord && ord.status !== "PAID") {
        await settlePaymentOrderInDb({
          db,
          tenantId: sec.tenantId,
          order: ord,
          gatewayRef: String(target.payload.utrNumber || ord.utrSubmitted || ord.gatewayOrderId),
          method: "UPI",
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          notes: `UPI UTR ${String(target.payload.utrNumber || ord.utrSubmitted || "")} verified by ${sec.userName}`,
        });
      }
    }

    appendAuditLog(db, {
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "STUDENT_REQUEST_UPDATE",
      entityType: "STUDENT",
      entityId: target.studentId,
      details: `Staff executed ${body.action} on student request ${target.id} (${target.type})`,
    });

    await saveDatabase(db);
    return NextResponse.json({ success: true, request: res.request });
  });
}
