import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { getStudentAppSettings, getTenantExtensionMeta, setTenantExtensionMeta } from "@/lib/domain/tenant-meta";
import { normalizeIndianPhone, validateStudentSessionInDb } from "@/lib/student-auth";
import type { StudentLead } from "@/types";

export async function GET(request: Request) {
  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return NextResponse.json(
      { success: false, error: auth.error || "Unauthorized" },
      { status: auth.statusCode }
    );
  }

  const tenantId = auth.cookiePayload.tenantId;
  const student = auth.student;
  const settings = getStudentAppSettings(db, tenantId);
  const effectiveFeatures = {
    ...settings.features,
    ...(student.studentAppFeaturesOverride || {}),
  };

  if (!effectiveFeatures.referrals) {
    return NextResponse.json(
      { success: false, error: "Referral program is disabled by your library." },
      { status: 403 }
    );
  }

  const branch =
    (db.branches || []).find((b) => b.id === student.branchId) ||
    (db.branches || []).find((b) => b.isDefault && b.tenantId === tenantId) ||
    (db.branches || []).find((b) => b.tenantId === tenantId);

  const ext = getTenantExtensionMeta(db, tenantId);
  const list = (ext.referrals || [])
    .filter((r) => r.referrerStudentId === student.id)
    .map((r) => ({
      id: r.id,
      maskedPhone: r.referredPhone.length >= 4 ? `******${r.referredPhone.slice(-4)}` : "******",
      rewardPaise: r.rewardPaise,
      status: r.status,
      createdAt: r.createdAt,
    }));

  const branchCode = branch?.code || "APX";
  const sharePath = `/join/${encodeURIComponent(branchCode)}?ref=${encodeURIComponent(student.studentCode)}`;

  return NextResponse.json({
    success: true,
    referralCode: student.studentCode,
    sharePath,
    referrals: list,
  });
}

export async function POST(request: Request) {
  return withRouteMutex(async () => {
    const db = await getDatabase();
    const auth = validateStudentSessionInDb(request, db);
    if (!auth.valid || !auth.cookiePayload || !auth.student) {
      return NextResponse.json(
        { success: false, error: auth.error || "Unauthorized" },
        { status: auth.statusCode }
      );
    }

    const tenantId = auth.cookiePayload.tenantId;
    const student = auth.student;
    const settings = getStudentAppSettings(db, tenantId);
    const effectiveFeatures = {
      ...settings.features,
      ...(student.studentAppFeaturesOverride || {}),
    };

    if (!effectiveFeatures.referrals) {
      return NextResponse.json(
        { success: false, error: "Referral program is disabled by your library." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      friendName?: string;
      friendPhone?: string;
    } | null;

    const friendName = (body?.friendName || "").trim();
    const cleanPhone = normalizeIndianPhone(body?.friendPhone || "");
    if (!friendName || !/^\d{10}$/.test(cleanPhone)) {
      return NextResponse.json(
        { success: false, error: "Enter friend's name and a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    if (cleanPhone === normalizeIndianPhone(student.phone)) {
      return NextResponse.json(
        { success: false, error: "You cannot refer your own phone number." },
        { status: 400 }
      );
    }

    const ext = getTenantExtensionMeta(db, tenantId);
    if ((ext.referrals || []).some((r) => r.referredPhone === cleanPhone)) {
      return NextResponse.json(
        { success: false, error: "This friend has already been referred." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const referralId = `ref-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    setTenantExtensionMeta(db, tenantId, (prev) => ({
      ...prev,
      referrals: [
        {
          id: referralId,
          referrerStudentId: student.id,
          referredPhone: cleanPhone,
          rewardPaise: 0,
          status: "PENDING",
          createdAt: nowIso,
        },
        ...(prev.referrals || []),
      ],
    }));

    // Create Lead in Staff Leads module if phone is not already an active lead
    const alreadyLead = (db.studentLeads || []).some(
      (l) => l.tenantId === tenantId && l.phone === cleanPhone
    );
    if (!alreadyLead) {
      const lead: StudentLead = {
        id: `lead-ref-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        tenantId,
        branchId: student.branchId,
        leadCode: `LD-${Date.now().toString().slice(-4)}`,
        fullName: friendName.slice(0, 80),
        phone: cleanPhone,
        stage: "NEW",
        outcome: "OPEN",
        source: "Referral",
        referrerStudentId: student.id,
        priority: "WARM",
        score: 65,
        notes: `Referred via Student App by ${student.fullName} (${student.studentCode})`,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.studentLeads = [lead, ...(db.studentLeads || [])];
    }

    await saveDatabase(db);
    return NextResponse.json(
      {
        success: true,
        referralId,
        message: "Referral sent! You will see reward credit here after they join.",
      },
      { status: 201 }
    );
  });
}
