import { NextResponse } from "next/server";
import crypto from "crypto";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { authorizeRequest } from "@/lib/auth";
import { getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { normalizeIndianPhone } from "@/lib/student-auth";

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const db = await getDatabase();
  const meta = getTenantExtensionMeta(db, auth.context.tenantId);
  return NextResponse.json({ success: true, referrals: meta.referrals || [] });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      referrerStudentId?: string;
      referredPhone?: string;
      rewardPaise?: number;
    } | null;

    const phone = normalizeIndianPhone(body?.referredPhone || "");
    if (!body?.referrerStudentId || phone.length !== 10) {
      return NextResponse.json(
        { success: false, error: "referrerStudentId and valid 10-digit referredPhone required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const referral = {
      id: `ref-${Date.now()}-${crypto.randomUUID().slice(0, 5)}`,
      referrerStudentId: body.referrerStudentId,
      referredPhone: phone,
      rewardPaise: Math.max(0, Math.round(body.rewardPaise ?? 10000)), // default ₹100
      status: "PENDING" as const,
      createdAt: new Date().toISOString(),
    };

    setTenantExtensionMeta(db, sec.tenantId, (prev) => ({
      ...prev,
      referrals: [referral, ...(prev.referrals || [])],
    }));
    await saveDatabase(db);
    return NextResponse.json({ success: true, referral }, { status: 201 });
  });
}
