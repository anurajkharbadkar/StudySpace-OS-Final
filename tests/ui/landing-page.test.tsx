import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import LandingPage from "@/app/page";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

describe("LandingPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
  });

  it("renders hero, interactive tabs, ₹499/₹999/₹1,999 pricing + add-ons, and avoids forbidden glyphs", () => {
    const { container } = render(<LandingPage />);

    expect(
      screen.getByRole("heading", { name: /Run Every Shift, Seat, and Rupee From One/i })
    ).toBeDefined();

    // Annual pricing shown by default (20% off), toggle to Monthly to verify ₹499 / ₹999 / ₹1,999
    expect(screen.getByText("₹399")).toBeDefined();
    expect(screen.getByText("₹799")).toBeDefined();
    expect(screen.getByText("₹1,599")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /^Monthly$/i }));
    expect(screen.getByText("₹499")).toBeDefined();
    expect(screen.getByText("₹999")).toBeDefined();
    expect(screen.getByText("₹1,999")).toBeDefined();

    // Service expansion tiers present
    expect(screen.getByText(/WhatsApp Automation Pack/i)).toBeDefined();
    expect(screen.getByText(/Biometric \/ eSSL Sync/i)).toBeDefined();

    // Switch role tab
    fireEvent.click(screen.getByRole("tab", { name: /Accountant & Admin/i }));
    expect(
      screen.getByText(/Audit-ready GST exports, expense logs, and immutable history/i)
    ).toBeDefined();

    // No middot or unicode arrow glyphs anywhere
    expect(container.textContent).not.toMatch(/[·→]/);
  });

  it("routes pricing CTA clicks to /start-trial with pre-selected plan", () => {
    render(<LandingPage />);

    fireEvent.click(screen.getByRole("button", { name: /Start Growth Trial/i }));
    expect(mockPush).toHaveBeenCalledWith("/start-trial?plan=GROWTH_999&mode=demo");
  });
});
