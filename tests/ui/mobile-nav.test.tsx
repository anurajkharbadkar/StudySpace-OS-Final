import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { getAppNavItems } from "@/lib/domain/app-nav";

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
  it("renders all 5 tabs (Home, Members, Seats, Money, More -> /more) with >= 44px touch targets", () => {
    mockUseStudySpace.mockReturnValue({ sessionUser: null });
    const onMoreClick = vi.fn();
    render(<MobileBottomNav onMoreClick={onMoreClick} />);

    const homeLink = screen.getByRole("link", { name: /Home/i });
    const membersLink = screen.getByRole("link", { name: /Members/i });
    const seatsLink = screen.getByRole("link", { name: /Seats/i });
    const moneyLink = screen.getByRole("link", { name: /Money/i });
    const moreLink = screen.getByRole("link", { name: /More/i });

    expect(homeLink.getAttribute("href")).toBe("/dashboard");
    expect(membersLink.getAttribute("href")).toBe("/students");
    expect(seatsLink.getAttribute("href")).toBe("/seats");
    expect(seatsLink.getAttribute("aria-current")).toBe("page");
    expect(moneyLink.getAttribute("href")).toBe("/payments");
    expect(moreLink.getAttribute("href")).toBe("/more");

    for (const el of [homeLink, membersLink, seatsLink, moneyLink, moreLink]) {
      expect(el.className).toContain("min-h-[44px]");
      expect(el.className).toContain("min-w-[44px]");
    }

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
  });
});
