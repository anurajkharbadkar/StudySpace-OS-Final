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

    expect(payload.rangeSnapshots).toBeDefined();
    expect(payload.rangeSnapshots?.today.trendPoints).toHaveLength(7);
    expect(payload.rangeSnapshots?.["7d"].trendPoints).toHaveLength(7);
    expect(payload.rangeSnapshots?.["30d"].trendPoints).toHaveLength(30);
    expect(payload.rangeSnapshots?.today.tiles[0]?.subLabel).toBe("Today");
    expect(payload.rangeSnapshots?.["7d"].tiles[0]?.subLabel).toBe("Last 7 days");
    expect(payload.rangeSnapshots?.["30d"].tiles[0]?.subLabel).toBe("Last 30 days");
  });

  it("switches Today/7D/30D and Attendance/Collection immediately without triggering extra GET /api/dashboard fetches", async () => {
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

    const tab30d = await waitFor(() => screen.getByRole("tab", { name: "30D" }));
    const callsAfterInitialLoad = dashboardGetCalls;
    expect(callsAfterInitialLoad).toBeGreaterThanOrEqual(1);

    fireEvent.click(tab30d);
    expect(tab30d.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("30-day trend")).toBeDefined();
    expect(screen.getAllByText("Last 30 days").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "7D" }));
    expect(screen.getByRole("tab", { name: "7D" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("7-day trend")).toBeDefined();
    expect(screen.getAllByText("Last 7 days").length).toBeGreaterThan(0);

    const collectionTab = screen.getByRole("tab", { name: "Collection" });
    fireEvent.click(collectionTab);
    expect(collectionTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/total collected/i)).toBeDefined();

    // Neither range switches nor trend metric switches triggered an extra GET /api/dashboard
    expect(dashboardGetCalls).toBe(callsAfterInitialLoad);

    // Header "+ New Admission" is a dropdown matching Students module (3 options + Self-Join modal)
    const admissionMenuTrigger = screen.getByRole("button", { name: /New Admission/i });
    fireEvent.click(admissionMenuTrigger);
    expect(screen.getByRole("menuitem", { name: /Quick Walk-In/i })).toBeDefined();
    const selfJoinItem = screen.getByRole("menuitem", { name: /Send Self-Join Link/i });
    fireEvent.click(selfJoinItem);
    await waitFor(() => {
      expect(screen.getByText(/Send Self-Admission Link/i)).toBeDefined();
    });
  });
});
