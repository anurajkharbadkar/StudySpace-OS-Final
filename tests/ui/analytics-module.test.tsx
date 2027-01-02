import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";
import Sidebar from "@/components/layout/Sidebar";
import AnalyticsPage from "@/app/analytics/page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/analytics",
  useSearchParams: () => new URLSearchParams(),
}));

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <StudySpaceProvider>
          <TopbarActionsProvider>{children}</TopbarActionsProvider>
        </StudySpaceProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

const sampleAnalyticsPayload = {
  success: true,
  asOf: "2026-12-31T10:00:00.000Z",
  filters: {
    from: "2026-12-01",
    to: "2026-12-31",
    branchId: null,
    planId: null,
    shiftId: null,
  },
  headline: {
    collectionsPaise: 450000,
    priorCollectionsPaise: 400000,
    collectionsDeltaPercent: 13,
    occupancyRatePercent: 72,
    occupiedSeats: 36,
    totalActiveSeats: 50,
    arpsPaise: 9000,
    renewalRatePercent: 84,
    activeMembers: 36,
    checkInsCount: 210,
    avgSessionMinutes: 185,
  },
  spaceUtilization: {
    attendanceHeatmap: Array.from({ length: 18 }, (_, i) => ({
      hour: `${String(i + 6).padStart(2, "0")}:00`,
      checkIns: i === 13 ? 28 : 4,
    })),
    peakHour: { hour: "19:00", checkIns: 28 },
    weekdayDistribution: [
      { day: "Mon", checkIns: 40 },
      { day: "Tue", checkIns: 35 },
      { day: "Wed", checkIns: 38 },
      { day: "Thu", checkIns: 32 },
      { day: "Fri", checkIns: 29 },
      { day: "Sat", checkIns: 24 },
      { day: "Sun", checkIns: 12 },
    ],
    shiftOccupancy: [
      {
        shiftId: "sh-1",
        shiftName: "Morning",
        occupiedSeats: 20,
        totalSeats: 25,
        occupancyPercent: 80,
      },
    ],
    floorZoneBreakdown: [
      {
        floor: 1,
        zone: "SILENT_AC",
        totalSeats: 50,
        occupiedSeats: 36,
        occupancyPercent: 72,
        revenuePaise: 450000,
      },
    ],
    seatTypeBreakdown: {
      reservedTotal: 40,
      reservedOccupied: 30,
      floatingTotal: 10,
      floatingOccupied: 6,
      acTotal: 40,
      acOccupied: 30,
      nonAcTotal: 10,
      nonAcOccupied: 6,
    },
  },
  attendancePatterns: {
    enabled: true,
    totalCheckIns: 210,
    avgSessionMinutes: 185,
    medianSessionMinutes: 180,
    overstayCount: 3,
    avgOverstayMinutes: 18,
    sourceBreakdown: [{ source: "GATE_QR", count: 160, sharePercent: 76 }],
  },
  retentionAndChurn: {
    renewalRatePercent: 84,
    activeCount: 36,
    pausedCount: 2,
    expiredCount: 4,
    churnCount: 4,
    monthlyLifecycle: [
      {
        month: "2026-12",
        admissions: 12,
        renewals: 18,
        exits: 4,
        netGrowth: 8,
      },
    ],
    cohortRetention: [
      {
        month: "2026-12",
        totalJoined: 12,
        stillActive: 11,
        retentionPercent: 92,
      },
    ],
    silentChurnRiskCount: 1,
    silentChurnRisk: [
      {
        studentId: "stu-1",
        studentCode: "APX-1001",
        displayLabel: "Aarav S.",
        seatCode: "A-1",
        daysSinceLastCheckIn: 16,
        endDate: "2027-01-10",
        daysLeft: 10,
        reason: "NO_RECENT_CHECKIN",
      },
    ],
  },
  leadFunnel: {
    totalLeads: 2,
    openLeads: 1,
    wonLeads: 1,
    lostLeads: 0,
    conversionRatePercent: 50,
    medianResponseMinutes: 12,
    overdueFollowUps: 0,
    stages: [
      { stageId: "new", label: "New", count: 0, percent: 0 },
      { stageId: "contacted", label: "Contacted", count: 1, percent: 50 },
      { stageId: "visit_booked", label: "Visit Booked", count: 0, percent: 0 },
      { stageId: "visited", label: "Visited", count: 0, percent: 0 },
      { stageId: "follow_up", label: "Follow-up", count: 0, percent: 0 },
      { stageId: "ready_to_join", label: "Ready to Join", count: 0, percent: 0 },
      { stageId: "converted", label: "Joined", count: 1, percent: 50 },
      { stageId: "lost", label: "Lost", count: 0, percent: 0 },
    ],
    sources: [{ source: "Walk-in", total: 2, won: 1, conversionPercent: 50 }],
    lostReasons: [],
  },
  revenueIntelligence: {
    totalCollectionsPaise: 450000,
    totalExpensesPaise: 120000,
    netMarginPercent: 73,
    byMethod: [
      { method: "UPI", count: 8, amountPaise: 300000, sharePercent: 67 },
    ],
    byPlan: [
      { planId: "plan-1", planName: "Monthly Reserved", memberCount: 36, revenuePaise: 450000 },
    ],
    expensesByCategory: { ELECTRICITY: 120000 },
    branchComparison: [
      {
        branchId: "br-main",
        branchName: "Main Branch",
        activeMembers: 36,
        totalSeats: 50,
        occupiedSeats: 36,
        occupancyPercent: 72,
        collectionsPaise: 450000,
        expensesPaise: 120000,
        netMarginPercent: 73,
        overdueDuesPaise: 50000,
      },
    ],
  },
};

describe("Standalone Analytics Module (/analytics)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders Analytics as a standalone primary nav item in Sidebar separate from Reports", () => {
    render(
      <Wrapper>
        <Sidebar />
      </Wrapper>
    );

    const analyticsLink = screen.getByRole("link", { name: /^Analytics$/i });
    expect(analyticsLink.getAttribute("href")).toBe("/analytics");
    expect(screen.queryByRole("link", { name: /Attendance & Funnel/i })).toBeNull();
  });

  it("loads /api/analytics, displays 18h evening peak & churn risk, and switches tabs cleanly", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/analytics")) {
        return new Response(JSON.stringify(sampleAnalyticsPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(
      <Wrapper>
        <AnalyticsPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByText(/Peak: 19:00 \(28 check-ins\)/i)).toBeTruthy();
    });

    expect(
      fetchSpy.mock.calls.some((c) => String(c[0]).startsWith("/api/analytics"))
    ).toBe(true);
    expect(
      screen.getByRole("img", { name: /Seat Category Utilization/i })
    ).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /Shift Fill Rate/i })
    ).toBeTruthy();
    expect(screen.getByText("APX-1001")).toBeTruthy();
    expect(screen.getByText("16d absent")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Funnel & Revenue/i }));
    await waitFor(() => {
      expect(screen.getByText(/Multi-Branch Performance Comparison/i)).toBeTruthy();
      expect(
        screen.getByRole("img", { name: /Payment Mode Mix/i })
      ).toBeTruthy();
      expect(
        screen.getByRole("img", { name: /Pipeline Funnel/i })
      ).toBeTruthy();
    });
  });
});
