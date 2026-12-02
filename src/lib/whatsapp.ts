import { formatPaise } from "@/lib/money";

export interface ReceiptWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName?: string;
  receiptNo: string;
  seatCode: string;
  floor?: number | string;
  shiftName: string;
  shiftWindow?: string;
  amountPaise: number;
  balanceDuePaise?: number;
  validUntil?: string;
  wifiDetails?: string;
}

export interface DuesReminderWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName?: string;
  shiftName?: string;
  seatCode?: string;
  expiryDate?: string;
  daysRemaining?: number;
  balanceDuePaise?: number;
  upiId?: string;
}

export interface OverstayAlertWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName?: string;
  shiftName: string;
  scheduledEndTime: string;
  seatCode: string;
  overstayMinutes: number;
}

/**
 * Normalizes a phone number to international E.164 digits without '+' for wa.me links.
 * Defaults 10-digit Indian mobile numbers (and 11-digit 0-prefixed numbers) to country code 91.
 */
export function normalizeWhatsAppPhone(phone: string): string | null {
  if (typeof phone !== "string") {
    return null;
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length >= 11 && digits.length <= 15 && !digits.startsWith("0")) {
    return digits;
  }

  return null;
}

/**
 * Builds an encoded `https://wa.me/<digits>?text=...` URL or returns `null` for invalid phones.
 */
export function buildWhatsAppUrl(phone: string, message: string): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) {
    return null;
  }

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Formats a clean, formal Digital Payment Receipt WhatsApp message (strictly zero emojis/glyphs).
 */
export function formatReceiptWhatsAppMessage(
  params: Omit<ReceiptWhatsAppParams, "phone">
): string {
  const library = params.libraryName?.trim() || "StudySpace Library";
  const floorPart =
    params.floor !== undefined && params.floor !== ""
      ? ` (Floor ${params.floor})`
      : "";
  const windowPart = params.shiftWindow?.trim()
    ? ` (${params.shiftWindow.trim()})`
    : "";

  const lines: string[] = [
    `Hello ${params.studentName},`,
    `Thank you for your payment at ${library}.`,
    `Receipt: ${params.receiptNo}`,
    `Seat: ${params.seatCode}${floorPart} | Shift: ${params.shiftName}${windowPart}`,
    `Amount Paid: ${formatPaise(params.amountPaise)} | Balance Due: ${formatPaise(params.balanceDuePaise ?? 0)}`,
  ];

  if (params.validUntil?.trim()) {
    lines.push(`Valid Until: ${params.validUntil.trim()}`);
  }
  if (params.wifiDetails?.trim()) {
    lines.push(`Wi-Fi: ${params.wifiDetails.trim()}`);
  }

  return lines.join("\n");
}

export function buildReceiptWhatsAppLink(
  params: ReceiptWhatsAppParams
): string | null {
  return buildWhatsAppUrl(params.phone, formatReceiptWhatsAppMessage(params));
}

/**
 * Formats a clean, formal Dues Recovery / Renewal Reminder WhatsApp message (strictly zero emojis/glyphs).
 */
export function formatDuesReminderWhatsAppMessage(
  params: Omit<DuesReminderWhatsAppParams, "phone">
): string {
  const library = params.libraryName?.trim() || "StudySpace Library";
  const balanceDuePaise = params.balanceDuePaise ?? 0;

  const lines: string[] = [
    `Hello ${params.studentName},`,
    `This is a reminder from ${library} regarding your membership account.`,
  ];

  const slotParts: string[] = [];
  if (params.seatCode?.trim()) {
    slotParts.push(`Seat: ${params.seatCode.trim()}`);
  }
  if (params.shiftName?.trim()) {
    slotParts.push(`Shift: ${params.shiftName.trim()}`);
  }
  if (slotParts.length > 0) {
    lines.push(slotParts.join(" | "));
  }

  if (balanceDuePaise > 0) {
    lines.push(`Pending Balance Due: ${formatPaise(balanceDuePaise)}`);
  }

  if (params.expiryDate?.trim()) {
    const daysText =
      typeof params.daysRemaining === "number"
        ? ` (${params.daysRemaining} day(s) remaining)`
        : "";
    lines.push(`Membership Expiry: ${params.expiryDate.trim()}${daysText}`);
  }

  if (params.upiId?.trim()) {
    lines.push(`Pay via UPI ID: ${params.upiId.trim()}`);
  }

  lines.push("Please contact the front desk or complete payment at your earliest convenience.");

  return lines.join("\n");
}

export function buildDuesReminderWhatsAppLink(
  params: DuesReminderWhatsAppParams
): string | null {
  return buildWhatsAppUrl(params.phone, formatDuesReminderWhatsAppMessage(params));
}

/**
 * Formats a clean, formal Shift Overstay Alert WhatsApp message (strictly zero emojis/glyphs).
 */
export function formatOverstayAlertWhatsAppMessage(
  params: Omit<OverstayAlertWhatsAppParams, "phone">
): string {
  const library = params.libraryName?.trim() || "StudySpace Library";
  const minutes = Math.max(0, Math.round(params.overstayMinutes));

  const lines: string[] = [
    `Hello ${params.studentName},`,
    `This is a shift notice from ${library}.`,
    `Your ${params.shiftName} at Seat ${params.seatCode} ended at ${params.scheduledEndTime} (${minutes} minute(s) overstay).`,
    "Please check out at the front desk and vacate the seat so incoming shift students can be accommodated.",
  ];

  return lines.join("\n");
}

export function buildOverstayAlertWhatsAppLink(
  params: OverstayAlertWhatsAppParams
): string | null {
  return buildWhatsAppUrl(params.phone, formatOverstayAlertWhatsAppMessage(params));
}
