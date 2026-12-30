import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { PublicBranchShowcaseClient } from "@/components/public/PublicBranchShowcaseClient";
import type { PublicBranchShowcase } from "@/lib/domain/public-branch";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/b/apx-01",
  useSearchParams: () => new URLSearchParams("source=qr_poster"),
}));

const MOCK_SHOWCASE: PublicBranchShowcase = {
  libraryName: "Apex Study Library",
  tenantCode: "APX",
  tenantVerified: true,
  checkDate: "2026-12-18",
  isOpenNow: true,
  otpLiveReady: true,
  branch: {
    id: "branch-1",
    code: "APX-01",
    slug: "apx-01",
    name: "Main Branch",
    publicStatus: "PUBLISHED",
    selfAdmissionMode: "ONLINE_PAYMENT",
    availabilityDisplay: "BANDS",
    pendingAdmissionHours: 24,
    publicBio: "Quiet Civil Lines reading hall near University Circle.",
    address: "Plot 42, Civil Lines, Pune",
    phone: "9876500001",
    whatsappNumber: "9876500001",
    mapUrl: "https://maps.google.com/?q=Apex",
    openingHours: "06:00 AM - 11:00 PM",
    gstin: "27ABCDE1234F1Z5",
    seatHoldMinutes: 10,
    gracePeriodDays: 3,
    refundPolicy: "100% deposit refund with 7-day notice.",
    availableSeats: null,
    totalSeats: 60,
    amenities: ["High-Speed Wi-Fi", "Central AC", "RO Drinking Water"],
    safetyBadges: ["CCTV", "WOMEN_ZONE"],
    safetySignals: [
      { id: "CCTV", level: "OWNER_SAYS" },
      { id: "WOMEN_ZONE", level: "CHECKED", verifiedAt: "2026-12-10" },
    ],
    acousticZones: [
      { name: "Silent Cabin", mode: "SILENT" },
      { name: "Open Hall", mode: "AUDIO_EARPHONES" },
    ],
    publicRules: ["Keep phone on silent mode."],
    photos: [],
  },
  shiftAvailability: [
    {
      shiftId: "sh-morn",
      code: "MORN",
      name: "Morning Shift",
      startTime: "06:00 AM",
      endTime: "02:00 PM",
      crossesMidnight: false,
      totalSeats: 60,
      availableSeats: null,
      maskedReason: "BANDS_MODE",
      status: "LOW",
      zoneBreakdown: [{ zone: "Silent Cabin", total: 20, available: null, status: "LOW" }],
    },
    {
      shiftId: "sh-aftn",
      code: "AFTN",
      name: "Afternoon Shift",
      startTime: "02:00 PM",
      endTime: "10:00 PM",
      crossesMidnight: false,
      totalSeats: 60,
      availableSeats: null,
      maskedReason: "BANDS_MODE",
      status: "WAITLIST",
      zoneBreakdown: [{ zone: "Silent Cabin", total: 20, available: null, status: "WAITLIST" }],
    },
  ],
  plans: [
    {
      id: "plan-morn",
      name: "Monthly Morning",
      durationDays: 30,
      billingMode: "FIXED_DAYS",
      seatType: "RESERVED",
      shiftId: "sh-morn",
      shiftIds: ["sh-morn"],
      shiftName: "Morning Shift",
      feePaise: 150000,
      registrationFeePaise: 20000,
      depositPaise: 50000,
      totalIntakePaise: 220000,
      maxPauseDays: 5,
    },
  ],
  shifts: [
    {
      id: "sh-morn",
      code: "MORN",
      name: "Morning Shift",
      startTime: "06:00 AM",
      endTime: "02:00 PM",
      crossesMidnight: false,
    },
    {
      id: "sh-aftn",
      code: "AFTN",
      name: "Afternoon Shift",
      startTime: "02:00 PM",
      endTime: "10:00 PM",
      crossesMidnight: false,
    },
  ],
  rooms: [
    {
      id: "room-1",
      name: "Main Hall",
      floor: 1,
      zone: "Silent Cabin",
      rows: 1,
      cols: 2,
      cells: [
        { row: 0, col: 0, cellType: "SEAT", seatId: "seat-1", seatCode: "A-01", zone: "Silent Cabin", seatType: "RESERVED", state: "FREE" },
        { row: 0, col: 1, cellType: "SEAT", seatId: "seat-x", seatCode: "A-02", zone: "Silent Cabin", seatType: "RESERVED", state: "OCCUPIED" },
      ],
    },
  ],
  paymentOptions: {
    onlineEnabled: true,
    provider: "SANDBOX",
    upiQrDirectEnabled: true,
    upiId: "apexstudy@okicici",
  },
  branchDirectory: [],
};

describe("Public Branch Showcase UI (/b/[slug])", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders shift-wise availability, fee breakdown, safety badges, EN/HI/MR toggle, and seat preview cleanly without banned glyphs", async () => {
    const { container } = render(
      <PublicBranchShowcaseClient slug="apx-01" initialShowcase={MOCK_SHOWCASE} />
    );

    expect(screen.getByRole("heading", { name: /Apex Study Library/i })).toBeDefined();
    expect(screen.getAllByText(/Main Branch/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Few left/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Verified Library/i)).toBeDefined();
    expect(screen.getByText(/Women-only zone or timings/i)).toBeDefined();
    expect(screen.getByText(/StudySpace checked/i)).toBeDefined();
    expect(screen.getAllByText(/Monthly Morning/i).length).toBeGreaterThanOrEqual(1);
    // Seat floor map must NOT appear on public showcase (PP-V04)
    expect(screen.queryByRole("button", { name: /Preview Seat Floor Map/i })).toBeNull();
    // Technical privacy/implementation jargon must be absent
    expect(container.textContent).not.toMatch(/individual bookings stay private|Grace & hold policy|Registration, one time/i);

    // Selecting Afternoon Shift filters out Morning-only plans cleanly
    fireEvent.click(screen.getByRole("button", { name: /Afternoon Shift/i }));
    expect(
      screen.getByText(/No plans match this shift and seat type yet/i)
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Morning Shift/i }));
    expect(screen.getAllByText(/Monthly Morning/i).length).toBeGreaterThanOrEqual(1);

    // Switch locale EN -> HI -> MR
    fireEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    await waitFor(() => {
      expect(screen.getByText(/शिफ्ट-वार लाइव सीट उपलब्धता/)).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: "मराठी" }));
    await waitFor(() => {
      expect(screen.getByText(/शिफ्टनुसार थेट सीट उपलब्धता/)).toBeDefined();
    });

    // Expand rules accordion (Deposit refund policy in Marathi)
    expect(screen.getByText(/येथे कसे यावे/)).toBeDefined();
    expect(screen.getByText(/विद्यार्थी अभिप्राय/)).toBeDefined();
    expect(screen.getByText(/नेहमीचे प्रश्न/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /डिपॉझिट परतावा धोरण/ }));
    expect(screen.getByText(/100% deposit refund with 7-day notice\./i)).toBeDefined();

    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });
});
