import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import React from "react";
import { WorkspaceGuideKit } from "@/components/onboarding/WorkspaceGuideKit";
import { GUIDE_MODULES } from "@/lib/domain/guides";

const mockPathname = vi.fn(() => "/settings");

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

vi.mock("@/context/LanguageContext", () => ({
  useLanguage: () => ({
    locale: "en" as const,
    setLocale: vi.fn(),
    t: (k: string) => k,
  }),
}));

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => ({
    currentTenantId: "tenant-apex",
    currentRole: "OWNER",
    sessionUser: {
      id: "usr-owner-guide-test",
      fullName: "Anuraj",
      email: "anuraj@apexstudy.com",
      role: "OWNER",
      canonicalRole: "LIBRARY_OWNER",
    },
    isAuthReady: true,
    retryHydration: vi.fn(async () => {}),
    showToast: vi.fn(),
  }),
}));

describe("WorkspaceGuideKit — Auto-Popup First-Visit Page Tours", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Element.prototype.scrollIntoView = vi.fn();
    mockPathname.mockReturnValue("/settings");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("automatically pops up the page tour on first visit, highlights target, and records 'seen'", async () => {
    const settingsGuide = GUIDE_MODULES.find((g) => g.id === "settings")!;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/guides") {
        return new Response(
          JSON.stringify({
            success: true,
            guides: [
              {
                ...settingsGuide,
                progress: null,
                showIntro: true,
                hasNewUpdate: false,
              },
            ],
            sampleBatch: null,
          }),
          { status: 200 }
        );
      }
      if (url === "/api/guides/settings/progress" && init?.method === "POST") {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const { container } = render(
      <div>
        <div data-guide="settings-tabs">Settings Menu Anchor</div>
        <WorkspaceGuideKit
          helpOpen={false}
          onCloseHelp={vi.fn()}
          onOpenHelp={vi.fn()}
        />
      </div>
    );

    // Flush /api/guides response
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Advance past auto-popup settle timer (420ms)
    await act(async () => {
      vi.advanceTimersByTime(500);
      await Promise.resolve();
    });

    const dialog = screen.getByRole("dialog", {
      name: /Everything in one console/i,
    });
    expect(dialog).toBeDefined();
    expect(screen.getByText(/Tip 1 of 1/i)).toBeDefined();
    expect(
      container.querySelector('[data-guide="settings-tabs"]')?.className
    ).toContain("ring-accent");

    // Recorded 'seen' automatically so reload does not re-pop
    const progressCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/api/guides/settings/progress")
    );
    expect(progressCalls.length).toBeGreaterThanOrEqual(1);
    expect(String(progressCalls[0]?.[1]?.body)).toContain('"seen"');

    // Clicking Done upgrades to completed and closes tour
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Done$/i }));
      await Promise.resolve();
    });

    expect(
      screen.queryByRole("dialog", { name: /Everything in one console/i })
    ).toBeNull();
    const completedCall = fetchMock.mock.calls
      .filter(([u]) => String(u).includes("/api/guides/settings/progress"))
      .pop();
    expect(String(completedCall?.[1]?.body)).toContain('"completed"');
  });

  it("does NOT auto-popup on repeat visits when showIntro is false", async () => {
    const settingsGuide = GUIDE_MODULES.find((g) => g.id === "settings")!;
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/guides") {
        return new Response(
          JSON.stringify({
            success: true,
            guides: [
              {
                ...settingsGuide,
                progress: {
                  guideId: "settings",
                  version: settingsGuide.version,
                  status: "completed",
                  updatedAt: new Date().toISOString(),
                },
                showIntro: false,
                hasNewUpdate: false,
              },
            ],
            sampleBatch: null,
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <div>
        <div data-guide="settings-tabs">Settings Menu Anchor</div>
        <WorkspaceGuideKit
          helpOpen={false}
          onCloseHelp={vi.fn()}
          onOpenHelp={vi.fn()}
        />
      </div>
    );

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does NOT auto-popup or record 'seen' when no matching [data-guide] anchors exist (e.g. payment gate)", async () => {
    const settingsGuide = GUIDE_MODULES.find((g) => g.id === "settings")!;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/guides") {
        return new Response(
          JSON.stringify({
            success: true,
            guides: [
              {
                ...settingsGuide,
                progress: null,
                showIntro: true,
                hasNewUpdate: false,
              },
            ],
            sampleBatch: null,
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 200 });
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    render(
      <div>
        <div>Complete Subscription Payment</div>
        <WorkspaceGuideKit
          helpOpen={false}
          onCloseHelp={vi.fn()}
          onOpenHelp={vi.fn()}
        />
      </div>
    );

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    const progressCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/progress")
    );
    expect(progressCalls.length).toBe(0);
  });

  it("renders module-intro tips without targetKey cleanly without highlighting the title", async () => {
    const paymentsGuide = GUIDE_MODULES.find((g) => g.id === "payments")!;
    expect(paymentsGuide.tips[0]?.targetKey).toBeUndefined();

    mockPathname.mockReturnValue("/payments");
    try {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/guides") {
          return new Response(
            JSON.stringify({
              success: true,
              guides: [
                {
                  ...paymentsGuide,
                  progress: null,
                  showIntro: true,
                  hasNewUpdate: false,
                },
              ],
              sampleBatch: null,
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      })
    );

    render(
      <div>
        <h1 data-guide="payments-header">Payments</h1>
        <WorkspaceGuideKit
          helpOpen={false}
          onCloseHelp={() => {}}
          onOpenHelp={() => {}}
        />
      </div>
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
      await Promise.resolve();
    });

    const dialog = screen.getByRole("dialog", {
      name: /Record fees & itemized receipts/i,
    });
    expect(dialog).toBeDefined();
    expect(
      screen.getByText("Payments").classList.contains("ring-2")
    ).toBe(false);
    expect(document.querySelector(".bg-night\\/55")).toBeNull();
    } finally {
      mockPathname.mockReturnValue("/settings");
    }
  });

  it("covers all workspace module paths and enforces <= 4 tips per guide with EN/HI/MR copy", () => {
    const expectedPaths = [
      "/dashboard",
      "/students",
      "/admissions",
      "/memberships",
      "/seats",
      "/attendance",
      "/lockers",
      "/payments",
      "/leads",
      "/waitlist",
      "/expenses",
      "/notices",
      "/helpdesk",
      "/requests",
      "/whatsapp",
      "/analytics",
      "/public-page",
      "/student-app",
      "/settings",
      "/subscription",
    ];
    for (const p of expectedPaths) {
      const resolved = GUIDE_MODULES.find((g) => g.id === p.slice(1));
      expect(resolved, `Missing guide module for ${p}`).toBeDefined();
    }
    for (const guide of GUIDE_MODULES) {
      expect(guide.tips.length).toBeGreaterThanOrEqual(1);
      expect(guide.tips.length).toBeLessThanOrEqual(4);
      for (const tip of guide.tips) {
        expect(tip.title.en.length).toBeGreaterThan(2);
        expect(tip.title.hi.length).toBeGreaterThan(2);
        expect(tip.title.mr.length).toBeGreaterThan(2);
        expect(tip.body.en.length).toBeGreaterThan(10);
      }
    }
  });
});
