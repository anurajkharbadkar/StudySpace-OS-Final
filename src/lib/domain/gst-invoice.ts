export interface GstInvoiceBreakup {
  gstin?: string;
  taxableValuePaise: number;
  cgstRatePercent: number;
  sgstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  totalTaxPaise: number;
  grossTotalPaise: number;
}

/**
 * Computes integer-paise GST tax split (tax-inclusive by default for Indian study libraries).
 * Standard 18% GST = 9% CGST + 9% SGST.
 */
export function computeGstBreakupPaise(params: {
  grossTotalPaise: number;
  gstin?: string;
  gstRatePercent?: number;
}): GstInvoiceBreakup {
  const gross = Math.max(0, Math.round(params.grossTotalPaise));
  const rate = params.gstin ? (params.gstRatePercent ?? 18) : 0;

  if (rate <= 0) {
    return {
      ...(params.gstin ? { gstin: params.gstin } : {}),
      taxableValuePaise: gross,
      cgstRatePercent: 0,
      sgstRatePercent: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      totalTaxPaise: 0,
      grossTotalPaise: gross,
    };
  }

  const taxableValuePaise = Math.round((gross * 100) / (100 + rate));
  const totalTaxPaise = gross - taxableValuePaise;
  const cgstPaise = Math.floor(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;

  return {
    gstin: params.gstin,
    taxableValuePaise,
    cgstRatePercent: rate / 2,
    sgstRatePercent: rate / 2,
    cgstPaise,
    sgstPaise,
    totalTaxPaise,
    grossTotalPaise: gross,
  };
}
