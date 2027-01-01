import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  SESSION_COOKIE_NAME,
  hashPassword,
  signSessionToken,
} from "@/lib/auth/session";
import {
  GOOGLE_SIGNUP_CONTEXT_COOKIE,
  readGoogleSignupContextFromRequest,
} from "@/lib/auth/google-oauth";
import { buildStarterShiftsForPattern, STARTER_PLANS } from "@/lib/domain/starter-catalog";
import { createSampleBatchInDb } from "@/lib/domain/sample-data";
import {
  setOnboardingState,
  setTenantModules,
  setTenantSubscriptionState,
} from "@/lib/domain/tenant-meta";
import {
  createCashfreeOrder,
  getCashfreeConfig,
  resolveCashfreeAppOrigin,
} from "@/lib/domain/cashfree";
import {
  computeCheckoutOrderBreakdown,
  isModuleIncludedInSubscription,
  mapPlanInterestToTier,
  normalizeBillingCycle,
  normalizeExtraSeatsCount,
  normalizeRenewalDateIso,
  type BillingCycle,
  type TenantSubscriptionPaymentOrder,
} from "@/lib/domain/subscription-plans";
import {
  DEFAULT_TENANT_MODULES,
  NEW_WORKSPACE_STARTER_MODULES,
  type TenantModulesConfig,
  type ToggleableModuleKey,
} from "@/lib/domain/workspace-modules";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  allocateUniqueBranchSlug,
  allocateUniqueTenantCode,
  allocateUniqueTenantSlug,
} from "@/lib/domain/tenant-identifiers";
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
    shiftPattern?: string;
    customShiftText?: string;
    branchCount?: string;
    currentSystem?: string;
    planInterest?: string;
    billingCycle?: BillingCycle;
    extraSeats?: number;
    startWithSample?: boolean;
    modules?: Partial<TenantModulesConfig>;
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
  const shiftPattern =
    typeof body.shiftPattern === "string" ? body.shiftPattern.trim().slice(0, 32) : "NO_SHIFTS";
  const customShiftText =
    typeof body.customShiftText === "string" ? body.customShiftText.trim().slice(0, 120) : "";
  const branchCount =
    typeof body.branchCount === "string" ? body.branchCount.trim().slice(0, 32) : "1 Branch";
  const currentSystem =
    typeof body.currentSystem === "string" ? body.currentSystem.trim().slice(0, 48) : "Paper Register";
  const planInterest =
    typeof body.planInterest === "string" ? body.planInterest.trim() : "GROWTH_999";
  const billingCycle: BillingCycle = normalizeBillingCycle(
    body.billingCycle,
    "MONTHLY"
  );
  const selectedTier = mapPlanInterestToTier(planInterest);
  const rawExtraSeats =
    body.extraSeats === undefined || body.extraSeats === null
      ? 0
      : Number(body.extraSeats);
  const extraSeatsCheck = normalizeExtraSeatsCount(rawExtraSeats);
  if (!extraSeatsCheck.ok) {
    return NextResponse.json({ error: extraSeatsCheck.error }, { status: 400 });
  }
  const extraSeats = extraSeatsCheck.value;

  const cfConfig = getCashfreeConfig();
  if (!cfConfig.configured && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        success: false,
        code: "CASHFREE_NOT_CONFIGURED",
        error: "Cashfree payment gateway is not configured in production.",
      },
      { status: 503 }
    );
  }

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
  const googleSignup = readGoogleSignupContextFromRequest(request);
  const isGoogleVerifiedSignup = Boolean(
    googleSignup && hasValidEmail && googleSignup.email === rawEmail
  );

  if (password.length > 0 && password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }
  if (!isGoogleVerifiedSignup && password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "local";
  const rate = await checkDistributedRateLimit(`trial-signup:${clientIp}`, 5, 15 * 60 * 1000);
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

    const receiptPrefix = deriveReceiptPrefix(libraryName);
    const tenantSlug = allocateUniqueTenantSlug(
      db.tenants ?? [],
      libraryName,
      city
    );
    const tenantCode = allocateUniqueTenantCode(db.tenants ?? [], receiptPrefix);
    const suffix = crypto.randomBytes(2).toString("hex");
    let tenantId = `tenant-${tenantSlug.slice(0, 18)}-${suffix}`;
    const existingTenantIds = new Set((db.tenants ?? []).map((t) => t.id));
    while (existingTenantIds.has(tenantId)) {
      tenantId = `tenant-${tenantSlug.slice(0, 16)}-${crypto.randomBytes(3).toString("hex")}`;
    }
    const now = new Date();
    const todayIso = getTodayIstDateString();

    const newTenant: Tenant = {
      id: tenantId,
      name: libraryName,
      slug: tenantSlug,
      code: tenantCode,
      address: city,
      phone: rawPhone,
      email,
      status: "ACTIVE",
      subscriptionPlan: selectedTier,
      timezone: "Asia/Kolkata",
      receiptPrefix,
      createdAt: now.toISOString().slice(0, 10),
    };

    const mainBranchSlug = allocateUniqueBranchSlug({
      branches: db.branches ?? [],
      tenantSlug,
      branchNameOrCode: "main",
    });
    const mainBranchCode = `${tenantCode}-01`;

    const mainBranch: Branch = {
      id: `branch-${tenantId}-main`,
      tenantId,
      name: "Main Branch",
      code: mainBranchCode,
      slug: mainBranchSlug,
      publicStatus: "DRAFT",
      address: city,
      phone: rawPhone,
      openingHours: shiftPattern === "24X7" ? "24x7" : "06:00 AM - 11:00 PM",
      receiptPrefix,
      gracePeriodDays: 3,
      expiringWindowDays: 7,
      seatHoldMinutes: 10,
      isDefault: true,
      isActive: true,
      createdAt: now.toISOString(),
    };

    const starterShifts: Shift[] = buildStarterShiftsForPattern(shiftPattern).map((s) => ({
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

    // New libraries start with 0 seats so the owner builds their real floors/rooms via Map Builder
    const starterSeats: Seat[] = [];

    const ownerUser: User = {
      id: `usr-${tenantId}-owner`,
      email,
      ...(normalizedPhone ? { phone: normalizedPhone } : {}),
      fullName,
      role: "LIBRARY_OWNER",
      tenantId,
      defaultBranchId: mainBranch.id,
      branchAccessMode: "MULTI_BRANCH",
      passwordHash: hashPassword(
        password.length >= 8 ? password : crypto.randomBytes(32).toString("hex")
      ),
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
      id: `aud-signup-${Date.now()}-${suffix}`,
      tenantId,
      actorId: ownerUser.id,
      actorName: ownerUser.fullName,
      actorRole: "LIBRARY_OWNER",
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: tenantId,
      details: `Self-serve workspace created for ${libraryName} (${city}) — tier ${selectedTier} (${billingCycle})`,
      timestamp: now.toISOString(),
    };

    let cfOrderPayload:
      | {
          orderId: string;
          cfOrderId: string;
          paymentSessionId: string;
          totalPaise: number;
          orderRecord: TenantSubscriptionPaymentOrder;
        }
      | null = null;

    if (cfConfig.configured) {
      const breakdown = computeCheckoutOrderBreakdown({
        intent: "CHANGE_PLAN",
        targetTier: selectedTier,
        targetCycle: billingCycle,
        targetAddons: [],
        targetExtraSeats: extraSeats,
      });
      const orderId = `cfsub_${receiptPrefix.toLowerCase().replace(/[^a-z0-9]/g, "")}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const origin = resolveCashfreeAppOrigin(request);
      const returnUrl = `${origin}/subscription?order_id={order_id}&welcome=1`;
      const notifyUrl = origin.startsWith("https://")
        ? `${origin}/api/subscription/webhook`
        : undefined;

      const cfOrder = await createCashfreeOrder({
        orderId,
        amountPaise: breakdown.totalPaise,
        customerId: `${tenantId}_${ownerUser.id}`,
        customerName: fullName,
        customerEmail: email.includes("@") ? email : "billing@studyspace.in",
        customerPhone: rawPhone || normalizedPhone,
        returnUrl,
        notifyUrl,
        orderNote: `StudySpace — ${breakdown.periodLabel}`,
        orderTags: {
          tenantId,
          intent: "CHANGE_PLAN",
          targetTier: selectedTier,
          targetCycle: billingCycle,
          extraSeats: String(extraSeats),
        },
      });

      cfOrderPayload = {
        orderId: cfOrder.orderId,
        cfOrderId: cfOrder.cfOrderId,
        paymentSessionId: cfOrder.paymentSessionId,
        totalPaise: breakdown.totalPaise,
        orderRecord: {
          orderId: cfOrder.orderId,
          cfOrderId: cfOrder.cfOrderId,
          paymentSessionId: cfOrder.paymentSessionId,
          provider: "CASHFREE",
          mode: cfConfig.mode,
          intent: "CHANGE_PLAN",
          targetTier: selectedTier,
          targetCycle: billingCycle,
          targetAddons: [],
          targetExtraSeats: extraSeats,
          periodLabel: breakdown.periodLabel,
          subtotalPaise: breakdown.subtotalPaise,
          gstPaise: breakdown.gstPaise,
          totalPaise: breakdown.totalPaise,
          status: "PENDING",
          createdAt: now.toISOString(),
        },
      };
    }

    db.tenants = [newTenant, ...(db.tenants ?? [])];
    db.branches = [...(db.branches ?? []), mainBranch];
    setOnboardingState(db, tenantId, () => ({
      seatCountPreset: seatCount,
      shiftPattern,
      ...(customShiftText ? { customShiftText } : {}),
      branchCountPreset: branchCount,
      currentSystem,
      launchStepsConfirmed: {
        branchDetails: false,
        shiftsAndFees: false,
      },
      startedAt: now.toISOString(),
      updatedAt: now.toISOString(),
    }));
    const mergedSignupModules: TenantModulesConfig = {
      ...DEFAULT_TENANT_MODULES,
      leads: NEW_WORKSPACE_STARTER_MODULES.leads,
      financeControls: NEW_WORKSPACE_STARTER_MODULES.financeControls,
      expenses: NEW_WORKSPACE_STARTER_MODULES.expenses,
      ...(body.modules && typeof body.modules === "object" ? body.modules : {}),
      shifts:
        typeof body.modules?.shifts === "boolean"
          ? body.modules.shifts
          : shiftPattern !== "NO_SHIFTS",
    };
    for (const key of Object.keys(mergedSignupModules) as ToggleableModuleKey[]) {
      if (
        mergedSignupModules[key] &&
        !isModuleIncludedInSubscription({ key, tier: selectedTier, addons: [] }).included
      ) {
        mergedSignupModules[key] = false;
      }
    }
    setTenantModules(db, tenantId, mergedSignupModules);
    if (cfOrderPayload || extraSeats > 0) {
      setTenantSubscriptionState(db, tenantId, () => ({
        billingCycle,
        addons: [],
        extraSeats,
        autoRenew: true,
        requiresInitialPayment: Boolean(cfOrderPayload),
        renewalDateIso: normalizeRenewalDateIso(todayIso, billingCycle),
        billingProfile: {
          legalName: libraryName,
          gstin: "",
          billingEmail: email.includes("@") ? email : "",
        },
        invoices: [],
        pendingOrders: cfOrderPayload ? [cfOrderPayload.orderRecord] : [],
        updatedAt: now.toISOString(),
      }));
    }
    db.shifts = [...db.shifts, ...starterShifts];
    db.plans = [...db.plans, ...starterPlans];
    db.seats = [...db.seats, ...starterSeats];
    db.users = [ownerUser, ...users];
    db.leads = [trialLead, ...(db.leads ?? [])];
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    if (body.startWithSample === true) {
      createSampleBatchInDb({
        db,
        tenantId,
        branchId: mainBranch.id,
      });
    }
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
        requiresPayment: Boolean(cfOrderPayload),
        ...(cfOrderPayload
          ? {
              mode: cfConfig.mode,
              orderId: cfOrderPayload.orderId,
              cfOrderId: cfOrderPayload.cfOrderId,
              paymentSessionId: cfOrderPayload.paymentSessionId,
              totalPaise: cfOrderPayload.totalPaise,
            }
          : {}),
        tenantId,
        tenantSlug,
        tenantCode,
        receiptPrefix,
        redirectTo: cfOrderPayload ? "/subscription" : "/setup",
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
    if (isGoogleVerifiedSignup) {
      response.cookies.set(GOOGLE_SIGNUP_CONTEXT_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
    }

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
