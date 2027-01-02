import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import Sidebar from "@/components/layout/Sidebar";
import { LanguageProvider } from "@/context/LanguageContext";
import { getAppNavItems, getDisabledModuleNavItems } from "@/lib/domain/app-nav";

const mockUseStudySpace = vi.fn(() => ({
  sessionUser: null as { canonicalRole?: string } | null,
}));

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => mockUseStudySpace(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/seats",
}));

describe("Sprint 7: Mobile-First 5-Tab Bottom Navigation", () => {
  it("renders Home, Students, center Quick actions, Seats, and More -> /more with >= 44px touch targets", () => {
    mockUseStudySpace.mockReturnValue({ sessionUser: null });
    const onMoreClick = vi.fn();
    render(<MobileBottomNav onMoreClick={onMoreClick} />);

    const homeLink = screen.getByRole("link", { name: /Home/i });
    const membersLink = screen.getByRole("link", { name: /Members/i });
    const quickActionsBtn = screen.getByRole("button", { name: /Quick actions/i });
    const seatsLink = screen.getByRole("link", { name: /Seats/i });
    const moreLink = screen.getByRole("link", { name: /More/i });

    expect(homeLink.getAttribute("href")).toBe("/dashboard");
    expect(membersLink.getAttribute("href")).toBe("/students");
    expect(seatsLink.getAttribute("href")).toBe("/seats");
    expect(seatsLink.getAttribute("aria-current")).toBe("page");
    expect(moreLink.getAttribute("href")).toBe("/more");
    expect(screen.queryByRole("link", { name: /Money/i })).toBeNull();

    for (const el of [homeLink, membersLink, seatsLink, moreLink]) {
      expect(el.className).toContain("min-h-[44px]");
      expect(el.className).toContain("min-w-[44px]");
    }
    expect(quickActionsBtn.className).toContain("!min-h-[44px]");
    expect(quickActionsBtn.className).toContain("!min-w-[44px]");

    fireEvent.click(quickActionsBtn);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("link", { name: /New Enrollment/i }).getAttribute("href")).toBe(
      "/admissions/new"
    );

    fireEvent.click(moreLink);
    expect(onMoreClick).toHaveBeenCalledTimes(1);
  });

  it("renders only Settings and More -> /more for PLATFORM_ADMIN without Console", () => {
    mockUseStudySpace.mockReturnValue({ sessionUser: { canonicalRole: "PLATFORM_ADMIN" } });
    render(<MobileBottomNav />);

    const settingsLink = screen.getByRole("link", { name: /Settings/i });
    const moreLink = screen.getByRole("link", { name: /More/i });

    expect(screen.queryByRole("link", { name: /Console/i })).toBeNull();
    expect(settingsLink.getAttribute("href")).toBe("/settings");
    expect(moreLink.getAttribute("href")).toBe("/more");
    expect(screen.queryByRole("link", { name: /Home/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Members/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Seats/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Money/i })).toBeNull();
  });

  it("includes every sidebar module in shared getAppNavItems for /more and Sidebar", () => {
    const items = getAppNavItems({
      isPlatformAdmin: false,
      locale: "en",
      labels: {
        home: "Home",
        members: "Students",
        seats: "Seats",
        attendance: "Attendance",
        money: "Payments",
        reports: "Reports",
        settings: "Settings",
      },
      hasPermission: () => true,
      expiringMembershipsCount: 2,
      leadsDueCount: 1,
      currentlyInsideCount: 5,
      duesOutstandingCount: 3,
    });

    const hrefs = items.map((i) => i.href);
    expect(hrefs).toEqual([
      "/dashboard",
      "/seats",
      "/attendance",
      "/students",
      "/admissions",
      "/leads",
      "/waitlist",
      "/lockers",
      "/payments",
      "/payments/closings",
      "/payments/controls",
      "/expenses",
      "/analytics",
      "/reports",
      "/whatsapp",
      "/notices",
      "/requests",
      "/helpdesk",
      "/public-page",
      "/links",
      "/student-app",
      "/need-help",
      "/subscription",
      "/settings",
    ]);

    const frontDeskItems = getAppNavItems({
      isPlatformAdmin: false,
      locale: "en",
      labels: {
        home: "Home",
        members: "Students",
        seats: "Seats",
        attendance: "Attendance",
        money: "Payments",
        reports: "Reports",
        settings: "Settings",
      },
      hasPermission: (action) =>
        ["SEAT_ALLOCATE", "ADMISSION_CREATE", "PAYMENT_COLLECT", "DAILY_CLOSING_BLIND"].includes(
          action
        ),
      expiringMembershipsCount: 0,
      leadsDueCount: 0,
      currentlyInsideCount: 0,
      duesOutstandingCount: 0,
    });
    const frontDeskHrefs = frontDeskItems.map((i) => i.href);
    expect(frontDeskHrefs).not.toContain("/subscription");
    expect(frontDeskHrefs).not.toContain("/payments/controls");
    expect(frontDeskHrefs).not.toContain("/public-page");
    expect(frontDeskHrefs).not.toContain("/student-app");
    expect(frontDeskHrefs).toContain("/settings");
  });

  it("collects turned-off modules for SETTINGS_MODIFY users linking to /settings?section=modules", () => {
    const offItems = getDisabledModuleNavItems({
      isPlatformAdmin: false,
      hasPermission: (perm) => perm === "SETTINGS_MODIFY",
      modules: {
        shifts: false,
        attendance: false,
        leads: false,
        waitlist: true,
        lockers: false,
        financeControls: false,
        expenses: true,
        notices: true,
        helpdesk: false,
        publicPage: true,
        studentApp: true,
      },
    });
    expect(offItems.map((i) => i.key)).toEqual([
      "shifts",
      "attendance",
      "leads",
      "lockers",
      "financeControls",
      "helpdesk",
    ]);
    expect(offItems.every((i) => i.href === "/settings?section=modules")).toBe(
      true
    );

    expect(
      getDisabledModuleNavItems({
        isPlatformAdmin: false,
        hasPermission: () => false,
        modules: { leads: false },
      })
    ).toEqual([]);

    expect(
      getDisabledModuleNavItems({
        isPlatformAdmin: true,
        hasPermission: () => true,
        modules: { leads: false },
      })
    ).toEqual([]);
  });

  it("assigns amber/red attention dots to actionable modules and renders them cleanly in Sidebar", () => {
    const items = getAppNavItems({
      isPlatformAdmin: false,
      locale: "en",
      labels: {
        home: "Home",
        members: "Students",
        seats: "Seats",
        attendance: "Attendance",
        money: "Payments",
        reports: "Reports",
        settings: "Settings",
      },
      hasPermission: () => true,
      expiringMembershipsCount: 2,
      leadsDueCount: 1,
      currentlyInsideCount: 4,
      duesOutstandingCount: 3,
      pendingAdmissionsCount: 1,
      waitingWaitlistCount: 2,
      overstaysCount: 1,
      pendingRequestsCount: 2,
      openHelpdeskCount: 1,
    });
    const byHref = new Map(items.map((item) => [item.href, item]));
    expect(byHref.get("/attendance")?.dotVariant).toBe("red");
    expect(byHref.get("/students")?.dotVariant).toBe("amber");
    expect(byHref.get("/admissions")?.dotVariant).toBe("amber");
    expect(byHref.get("/leads")?.dotVariant).toBe("amber");
    expect(byHref.get("/waitlist")?.dotVariant).toBe("amber");
    expect(byHref.get("/payments")?.dotVariant).toBe("red");
    expect(byHref.get("/requests")?.dotVariant).toBe("amber");
    expect(byHref.get("/helpdesk")?.dotVariant).toBe("amber");
    expect(byHref.get("/dashboard")?.dotVariant).toBeUndefined();

    (mockUseStudySpace as ReturnType<typeof vi.fn>).mockReturnValue({
      expiringMembershipsCount: 2,
      currentlyInsideCount: 4,
      duesOutstandingCount: 3,
      leadsDueCount: 1,
      pendingAdmissionsCount: 2,
      waitingWaitlistCount: 1,
      overstaysCount: 0,
      pendingRequestsCount: 1,
      openHelpdeskCount: 1,
      currentTenantId: "tenant-apex",
      tenantMeta: { id: "tenant-apex", name: "Apex Library" },
      modules: {},
      isHydrating: false,
      isAuthReady: true,
      branches: [],
      currentBranchId: "ALL",
      setCurrentBranchId: vi.fn(),
      sessionUser: { canonicalRole: "LIBRARY_OWNER", fullName: "Owner" },
      currentRole: "OWNER",
      hasUserPermission: () => true,
      totalSeatsCount: 50,
      showToast: vi.fn(),
    });

    render(
      <LanguageProvider>
        <Sidebar />
      </LanguageProvider>
    );

    expect(screen.getByTestId("nav-dot-students")).toBeDefined();
    expect(screen.getByTestId("nav-dot-admissions")).toBeDefined();
    expect(screen.getByTestId("nav-dot-leads")).toBeDefined();
    expect(screen.getByTestId("nav-dot-waitlist")).toBeDefined();
    expect(screen.getByTestId("nav-dot-payments")).toBeDefined();
    expect(screen.getByTestId("nav-dot-requests")).toBeDefined();
    expect(screen.getByTestId("nav-dot-helpdesk")).toBeDefined();
    // Gate Check-In has active check-ins (teal) but zero overstays, so no attention dot
    expect(screen.queryByTestId("nav-dot-attendance")).toBeNull();
    expect(screen.queryByTestId("nav-dot-dashboard")).toBeNull();

    // Standalone top-level primary links + Library/Account + Logout render directly outside accordion groups
    expect(screen.getByRole("link", { name: "Dashboard" }).getAttribute("href")).toBe("/dashboard");
    expect(screen.getByRole("link", { name: "Seat Map" }).getAttribute("href")).toBe("/seats");
    expect(screen.getByRole("link", { name: "Members" }).getAttribute("href")).toBe("/students");
    expect(screen.getByRole("link", { name: "Library" }).getAttribute("href")).toBe("/settings?section=library");
    expect(screen.queryByRole("link", { name: "Account" })).toBeNull();
    expect(screen.getByRole("link", { name: "Analytics" }).getAttribute("href")).toBe("/analytics");
    expect(screen.getByRole("link", { name: "QRs & Links" }).getAttribute("href")).toBe("/links");
    expect(screen.getByRole("link", { name: "Subscription" }).getAttribute("href")).toBe("/subscription");
    expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings");
    expect(screen.getByRole("link", { name: "Need Help" }).getAttribute("href")).toBe("/need-help");
    expect(screen.getByRole("button", { name: "Logout" })).toBeDefined();

    // Independent multi-open dropdown groups (/seats is top-level so groups start closed)
    const opsTrigger = screen.getByRole("button", { name: /Daily Operations/i });
    const commTrigger = screen.getByRole("button", { name: /^Communication$/i });
    const financeTrigger = screen.getByRole("button", { name: /^Finance$/i });
    const portalsTrigger = screen.getByRole("button", { name: /Portals & Support/i });
    expect(opsTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(commTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(financeTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: /^Reports$/i })).toBeNull();
    expect(portalsTrigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(opsTrigger);
    fireEvent.click(commTrigger);
    fireEvent.click(financeTrigger);
    expect(opsTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(commTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(financeTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(portalsTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { name: "WhatsApp" }).getAttribute("href")).toBe(
      "/whatsapp"
    );
    expect(screen.getByRole("link", { name: "Notices & Broadcasts" }).getAttribute("href")).toBe(
      "/notices"
    );

    fireEvent.click(portalsTrigger);
    expect(opsTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(financeTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(portalsTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /^Payments/i }).getAttribute("href")).toBe(
      "/payments"
    );
    expect(screen.getByRole("link", { name: "Expenses" }).getAttribute("href")).toBe(
      "/expenses"
    );
  });
});
