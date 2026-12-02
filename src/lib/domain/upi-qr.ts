import { renderQrSvg } from "@/lib/domain/qr-svg";

export interface UpiPaymentQrInput {
  upiId: string;
  payeeName: string;
  amountRupees: number;
  transactionNote?: string;
  receiptRef?: string;
}

export function buildUpiDeepLink(input: UpiPaymentQrInput): string {
  const pa = input.upiId.trim();
  const pn = input.payeeName.trim();
  const am = Math.max(1, Math.round(input.amountRupees)).toFixed(2);
  const tn = (input.transactionNote || "Study Library Fee").trim();
  const params = new URLSearchParams({
    pa,
    pn,
    am,
    cu: "INR",
    tn,
  });
  if (input.receiptRef?.trim()) {
    params.set("tr", input.receiptRef.trim());
  }
  return `upi://pay?${params.toString()}`;
}

export async function generateUpiQrSvg(input: UpiPaymentQrInput): Promise<{
  upiLink: string;
  svg: string;
}> {
  const upiLink = buildUpiDeepLink(input);
  const svg = await renderQrSvg(upiLink);
  return { upiLink, svg };
}
