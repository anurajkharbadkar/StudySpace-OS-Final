import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import LandingPage from "@/app/page";

describe("LandingPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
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

  it("opens lead-capture modal pre-selected to clicked pricing tier and submits cleanly", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leadId: "LD-TEST123" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<LandingPage />);

    fireEvent.click(screen.getByRole("button", { name: /Start Growth Trial/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();

    const planSelect = screen.getByLabelText(/Plan \/ Service Interest/i) as HTMLSelectElement;
    expect(planSelect.value).toBe("GROWTH_999");

    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Vikram Joshi" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Vidya Study Point" },
    });
    fireEvent.change(screen.getByLabelText(/^City$/i), {
      target: { value: "Pune" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Book Free Setup & Trial/i }));

    await waitFor(() => {
      expect(screen.getByText(/Reference ID: LD-TEST123/i)).toBeDefined();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/leads",
      expect.objectContaining({ method: "POST" })
    );
  });
});
