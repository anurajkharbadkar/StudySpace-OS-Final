import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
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
    const membersLink = screen.getByRole("link", { name: /Students/i });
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
    expect(screen.getByRole("link", { name: /New Admission/i }).getAttribute("href")).toBe(
      "/admissions/new"
    );

    fireEvent.click(moreLink);
    expect(onMoreClick).toHaveBeenCalledTimes(1);
  });

  it("renders only Console, Settings, and More -> /more for PLATFORM_ADMIN", () => {
    mockUseStudySpace.mockReturnValue({ sessionUser: { canonicalRole: "PLATFORM_ADMIN" } });
    render(<MobileBottomNav />);

    const consoleLink = screen.getByRole("link", { name: /Console/i });
    const settingsLink = screen.getByRole("link", { name: /Settings/i });
    const moreLink = screen.getByRole("link", { name: /More/i });

    expect(consoleLink.getAttribute("href")).toBe("/admin");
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
      "/memberships",
      "/leads",
      "/waitlist",
      "/lockers",
      "/payments",
      "/payments/closings",
      "/payments/controls",
      "/expenses",
      "/reports",
      "/requests",
      "/notices",
      "/helpdesk",
      "/public-page",
      "/student-app",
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
});
