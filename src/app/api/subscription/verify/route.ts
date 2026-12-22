import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { fetchCashfreeOrderStatus, getCashfreeConfig } from "@/lib/domain/cashfree";
import {
  buildSubscriptionResponse,
  resolveTenantSubscriptionState,
  saveTenantSubscriptionState,
  settleSubscriptionOrderInDb,
} from "@/lib/domain/subscription-billing";
import { getTodayIstDateString } from "@/lib/domain/formatters";

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  let body: { orderId?: string } | null = null;
  try {
    body = (await request.json()) as { orderId?: string };
  } catch {
    body = null;
  }

  const orderId = String(body?.orderId || "").trim();
  if (!orderId) {
    return NextResponse.json(
      { success: false, error: "orderId is required." },
      { status: 400 }
    );
  }

  const cfConfig = getCashfreeConfig();
  if (!cfConfig.configured) {
    return NextResponse.json(
      {
        success: false,
        code: "CASHFREE_NOT_CONFIGURED",
        error: "Cashfree API credentials are not configured.",
      },
      { status: 503 }
    );
  }

  return withRouteMutex(async () => {
    try {
      const db = await getDatabase();
      const tenants = db.tenants ?? [];
      const tenantIdx = tenants.findIndex((t) => t.id === sec.tenantId);
      if (tenantIdx === -1) {
        return NextResponse.json(
          { success: false, error: "Tenant workspace not found." },
          { status: 404 }
        );
      }

      const tenant = tenants[tenantIdx];
      const todayIso = getTodayIstDateString();
      const state = resolveTenantSubscriptionState(db, tenant, todayIso);
      const localOrder = (state.pendingOrders ?? []).find(
        (o) => o.orderId === orderId || (o.cfOrderId && o.cfOrderId === orderId)
      );
      if (!localOrder) {
        return NextResponse.json(
          { success: false, error: "Subscription order not found in this workspace." },
          { status: 404 }
        );
      }

      if (localOrder.status === "PAID") {
        return NextResponse.json(
          {
            ...buildSubscriptionResponse({ db, tenant, canManage: true }),
            settled: true,
            message: "Payment already verified and plan active.",
          },
          { status: 200 }
        );
      }

      const cfStatus = await fetchCashfreeOrderStatus(localOrder.orderId);
      const upperStatus = (cfStatus.orderStatus || "").toUpperCase();

      if (upperStatus === "PAID") {
        const res = settleSubscriptionOrderInDb({
          db,
          tenantIndex: tenantIdx,
          orderId: localOrder.orderId,
          paidAmountPaise: cfStatus.orderAmountPaise,
          paymentRef: cfStatus.paymentRef || localOrder.orderId,
          actorId: sec.userId,
          actorName: sec.userName,
          actorRole: sec.role,
          sourceLabel: "checkout verification",
        });
        if (!res.ok) {
          return NextResponse.json(
            { success: false, error: res.error },
            { status: res.statusCode }
          );
        }
        await saveDatabase(db);
        return NextResponse.json(
          {
            ...buildSubscriptionResponse({
              db,
              tenant: res.tenant,
              canManage: true,
            }),
            settled: true,
            message: res.message,
          },
          { status: 200 }
        );
      }

      if (upperStatus === "EXPIRED" || upperStatus === "TERMINATED") {
        const updatedOrders = (state.pendingOrders ?? []).map((o) =>
          o.orderId === localOrder.orderId
            ? {
                ...o,
                status:
                  upperStatus === "EXPIRED"
                    ? ("EXPIRED" as const)
                    : ("FAILED" as const),
              }
            : o
        );
        saveTenantSubscriptionState(db, tenant.id, {
          ...state,
          pendingOrders: updatedOrders,
          updatedAt: new Date().toISOString(),
        });
        await saveDatabase(db);
        return NextResponse.json(
          {
            success: false,
            settled: false,
            status: upperStatus,
            error: `Cashfree order ${upperStatus.toLowerCase()}. Please start checkout again.`,
          },
          { status: 400 }
        );
      }

      return NextResponse.json(
        {
          ...buildSubscriptionResponse({ db, tenant, canManage: true }),
          settled: false,
          status: upperStatus || "ACTIVE",
          message: "Payment is still awaiting confirmation from Cashfree.",
        },
        { status: 200 }
      );
    } catch (err) {
      console.error("POST /api/subscription/verify error:", err);
      return NextResponse.json(
        {
          success: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not verify Cashfree payment status.",
        },
        { status: 500 }
      );
    }
  });
}
