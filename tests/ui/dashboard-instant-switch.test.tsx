import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";
import DashboardPage from "@/app/dashboard/page";
import { resetDatabase } from "@/lib/db";
import { GET as dashboardGetHandler } from "@/app/api/dashboard/route";
import type { DashboardPayload } from "@/lib/domain/dashboard-engine";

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

describe("Dashboard Instant Range & Trend Metric Switching", () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetDatabase();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("computeDashboardPayload precomputes rangeSnapshots for today, 7d, and 30d with 30d collection data", async () => {
    await resetDatabase();
    const res = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    expect(res.status).toBe(200);
    const payload = (await res.json()) as DashboardPayload;

    expect(payload.moduleStats).toBeDefined();
    expect(payload.moduleStats?.payments?.collectionByRangePaise.today).toBeDefined();
    expect(payload.moduleStats?.payments?.collectionByRangePaise["7d"]).toBeDefined();
    expect(payload.moduleStats?.payments?.collectionByRangePaise["30d"]).toBeDefined();
    expect(payload.analytics?.attendanceHeatmap?.byRange["7d"]).toBeDefined();
    expect(payload.analytics?.attendanceHeatmap?.byRange["30d"]).toBeDefined();
    expect(payload.analytics?.paymentMixByRange?.["30d"]).toBeDefined();
  });

  it("switches Today/7D/30D and Needs action module filter immediately without triggering extra GET /api/dashboard fetches", async () => {
    const res = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    const payload = (await res.json()) as DashboardPayload;

    let dashboardGetCalls = 0;
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard/preferences")) {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("/api/dashboard") && (!init?.method || init.method === "GET")) {
        dashboardGetCalls += 1;
        return new Response(JSON.stringify(payload), {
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
        <DashboardPage />
      </Wrapper>
    );

    const navigatorGrid = await waitFor(() =>
      screen.getByTestId("dashboard-module-navigator")
    );
    expect(navigatorGrid).toBeDefined();
    expect(screen.getByText("Live Members")).toBeDefined();
    expect(screen.getByText("Occupied Seats")).toBeDefined();
    expect(screen.getByRole("link", { name: /Occupied Seats/i }).getAttribute("href")).toBe(
      "/seats?status=OCCUPIED"
    );
    expect(
      screen.getByRole("link", { name: /Expired Memberships/i }).getAttribute("href")
    ).toBe("/students?filter=expired&guide=expired");
    expect(screen.getByTestId("dashboard-analytics-section")).toBeDefined();
    expect(screen.getByText("Library Analytics")).toBeDefined();
    expect(screen.getByText("Peak Study Hours Heatmap")).toBeDefined();

    const tab30d = screen.getByRole("tab", { name: "30D" });
    const callsAfterInitialLoad = dashboardGetCalls;
    expect(callsAfterInitialLoad).toBeGreaterThanOrEqual(1);

    fireEvent.click(tab30d);
    expect(tab30d.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("30-Day Collection")).toBeDefined();

    fireEvent.click(screen.getByRole("tab", { name: "7D" }));
    expect(screen.getByRole("tab", { name: "7D" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("7-Day Collection")).toBeDefined();

    const attentionTab = screen.getByRole("tab", { name: /Needs action/i });
    fireEvent.click(attentionTab);
    expect(attentionTab.getAttribute("aria-selected")).toBe("true");

    const allTab = screen.getByRole("tab", { name: "All" });
    fireEvent.click(allTab);
    expect(allTab.getAttribute("aria-selected")).toBe("true");

    // Neither range switches nor filter switches triggered an extra GET /api/dashboard
    expect(dashboardGetCalls).toBe(callsAfterInitialLoad);

    // Header "+ New Enrollment" is a dropdown matching Students module (3 options + Self-Join modal)
    const admissionMenuTrigger = screen.getByRole("button", { name: /New Enrollment/i });
    fireEvent.click(admissionMenuTrigger);
    expect(screen.getByRole("menuitem", { name: /Quick Walk-In/i })).toBeDefined();
    const selfJoinItem = screen.getByRole("menuitem", { name: /Send Self-Join Link/i });
    fireEvent.click(selfJoinItem);
    await waitFor(() => {
      expect(screen.getByText(/Send Self-Enrollment Link/i)).toBeDefined();
    });
  });

  it("routes Occupied Seats, Expired Memberships, and all Expiring bucket KPI cards to exact target filters", async () => {
    const res = await dashboardGetHandler(
      new Request("http://localhost:3000/api/dashboard", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
          "x-user-id": "usr-apex-owner",
        },
      })
    );
    const basePayload = (await res.json()) as DashboardPayload;
    if (!basePayload.moduleStats) {
      throw new Error("Expected basePayload.moduleStats to be defined");
    }
    const payload: DashboardPayload = {
      ...basePayload,
      moduleStats: {
        ...basePayload.moduleStats,
        students: {
          ...basePayload.moduleStats.students,
          expiredCount: 5,
          expiring1to3Count: 2,
          expiring4to7Count: 3,
          expiring8to15Count: 4,
        },
      },
    };

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/dashboard")) {
        return new Response(JSON.stringify(payload), {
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
        <DashboardPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByTestId("dashboard-module-navigator")).toBeDefined();
    });

    expect(screen.getByRole("link", { name: /Occupied Seats/i }).getAttribute("href")).toBe(
      "/seats?status=OCCUPIED"
    );
    expect(
      screen.getByRole("link", { name: /Expired Memberships/i }).getAttribute("href")
    ).toBe("/students?filter=expired&guide=expired");
    expect(
      screen.getByRole("link", { name: /Expiring 1-3 Days/i }).getAttribute("href")
    ).toBe("/students?filter=expiring_1_3&guide=expiring_1_3");
    expect(
      screen.getByRole("link", { name: /Expiring 4-7 Days/i }).getAttribute("href")
    ).toBe("/students?filter=expiring_4_7&guide=expiring_4_7");
    expect(
      screen.getByRole("link", { name: /Expiring 8-15 Days/i }).getAttribute("href")
    ).toBe("/students?filter=expiring_8_15&guide=expiring_8_15");
  });
});
