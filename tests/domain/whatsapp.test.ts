import { describe, it, expect } from "vitest";
import {
  normalizeWhatsAppPhone,
  buildWhatsAppUrl,
  formatReceiptWhatsAppMessage,
  buildReceiptWhatsAppLink,
  formatDuesReminderWhatsAppMessage,
  buildDuesReminderWhatsAppLink,
  formatOverstayAlertWhatsAppMessage,
  buildOverstayAlertWhatsAppLink,
} from "@/lib/whatsapp";

const FORBIDDEN_EMOJI_OR_GLYPH_REGEX =
  /[\p{Extended_Pictographic}\u2600-\u27BF•·✓⚠️✕→↔]/u;

describe("WhatsApp Deep-Link Utility (src/lib/whatsapp.ts)", () => {
  it("normalizes 10-digit, 0-prefixed, and international phone numbers", () => {
    expect(normalizeWhatsAppPhone("+91 98765 43210")).toBe("919876543210");
    expect(normalizeWhatsAppPhone("9876543210")).toBe("919876543210");
    expect(normalizeWhatsAppPhone("09876543210")).toBe("919876543210");
    expect(normalizeWhatsAppPhone("+44 7911 123456")).toBe("447911123456");

    expect(normalizeWhatsAppPhone("12345")).toBeNull();
    expect(normalizeWhatsAppPhone("")).toBeNull();
    expect(normalizeWhatsAppPhone("abc")).toBeNull();
  });

  it("URL-encodes special characters and returns null for invalid phones", () => {
    expect(buildWhatsAppUrl("123", "Hello")).toBeNull();

    const message = "Amount: ₹1,200.00 & 100% Paid + Receipt #1";
    const url = buildWhatsAppUrl("9876543210", message);
    expect(url).not.toBeNull();
    expect(url?.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    const decoded = new URL(url!).searchParams.get("text");
    expect(decoded).toBe(message);
  });

  it("builds Digital Receipt, Dues Reminder, and Overstay Alert links with strictly zero emojis or unicode glyphs", () => {
    const receiptMsg = formatReceiptWhatsAppMessage({
      studentName: "Arjun Kumar",
      libraryName: "Apex Study Library",
      receiptNo: "APX-2026-084",
      seatCode: "S-012",
      floor: 1,
      shiftName: "Morning Shift",
      shiftWindow: "06:00 AM - 02:00 PM",
      amountPaise: 120000,
      balanceDuePaise: 20000,
      validUntil: "2026-11-12",
      wifiDetails: "Apex_5G / study2026",
    });
    const receiptUrl = buildReceiptWhatsAppLink({
      phone: "+91 98765 43210",
      studentName: "Arjun Kumar",
      libraryName: "Apex Study Library",
      receiptNo: "APX-2026-084",
      seatCode: "S-012",
      floor: 1,
      shiftName: "Morning Shift",
      shiftWindow: "06:00 AM - 02:00 PM",
      amountPaise: 120000,
      balanceDuePaise: 20000,
      validUntil: "2026-11-12",
      wifiDetails: "Apex_5G / study2026",
    });

    expect(receiptUrl).not.toBeNull();
    expect(receiptMsg).toContain("APX-2026-084");
    expect(receiptMsg).toContain("S-012");
    expect(receiptMsg).toContain("₹1,200.00");
    expect(receiptMsg).toContain("₹200.00");
    expect(FORBIDDEN_EMOJI_OR_GLYPH_REGEX.test(receiptMsg)).toBe(false);

    const duesMsg = formatDuesReminderWhatsAppMessage({
      studentName: "Priya Sharma",
      libraryName: "Apex Study Library",
      seatCode: "S-014",
      shiftName: "Evening Shift",
      expiryDate: "2026-10-16",
      daysRemaining: 3,
      balanceDuePaise: 45000,
      upiId: "apexstudy@upi",
    });
    const duesUrl = buildDuesReminderWhatsAppLink({
      phone: "9876500001",
      studentName: "Priya Sharma",
      libraryName: "Apex Study Library",
      seatCode: "S-014",
      shiftName: "Evening Shift",
      expiryDate: "2026-10-16",
      daysRemaining: 3,
      balanceDuePaise: 45000,
      upiId: "apexstudy@upi",
    });

    expect(duesUrl).not.toBeNull();
    expect(duesMsg).toContain("Priya Sharma");
    expect(duesMsg).toContain("₹450.00");
    expect(duesMsg).toContain("apexstudy@upi");
    expect(FORBIDDEN_EMOJI_OR_GLYPH_REGEX.test(duesMsg)).toBe(false);

    const overstayMsg = formatOverstayAlertWhatsAppMessage({
      studentName: "Rohan Verma",
      libraryName: "Apex Study Library",
      shiftName: "Morning Shift",
      scheduledEndTime: "02:00 PM",
      seatCode: "S-003",
      overstayMinutes: 48,
    });
    const overstayUrl = buildOverstayAlertWhatsAppLink({
      phone: "9876500002",
      studentName: "Rohan Verma",
      libraryName: "Apex Study Library",
      shiftName: "Morning Shift",
      scheduledEndTime: "02:00 PM",
      seatCode: "S-003",
      overstayMinutes: 48,
    });

    expect(overstayUrl).not.toBeNull();
    expect(overstayMsg).toContain("Rohan Verma");
    expect(overstayMsg).toContain("S-003");
    expect(overstayMsg).toContain("02:00 PM");
    expect(overstayMsg).toContain("48 minute(s)");
    expect(FORBIDDEN_EMOJI_OR_GLYPH_REGEX.test(overstayMsg)).toBe(false);
  });
});
