import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkRateLimit } from "@/lib/domain/rate-limit";
import {
  SESSION_COOKIE_NAME,
  hashPassword,
  signSessionToken,
} from "@/lib/auth/session";
import { STARTER_PLANS, STARTER_SHIFTS } from "@/lib/domain/starter-catalog";
import type {
  AuditLog,
  Branch,
  LeadRequest,
  MembershipPlan,
  Seat,
  Shift,
  Tenant,
  User,
} from "@/types";

function deriveReceiptPrefix(libraryName: string): string {
  const letters = libraryName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .trim();
  const words = letters.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    return `${words[0][0]}${words[1][0]}${words[2][0]}`.slice(0, 4);
  }
  const compact = letters.replace(/\s+/g, "");
  return (compact.slice(0, 3) || "LIB").padEnd(3, "X");
}

export async function POST(request: Request) {
  let body: {
    fullName?: string;
    libraryName?: string;
    city?: string;
    email?: string;
    phone?: string;
    password?: string;
    seatCount?: string;
    planInterest?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const libraryName =
    typeof body.libraryName === "string" ? body.libraryName.trim() : "";
  const city = typeof body.city === "string" ? body.city.trim() : "";
  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const normalizedPhone = rawPhone.replace(/\D/g, "");
  const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail);
  const hasValidPhone = normalizedPhone.length >= 10 && normalizedPhone.length <= 15;
  const email = hasValidEmail ? rawEmail : hasValidPhone ? normalizedPhone : "";
  const password = typeof body.password === "string" ? body.password : "";
  const seatCount = typeof body.seatCount === "string" ? body.seatCount.trim() : "1-50";
  const planInterest =
    typeof body.planInterest === "string" ? body.planInterest.trim() : "DEMO";

  if (fullName.length < 2 || fullName.length > 80) {
    return NextResponse.json(
      { error: "Full name must be between 2 and 80 characters." },
      { status: 400 }
    );
  }
  if (libraryName.length < 2 || libraryName.length > 100) {
    return NextResponse.json(
      { error: "Library name must be between 2 and 100 characters." },
      { status: 400 }
    );
  }
  if (city.length < 2 || city.length > 60) {
    return NextResponse.json(
      { error: "Please enter your city." },
      { status: 400 }
    );
  }
  if (!hasValidEmail && !hasValidPhone) {
    return NextResponse.json(
      { error: "Please enter a valid mobile number or email address." },
      { status: 400 }
    );
  }
  if (rawEmail && !hasValidEmail) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }
  if (rawPhone && !hasValidPhone) {
    return NextResponse.json(
      { error: "Please enter a valid 10-digit mobile number." },
      { status: 400 }
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const rate = checkRateLimit(`trial-signup:${clientIp}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many sign-up attempts. Please try again in ${rate.retryAfterSeconds}s.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  try {
    return await withRouteMutex(async () => {
    const db = await getDatabase();
    const users = db.users ?? [];
    if (
      users.some(
        (u) =>
          u.email.toLowerCase() === email ||
          (hasValidPhone &&
            ((u.phone && u.phone.replace(/\D/g, "") === normalizedPhone) ||
              u.email.replace(/\D/g, "") === normalizedPhone))
      )
    ) {
      return NextResponse.json(
        { error: "An account with this email or mobile number already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    const slug = libraryName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 18) || "library";
    const suffix = Math.random().toString(36).slice(2, 6);
    const tenantId = `tenant-${slug}-${suffix}`;
    const receiptPrefix = deriveReceiptPrefix(libraryName);
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 14 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const newTenant: Tenant = {
      id: tenantId,
      name: libraryName,
      code: receiptPrefix,
      address: city,
      phone: rawPhone,
      email,
      status: "ACTIVE",
      subscriptionPlan: "PRO",
      timezone: "Asia/Kolkata",
      receiptPrefix,
      trialEndsAt,
      createdAt: now.toISOString().slice(0, 10),
    };

    const mainBranch: Branch = {
      id: `branch-${tenantId}-main`,
      tenantId,
      name: "Main Branch",
      code: "MAIN",
      address: city,
      phone: rawPhone,
      openingHours: "06:00 AM - 11:00 PM",
      receiptPrefix,
      gracePeriodDays: 3,
      expiringWindowDays: 7,
      seatHoldMinutes: 10,
      isDefault: true,
      isActive: true,
      createdAt: now.toISOString(),
    };

    const starterShifts: Shift[] = STARTER_SHIFTS.map((s) => ({
      ...s,
      id: `${s.id}-${suffix}`,
      tenantId,
      branchId: mainBranch.id,
    }));

    const starterPlans: MembershipPlan[] = STARTER_PLANS.map((p) => ({
      ...p,
      id: `${p.id}-${suffix}`,
      tenantId,
      branchId: mainBranch.id,
    }));

    const starterSeats: Seat[] = Array.from({ length: 20 }, (_, i) => {
      const num = i + 1;
      const row = Math.floor(i / 5);
      const col = i % 5;
      return {
        id: `seat-${tenantId}-${num}`,
        tenantId,
        branchId: mainBranch.id,
        seatCode: `S-${String(num).padStart(3, "0")}`,
        floor: 1,
        zone: num <= 10 ? "AC_SILENT" : "NON_AC",
        type: "DEDICATED",
        status: "AVAILABLE",
        gridRow: row,
        gridCol: col,
        isActive: true,
      };
    });

    const ownerUser: User = {
      id: `usr-${tenantId}-owner`,
      email,
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
      fullName,
      role: "LIBRARY_OWNER",
      tenantId,
      defaultBranchId: mainBranch.id,
      branchAccessMode: "MULTI_BRANCH",
      passwordHash: hashPassword(password),
      tokenVersion: 0,
      status: "ACTIVE",
    };

    const trialLead: LeadRequest = {
      id: `LD-${Date.now().toString(36).toUpperCase()}`,
      type: "TRIAL_SIGNUP",
      status: "CONVERTED",
      fullName,
      libraryName,
      city,
      phone: normalizedPhone,
      email,
      seatCount,
      planInterest,
      tenantId,
      createdAt: now.toISOString(),
    };

    const auditEntry: AuditLog = {
      id: `aud-trial-${Date.now()}-${suffix}`,
      tenantId,
      actorId: ownerUser.id,
      actorName: ownerUser.fullName,
      actorRole: "LIBRARY_OWNER",
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: tenantId,
      details: `Self-serve 14-day free trial provisioned for ${libraryName} (${city})`,
      timestamp: now.toISOString(),
    };

    db.tenants = [newTenant, ...(db.tenants ?? [])];
    db.branches = [...(db.branches ?? []), mainBranch];
    db.shifts = [...db.shifts, ...starterShifts];
    db.plans = [...db.plans, ...starterPlans];
    db.seats = [...db.seats, ...starterSeats];
    db.users = [ownerUser, ...users];
    db.leads = [trialLead, ...(db.leads ?? [])];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    const token = signSessionToken({
      userId: ownerUser.id,
      tenantId,
      role: "LIBRARY_OWNER",
      userName: ownerUser.fullName,
      tokenVersion: 0,
      defaultBranchId: mainBranch.id,
      branchAccessMode: "MULTI_BRANCH",
    });

    const response = NextResponse.json(
      {
        success: true,
        tenantId,
        receiptPrefix,
        trialEndsAt,
        redirectTo: "/dashboard",
      },
      { status: 201 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

      return response;
    });
  } catch (err) {
    console.error("[api/auth/signup-trial] Unexpected error:", err);
    return NextResponse.json(
      {
        error:
          "Unable to provision workspace due to a server or database error. Please try again shortly.",
      },
      { status: 503 }
    );
  }
}
