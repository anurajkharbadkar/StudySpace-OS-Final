import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  GET as subscriptionGetHandler,
  PATCH as subscriptionPatchHandler,
} from "@/app/api/subscription/route";
import { computeSubscriptionPricing } from "@/lib/domain/subscription-plans";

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
});
