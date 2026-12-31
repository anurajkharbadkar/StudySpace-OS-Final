export const SAAS_SAC_CODE = "998315";
export const LIBRARY_SAC_CODE = "998451";
export const DEFAULT_SUPPLIER_STATE_CODE = "27";

export const INDIAN_GST_STATE_CODES: Readonly<Record<string, string>> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra & Nagar Haveli and Daman & Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman & Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

export interface GstInvoiceBreakup {
  gstin?: string;
  sacCode: string;
  supplyType: "INTRA_STATE" | "INTER_STATE" | "EXEMPT";
  placeOfSupply: string;
  taxableValuePaise: number;
  nonTaxableDepositPaise: number;
  cgstRatePercent: number;
  sgstRatePercent: number;
  igstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  grossTotalPaise: number;
}

/**
 * Extracts and validates the 2-digit Indian state code prefix from a GSTIN or numeric code.
 */
export function extractGstStateCode(value?: string | null): string | null {
  const clean = (value || "").trim().toUpperCase();
  if (!clean) return null;
  const match = clean.match(/^(\d{2})/);
  if (!match) return null;
  return INDIAN_GST_STATE_CODES[match[1]] ? match[1] : null;
}

/**
 * Formats a human-readable Indian Place of Supply label (e.g. "27 - Maharashtra").
 */
export function formatPlaceOfSupply(stateCodeOrGstin?: string | null): string {
  const code = extractGstStateCode(stateCodeOrGstin);
  if (!code) return "Local / Walk-in";
  return `${code} - ${INDIAN_GST_STATE_CODES[code]}`;
}

/**
 * Computes integer-paise Rule 46 GST tax split (tax-inclusive by default in India):
 * - Intra-state supplies split into equal CGST (9%) + SGST (9%).
 * - Inter-state supplies charge IGST (18%) when supplier and recipient state codes differ.
 * - Refundable caution/security deposits are excluded from GST taxable value.
 */
export function computeGstBreakupPaise(params: {
  grossTotalPaise: number;
  gstin?: string;
  gstRatePercent?: number;
  depositPaise?: number;
  sacCode?: string;
  supplierStateCode?: string;
  recipientStateCode?: string;
  recipientGstin?: string;
}): GstInvoiceBreakup {
  const gross = Math.max(0, Math.round(params.grossTotalPaise));
  const nonTaxableDepositPaise = Math.min(
    gross,
    Math.max(0, Math.round(params.depositPaise ?? 0))
  );
  const taxableGrossPaise = gross - nonTaxableDepositPaise;
  const cleanGstin = params.gstin?.trim().toUpperCase() || undefined;
  const sacCode = params.sacCode || LIBRARY_SAC_CODE;
  const rate = cleanGstin ? (params.gstRatePercent ?? 18) : 0;

  const supplierCode =
    extractGstStateCode(params.supplierStateCode) ||
    extractGstStateCode(cleanGstin);
  const recipientCode =
    extractGstStateCode(params.recipientStateCode) ||
    extractGstStateCode(params.recipientGstin);
  const placeOfSupply = formatPlaceOfSupply(recipientCode || supplierCode);

  if (rate <= 0 || taxableGrossPaise <= 0) {
    return {
      ...(cleanGstin ? { gstin: cleanGstin } : {}),
      sacCode,
      supplyType: "EXEMPT",
      placeOfSupply,
      taxableValuePaise: taxableGrossPaise,
      nonTaxableDepositPaise,
      cgstRatePercent: 0,
      sgstRatePercent: 0,
      igstRatePercent: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalTaxPaise: 0,
      grossTotalPaise: gross,
    };
  }

  const taxableValuePaise = Math.round((taxableGrossPaise * 100) / (100 + rate));
  const totalTaxPaise = taxableGrossPaise - taxableValuePaise;
  const isInterState = Boolean(
    supplierCode && recipientCode && supplierCode !== recipientCode
  );

  if (isInterState) {
    return {
      ...(cleanGstin ? { gstin: cleanGstin } : {}),
      sacCode,
      supplyType: "INTER_STATE",
      placeOfSupply,
      taxableValuePaise,
      nonTaxableDepositPaise,
      cgstRatePercent: 0,
      sgstRatePercent: 0,
      igstRatePercent: rate,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: totalTaxPaise,
      totalTaxPaise,
      grossTotalPaise: gross,
    };
  }

  const cgstPaise = Math.floor(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;

  return {
    ...(cleanGstin ? { gstin: cleanGstin } : {}),
    sacCode,
    supplyType: "INTRA_STATE",
    placeOfSupply,
    taxableValuePaise,
    nonTaxableDepositPaise,
    cgstRatePercent: rate / 2,
    sgstRatePercent: rate / 2,
    igstRatePercent: 0,
    cgstPaise,
    sgstPaise,
    igstPaise: 0,
    totalTaxPaise,
    grossTotalPaise: gross,
  };
}

export interface SignedGstTaxRow {
  sacCode: string;
  supplyCategory: "TAXABLE_B2C" | "CREDIT_NOTE" | "EXEMPT_UNREGISTERED";
  placeOfSupply: string;
  grossPaise: number;
  taxableValuePaise: number;
  cgstRatePercent: number;
  sgstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  totalTaxPaise: number;
}

/**
 * Computes signed tax register figures for a payment or refund row so GSTR-1 CSV/XLSX
 * and Reports GST liability cards stay numerically identical.
 */
export function computeSignedTaxRegisterRow(params: {
  amountPaise: number;
  branchGstin?: string;
  transactionType?: string;
}): SignedGstTaxRow {
  const sign = params.amountPaise < 0 ? -1 : 1;
  const cleanGstin = params.branchGstin?.trim().toUpperCase() || undefined;
  const breakup = computeGstBreakupPaise({
    grossTotalPaise: Math.abs(Math.round(params.amountPaise)),
    gstin: cleanGstin,
    sacCode: LIBRARY_SAC_CODE,
  });

  const isRefund =
    params.amountPaise < 0 || params.transactionType === "REFUND";

  return {
    sacCode: breakup.sacCode,
    supplyCategory: !cleanGstin
      ? "EXEMPT_UNREGISTERED"
      : isRefund
      ? "CREDIT_NOTE"
      : "TAXABLE_B2C",
    placeOfSupply: breakup.placeOfSupply,
    grossPaise: sign * breakup.grossTotalPaise,
    taxableValuePaise: sign * breakup.taxableValuePaise,
    cgstRatePercent: breakup.cgstRatePercent,
    sgstRatePercent: breakup.sgstRatePercent,
    cgstPaise: sign * breakup.cgstPaise,
    sgstPaise: sign * breakup.sgstPaise,
    totalTaxPaise: sign * breakup.totalTaxPaise,
  };
}
