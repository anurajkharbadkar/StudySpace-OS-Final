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

  it("renders editorial hero, comparison cards, architecture bento, 15-min setup, transparent pricing, FAQ accordion, and avoids forbidden glyphs", () => {
    const { container } = render(<LandingPage />);

    expect(
      screen.getByRole("heading", {
        name: /Run Every Shift, Seat, and Rupee From One Calm System/i,
      })
    ).toBeDefined();

    // Comparison & showcase sections present cleanly in plain language
    expect(screen.getByText(/Double-Booked Seats Across Shifts/i)).toBeDefined();
    expect(screen.getByText(/Cash Box Mismatches at Shift Change/i)).toBeDefined();
    expect(
      screen.getByText(/Switch from notebooks to live operations in 15 minutes/i)
    ).toBeDefined();
    expect(screen.getByText(/^Front-Desk Staff$/)).toBeDefined();

    // Annual pricing shown by default (20% off), toggle Quarterly (10% off) & Monthly
    expect(screen.getByText("₹399")).toBeDefined();
    expect(screen.getByText("₹799")).toBeDefined();
    expect(screen.getByText("₹1,599")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Quarterly/i }));
    expect(screen.getByText("₹449")).toBeDefined();
    expect(screen.getByText("₹899")).toBeDefined();
    expect(screen.getByText("₹1,799")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /^Monthly$/i }));
    expect(screen.getByText("₹499")).toBeDefined();
    expect(screen.getByText("₹999")).toBeDefined();
    expect(screen.getByText("₹1,999")).toBeDefined();

    // Optional add-ons present
    expect(screen.getByText(/WhatsApp Automation Pack/i)).toBeDefined();
    expect(screen.getByText(/Biometric \/ eSSL Sync/i)).toBeDefined();

    // FAQ accordion expands cleanly on click
    const faqButton = screen.getByRole("button", {
      name: /How do I bring my existing students from notebooks or Excel/i,
    });
    fireEvent.click(faqButton);
    expect(
      screen.getByText(/Use the built-in Excel\/CSV importer to bring in your students/i)
    ).toBeDefined();

    // No middot, checkmark, bullet, or unicode arrow glyphs anywhere
    expect(container.textContent).not.toMatch(/[•·✓✕→↔]/);
  });

  it("routes pricing CTA clicks to /start-trial with pre-selected plan, cycle, and optional extra seats", () => {
    render(<LandingPage />);

    fireEvent.click(
      screen.getByRole("checkbox", { name: /Need more seats on Growth\?/i })
    );
    expect(screen.getByText("₹899")).toBeDefined();

    const slider = screen.getByRole("slider", {
      name: /Extra seats slider for Growth/i,
    });
    fireEvent.change(slider, { target: { value: "30" } });
    expect(screen.getByText("₹1,099")).toBeDefined();
    expect(screen.getByText(/1 Branch, 150 seats \(120 \+ 30\)/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Choose Growth/i }));
    expect(mockPush).toHaveBeenCalledWith(
      "/start-trial?plan=GROWTH_999&cycle=ANNUAL&extraSeats=30"
    );
  });
});
