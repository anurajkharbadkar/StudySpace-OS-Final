import { describe, expect, it } from "vitest";
import {
  DEFAULT_SUPPLIER_STATE_CODE,
  LIBRARY_SAC_CODE,
  SAAS_SAC_CODE,
  computeGstBreakupPaise,
  computeSignedTaxRegisterRow,
  extractGstStateCode,
  formatPlaceOfSupply,
} from "@/lib/domain/gst-invoice";
import { GET as taxExportGetHandler } from "@/app/api/reports/tax/export/route";

describe("Indian GST & Rule 46 Tax Calculations", () => {
  it("extracts GST state codes and formats Place of Supply", () => {
    expect(extractGstStateCode("27AAACA1234A1Z5")).toBe("27");
    expect(extractGstStateCode("07BBBBB1111B1Z2")).toBe("07");
    expect(extractGstStateCode("99INVALID")).toBeNull();
    expect(formatPlaceOfSupply("27AAACA1234A1Z5")).toBe("27 - Maharashtra");
    expect(formatPlaceOfSupply("")).toBe("Local / Walk-in");
  });

  it("splits intra-state 18% inclusive amounts cleanly in integer paise", () => {
    const res = computeGstBreakupPaise({
      grossTotalPaise: 118000,
      gstin: "27AAACA1234A1Z5",
      sacCode: LIBRARY_SAC_CODE,
    });
    expect(res.supplyType).toBe("INTRA_STATE");
    expect(res.sacCode).toBe("998451");
    expect(res.taxableValuePaise).toBe(100000);
    expect(res.cgstRatePercent).toBe(9);
    expect(res.sgstRatePercent).toBe(9);
    expect(res.cgstPaise).toBe(9000);
    expect(res.sgstPaise).toBe(9000);
    expect(res.igstPaise).toBe(0);
    expect(res.totalTaxPaise).toBe(18000);
    expect(res.taxableValuePaise + res.totalTaxPaise).toBe(118000);
  });

  it("applies 18% IGST for inter-state SaaS supplies", () => {
    const res = computeGstBreakupPaise({
      grossTotalPaise: 99900,
      gstin: "STUDYSPACE_SAAS",
      sacCode: SAAS_SAC_CODE,
      supplierStateCode: DEFAULT_SUPPLIER_STATE_CODE,
      recipientGstin: "07AAACA1234A1Z5",
    });
    expect(res.supplyType).toBe("INTER_STATE");
    expect(res.placeOfSupply).toBe("07 - Delhi");
    expect(res.cgstPaise).toBe(0);
    expect(res.sgstPaise).toBe(0);
    expect(res.igstRatePercent).toBe(18);
    expect(res.igstPaise).toBe(res.totalTaxPaise);
    expect(res.taxableValuePaise + res.igstPaise).toBe(99900);
  });

  it("excludes refundable security deposit from taxable base", () => {
    // Fee ₹1,180 (taxable ₹1,000 + GST ₹180) + Deposit ₹500 (non-taxable) = ₹1,680 total
    const res = computeGstBreakupPaise({
      grossTotalPaise: 168000,
      depositPaise: 50000,
      gstin: "27AAACA1234A1Z5",
      sacCode: LIBRARY_SAC_CODE,
    });
    expect(res.nonTaxableDepositPaise).toBe(50000);
    expect(res.taxableValuePaise).toBe(100000);
    expect(res.totalTaxPaise).toBe(18000);
    expect(
      res.taxableValuePaise + res.totalTaxPaise + res.nonTaxableDepositPaise
    ).toBe(168000);
  });

  it("treats unregistered branches without GSTIN as exempt (0% GST)", () => {
    const res = computeGstBreakupPaise({
      grossTotalPaise: 120000,
      gstin: "",
    });
    expect(res.supplyType).toBe("EXEMPT");
    expect(res.totalTaxPaise).toBe(0);
    expect(res.taxableValuePaise).toBe(120000);
  });

  it("marks refunds as signed CREDIT_NOTE entries in GST register rows", () => {
    const row = computeSignedTaxRegisterRow({
      amountPaise: -118000,
      branchGstin: "27AAACA1234A1Z5",
      transactionType: "REFUND",
    });
    expect(row.supplyCategory).toBe("CREDIT_NOTE");
    expect(row.grossPaise).toBe(-118000);
    expect(row.taxableValuePaise).toBe(-100000);
    expect(row.cgstPaise).toBe(-9000);
    expect(row.sgstPaise).toBe(-9000);
  });

  it("exports CA tax register CSV with RBAC enforcement", async () => {
    const denied = await taxExportGetHandler(
      new Request("http://localhost:3000/api/reports/tax/export", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "STAFF" },
      })
    );
    expect(denied.status).toBe(403);

    const ok = await taxExportGetHandler(
      new Request("http://localhost:3000/api/reports/tax/export", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(ok.status).toBe(200);
    const csv = await ok.text();
    expect(csv).toContain("ReceiptNo,Date,SupplyCategory,SacCode,PlaceOfSupply");
  });
});
