import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/seats",
}));

describe("Sprint 7: Mobile-First 5-Tab Bottom Navigation", () => {
  it("renders all 5 tabs (Home, Members, Seats, Money, More) with >= 44px touch targets", () => {
    const onMoreClick = vi.fn();
    render(<MobileBottomNav onMoreClick={onMoreClick} />);

    const homeLink = screen.getByRole("link", { name: /Home/i });
    const membersLink = screen.getByRole("link", { name: /Members/i });
    const seatsLink = screen.getByRole("link", { name: /Seats/i });
    const moneyLink = screen.getByRole("link", { name: /Money/i });
    const moreBtn = screen.getByRole("button", { name: /More/i });

    expect(homeLink.getAttribute("href")).toBe("/dashboard");
    expect(membersLink.getAttribute("href")).toBe("/students");
    expect(seatsLink.getAttribute("href")).toBe("/seats");
    expect(seatsLink.getAttribute("aria-current")).toBe("page");
    expect(moneyLink.getAttribute("href")).toBe("/payments");

    for (const el of [homeLink, membersLink, seatsLink, moneyLink, moreBtn]) {
      expect(el.className).toContain("min-h-[44px]");
      expect(el.className).toContain("min-w-[44px]");
    }

    fireEvent.click(moreBtn);
    expect(onMoreClick).toHaveBeenCalledTimes(1);
  });
});
