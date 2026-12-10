import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { evaluateCouponDiscountPaise, type PromoCoupon } from "@/lib/domain/coupons";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getDatabase();
  const meta = getTenantExtensionMeta(db, auth.context.tenantId);
  return NextResponse.json({ success: true, coupons: meta.coupons || [] });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      action?: "CREATE" | "VALIDATE";
      code?: string;
      discountType?: "PERCENT" | "FLAT_PAISE";
      value?: number;
      maxUses?: number;
      expiresAt?: string;
      feePaise?: number;
    } | null;

    const code = (body?.code || "").trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ success: false, error: "Coupon code is required." }, { status: 400 });
    }

    const db = await getDatabase();
    const meta = getTenantExtensionMeta(db, sec.tenantId);

    if (body?.action === "VALIDATE") {
      const coupon = (meta.coupons || []).find((c) => c.code === code);
      const result = evaluateCouponDiscountPaise({
        coupon,
        feePaise: Math.max(0, Math.round(body.feePaise ?? 0)),
      });
      return NextResponse.json({ success: result.valid, ...result });
    }

    const coupon: PromoCoupon = {
      code,
      tenantId: sec.tenantId,
      discountType: body?.discountType === "FLAT_PAISE" ? "FLAT_PAISE" : "PERCENT",
      value: Math.max(1, Math.round(body?.value ?? 10)),
      maxUses: typeof body?.maxUses === "number" ? body.maxUses : undefined,
      usedCount: 0,
      expiresAt: body?.expiresAt || undefined,
      isActive: true,
    };

    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      coupons: [...(prev.coupons || []).filter((c) => c.code !== code), coupon],
    }));
    await saveDatabase(db);

    return NextResponse.json({ success: true, coupon }, { status: 201 });
  });
}
