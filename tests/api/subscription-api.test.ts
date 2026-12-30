import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  GET as subscriptionGetHandler,
  PATCH as subscriptionPatchHandler,
} from "@/app/api/subscription/route";
import { POST as seatsLayoutPostHandler } from "@/app/api/seats/layout/route";
import {
  SAAS_PLANS,
  computeCheckoutOrderBreakdown,
  computeSubscriptionPricing,
} from "@/lib/domain/subscription-plans";

describe("Tenant Subscription & Plans API (/api/subscription)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("computes integer-paise tax-inclusive pricing with 20% annual discount and extracted 18% GST accurately", () => {
    const monthly = computeSubscriptionPricing({
      tier: "PRO",
      billingCycle: "MONTHLY",
      addonIds: ["WHATSAPP_PACK"],
    });
    expect(monthly.planMonthlyEquivalentPaise).toBe(99900);
    expect(monthly.monthlyAddonsPaise).toBe(29900);
    // ₹999 + ₹299 = ₹1,298 inclusive of 18% GST => ₹1,100.00 taxable + ₹198.00 GST
    expect(monthly.cycleTotalWithGstPaise).toBe(129800);
    expect(monthly.cycleSubtotalPaise).toBe(110000);
    expect(monthly.gstPaise).toBe(19800);
    expect(monthly.cycleSubtotalPaise + monthly.gstPaise).toBe(
      monthly.cycleTotalWithGstPaise
    );

    const annual = computeSubscriptionPricing({
      tier: "PRO",
      billingCycle: "ANNUAL",
      addonIds: [],
    });
    expect(annual.planMonthlyEquivalentPaise).toBe(79900);
    expect(annual.annualSavingsPaise).toBe(240000);
    expect(annual.cycleTotalWithGstPaise).toBe(79900 * 12);
    expect(annual.cycleSubtotalPaise + annual.gstPaise).toBe(
      annual.cycleTotalWithGstPaise
    );
  });

  it("allows tenant reading of subscription state and restricts PATCH to SETTINGS_MODIFY roles", async () => {
    const readRes = await subscriptionGetHandler(
      new Request("http://localhost:3000/api/subscription", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "RECEPTIONIST" },
      })
    );
    expect(readRes.status).toBe(200);
    const readJson = (await readRes.json()) as {
      canManage: boolean;
      plans: Array<{ tier: string }>;
    };
    expect(readJson.canManage).toBe(false);
    expect(readJson.plans.length).toBe(3);

    const blockedPatch = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "RECEPTIONIST",
        },
        body: JSON.stringify({ action: "CHANGE_PLAN", planTier: "ENTERPRISE" }),
      })
    );
    expect(blockedPatch.status).toBe(403);
  });

  it("upgrades plan, blocks downgrade beyond active branch quota, toggles add-ons, validates GSTIN, and logs audit trail", async () => {
    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "OWNER",
    };

    // Upgrade to Scale (ENTERPRISE, Annual)
    const upgradeRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "CHANGE_PLAN",
          planTier: "ENTERPRISE",
          billingCycle: "ANNUAL",
        }),
      })
    );
    expect(upgradeRes.status).toBe(200);
    const upgradeJson = (await upgradeRes.json()) as {
      tenant: { subscriptionPlan: string };
      subscription: { billingCycle: string; invoices: unknown[] };
    };
    expect(upgradeJson.tenant.subscriptionPlan).toBe("ENTERPRISE");
    expect(upgradeJson.subscription.billingCycle).toBe("ANNUAL");
    expect(upgradeJson.subscription.invoices.length).toBeGreaterThanOrEqual(2);

    // Enable one-time migration add-on -> generates invoice
    const addonRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "TOGGLE_ADDON",
          addonId: "REGISTER_MIGRATION",
          enabled: true,
        }),
      })
    );
    expect(addonRes.status).toBe(200);
    const addonJson = (await addonRes.json()) as {
      subscription: { addons: string[]; invoices: Array<{ periodLabel: string }> };
    };
    expect(addonJson.subscription.addons).toContain("REGISTER_MIGRATION");
    expect(
      addonJson.subscription.invoices.some((i) =>
        i.periodLabel.includes("Assisted Register Migration")
      )
    ).toBe(true);

    // Invalid GSTIN rejected with 400
    const badGstRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "UPDATE_BILLING_PROFILE",
          legalName: "Apex Reading Rooms LLP",
          gstin: "BADGST",
          billingEmail: "accounts@apexstudy.com",
        }),
      })
    );
    expect(badGstRes.status).toBe(400);

    // Valid GSTIN saved cleanly
    const goodGstRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "UPDATE_BILLING_PROFILE",
          legalName: "Apex Reading Rooms LLP",
          gstin: "27AAACA1234A1Z5",
          billingEmail: "accounts@apexstudy.com",
        }),
      })
    );
    expect(goodGstRes.status).toBe(200);

    // Add 2nd active branch -> downgrading to BASIC (max 1 branch) blocked with 409
    const db = await getDatabase();
    const baseBranch = (db.branches ?? [])[0];
    db.branches = [
      ...(db.branches ?? []),
      {
        ...baseBranch,
        id: "branch-extra",
        tenantId: "tenant-apex",
        name: "North Wing",
        code: "NTH",
        receiptPrefix: "NTH",
        isDefault: false,
        isActive: true,
        createdAt: new Date().toISOString(),
      },
    ];
    await saveDatabase(db);

    const downgradeRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "CHANGE_PLAN", planTier: "BASIC" }),
      })
    );
    expect(downgradeRes.status).toBe(409);

    // Schedule cancel and then resume auto-renew
    const cancelRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "CANCEL_SUBSCRIPTION" }),
      })
    );
    expect(cancelRes.status).toBe(200);
    const cancelJson = (await cancelRes.json()) as {
      subscription: { cancelAtPeriodEnd: boolean; autoRenew: boolean };
    };
    expect(cancelJson.subscription.cancelAtPeriodEnd).toBe(true);
    expect(cancelJson.subscription.autoRenew).toBe(false);

    const resumeRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "RESUME_SUBSCRIPTION" }),
      })
    );
    expect(resumeRes.status).toBe(200);
    const resumeJson = (await resumeRes.json()) as {
      subscription: { cancelAtPeriodEnd: boolean; autoRenew: boolean };
    };
    expect(resumeJson.subscription.cancelAtPeriodEnd).toBe(false);
    expect(resumeJson.subscription.autoRenew).toBe(true);

    const dbAfter = await getDatabase();
    expect(
      (dbAfter.auditLogs ?? []).some(
        (a) =>
          a.action === "SETTINGS_UPDATE" &&
          a.details?.includes("Changed subscription plan from PRO to ENTERPRISE")
      )
    ).toBe(true);
  });

  it("enforces base plan seat limits (70/120/350) and extra seat expansion (min 10 seats at ₹10/seat/mo)", async () => {
    expect(SAAS_PLANS.find((p) => p.tier === "BASIC")?.maxSeats).toBe(70);
    expect(SAAS_PLANS.find((p) => p.tier === "PRO")?.maxSeats).toBe(120);
    expect(SAAS_PLANS.find((p) => p.tier === "ENTERPRISE")?.maxSeats).toBe(350);

    // Pricing check with 25 extra seats on Growth Monthly: ₹999 + 25*₹10 = ₹1,249 (124900 paise)
    const expandedMonthly = computeSubscriptionPricing({
      tier: "PRO",
      billingCycle: "MONTHLY",
      addonIds: [],
      extraSeats: 25,
    });
    expect(expandedMonthly.extraSeatsMonthlyPaise).toBe(25000);
    expect(expandedMonthly.cycleTotalWithGstPaise).toBe(124900);
    expect(expandedMonthly.cycleSubtotalPaise + expandedMonthly.gstPaise).toBe(124900);

    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "OWNER",
    };

    // Less than 10 extra seats (e.g. 5) rejected with 400
    const badExtraRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "SET_EXTRA_SEATS", extraSeats: 5 }),
      })
    );
    expect(badExtraRes.status).toBe(400);

    // Adding 20 extra seats on Growth (120 -> 140) succeeds and adds ₹200/mo invoice
    const addSeatsRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "SET_EXTRA_SEATS", extraSeats: 20 }),
      })
    );
    expect(addSeatsRes.status).toBe(200);
    const addSeatsJson = (await addSeatsRes.json()) as {
      usage: { baseMaxSeats: number; extraSeats: number; maxSeats: number };
      pricing: { extraSeatsMonthlyPaise: number; cycleTotalWithGstPaise: number };
      subscription: { invoices: Array<{ periodLabel: string; totalPaise: number }> };
    };
    expect(addSeatsJson.usage.baseMaxSeats).toBe(120);
    expect(addSeatsJson.usage.extraSeats).toBe(20);
    expect(addSeatsJson.usage.maxSeats).toBe(140);
    expect(addSeatsJson.pricing.extraSeatsMonthlyPaise).toBe(20000);
    expect(addSeatsJson.pricing.cycleTotalWithGstPaise).toBe(119900);
    expect(
      addSeatsJson.subscription.invoices.some(
        (inv) => inv.periodLabel.includes("+20 Extra Seats") && inv.totalPaise === 20000
      )
    ).toBe(true);

    // Seat layout API enforces combined 140-seat quota (141 blocked, 130 allowed)
    const db = await getDatabase();
    const branchId = (db.branches ?? []).find((b) => b.tenantId === "tenant-apex")?.id || "branch-main";
    // Clear existing active occupancy so blueprint replacement can run cleanly
    db.memberships = [];
    db.seats = [];
    await saveDatabase(db);

    const overQuotaLayout = await seatsLayoutPostHandler(
      new Request("http://localhost:3000/api/seats/layout", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId,
          numberingMode: "SEQUENTIAL",
          floors: [
            {
              floorNumber: 1,
              rooms: [
                {
                  name: "Main Hall",
                  zone: "AC_SILENT",
                  seatingType: "RESERVED",
                  sizingMode: "COUNT",
                  targetSeatCount: 141,
                },
              ],
            },
          ],
        }),
      })
    );
    expect(overQuotaLayout.status).toBe(402);

    const withinExpandedLayout = await seatsLayoutPostHandler(
      new Request("http://localhost:3000/api/seats/layout", {
        method: "POST",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "APPLY_BLUEPRINT",
          branchId,
          numberingMode: "SEQUENTIAL",
          floors: [
            {
              floorNumber: 1,
              rooms: [
                {
                  name: "Main Hall",
                  zone: "AC_SILENT",
                  seatingType: "RESERVED",
                  sizingMode: "COUNT",
                  targetSeatCount: 130,
                },
              ],
            },
          ],
        }),
      })
    );
    expect(withinExpandedLayout.status).toBe(201);

    // Shrinking extraSeats to 0 (limit 120) while 130 active seats exist is blocked with 409
    const shrinkBlockedRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({ action: "SET_EXTRA_SEATS", extraSeats: 0 }),
      })
    );
    expect(shrinkBlockedRes.status).toBe(409);
  });

  it("computes and persists quarterly billing cycle with 10% discount, 3-month multiplier, and extracted GST", async () => {
    const basicQ = computeSubscriptionPricing({
      tier: "BASIC",
      billingCycle: "QUARTERLY",
      addonIds: [],
    });
    const proQ = computeSubscriptionPricing({
      tier: "PRO",
      billingCycle: "QUARTERLY",
      addonIds: ["WHATSAPP_PACK"],
      extraSeats: 10,
    });
    const enterpriseQ = computeSubscriptionPricing({
      tier: "ENTERPRISE",
      billingCycle: "QUARTERLY",
      addonIds: [],
    });

    expect(basicQ.planMonthlyEquivalentPaise).toBe(44900);
    expect(basicQ.cycleTotalWithGstPaise).toBe(134700);
    expect(basicQ.quarterlySavingsPaise).toBe((49900 - 44900) * 3);

    // Growth Quarterly (₹899/mo) + WhatsApp (₹299/mo) + 10 Extra Seats (₹100/mo) = ₹1,298/mo * 3 = ₹3,894
    expect(proQ.planMonthlyEquivalentPaise).toBe(89900);
    expect(proQ.planCycleBasePaise).toBe(89900 * 3);
    expect(proQ.extraSeatsCycleBasePaise).toBe(10000 * 3);
    expect(proQ.cycleTotalWithGstPaise).toBe((89900 + 29900 + 10000) * 3);
    expect(proQ.cycleSubtotalPaise + proQ.gstPaise).toBe(
      proQ.cycleTotalWithGstPaise
    );

    expect(enterpriseQ.planMonthlyEquivalentPaise).toBe(179900);
    expect(enterpriseQ.cycleTotalWithGstPaise).toBe(179900 * 3);

    const checkoutQ = computeCheckoutOrderBreakdown({
      intent: "CHANGE_PLAN",
      targetTier: "PRO",
      targetCycle: "QUARTERLY",
      currentExtraSeats: 0,
      targetExtraSeats: 10,
      targetAddons: [],
    });
    expect(checkoutQ.totalPaise).toBe((89900 + 10000) * 3);
    expect(checkoutQ.subtotalPaise + checkoutQ.gstPaise).toBe(checkoutQ.totalPaise);
    expect(checkoutQ.periodLabel).toBe("Growth (Quarterly)");

    const ownerHeaders = {
      "Content-Type": "application/json",
      "x-tenant-id": "tenant-apex",
      "x-user-role": "OWNER",
    };

    const switchRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "SET_BILLING_CYCLE",
          billingCycle: "QUARTERLY",
        }),
      })
    );
    expect(switchRes.status).toBe(200);
    const switchJson = (await switchRes.json()) as {
      subscription: { billingCycle: string; renewalDateIso: string };
      pricing: { planMonthlyEquivalentPaise: number; cycleTotalWithGstPaise: number };
    };
    expect(switchJson.subscription.billingCycle).toBe("QUARTERLY");
    expect(switchJson.pricing.planMonthlyEquivalentPaise).toBe(89900);
    expect(switchJson.pricing.cycleTotalWithGstPaise).toBe(89900 * 3);

    const invalidCycleRes = await subscriptionPatchHandler(
      new Request("http://localhost:3000/api/subscription", {
        method: "PATCH",
        headers: ownerHeaders,
        body: JSON.stringify({
          action: "SET_BILLING_CYCLE",
          billingCycle: "WEEKLY",
        }),
      })
    );
    expect(invalidCycleRes.status).toBe(400);
  });
});
