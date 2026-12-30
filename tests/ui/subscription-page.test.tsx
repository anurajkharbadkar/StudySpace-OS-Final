import React from "react";
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/subscription",
  useSearchParams: () => new URLSearchParams(),
}));

import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { StudySpaceProvider, useStudySpace } from "@/context/StudySpaceContext";
import { resetDatabase } from "@/lib/db";
import SubscriptionPlansPage from "@/app/subscription/page";
import type { UserRole } from "@/types";

const FORBIDDEN_GLYPHS_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}•·✓⚠️✕→↔]/u;

function RoleSetter({ role }: { role: UserRole }) {
  const { setCurrentRole } = useStudySpace();
  React.useEffect(() => {
    setCurrentRole(role);
  }, [role, setCurrentRole]);
  return null;
}

describe("Subscription & Plans Page (/subscription)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    cleanup();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("renders plans, usage limits, add-ons, GST profile, and supports upgrade, add-on toggle, invoice preview, and cancel/resume", async () => {
    const { container } = render(
      <StudySpaceProvider>
        <SubscriptionPlansPage />
      </StudySpaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Growth Plan/i })).toBeDefined();
    });
    expect(screen.queryByRole("button", { name: /Pay Cycle Now/i })).toBeNull();

    // Switch plan to Scale
    const upgradeBtn = screen.getByRole("button", { name: /Upgrade to Scale/i });
    fireEvent.click(upgradeBtn);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Scale Plan/i })).toBeDefined();
    });

    // Increase Extra Seat Top-Up (+10 minimum at ₹10/seat/mo)
    fireEvent.click(screen.getByRole("button", { name: /Increase extra seats/i }));
    const addSeatsBtn = screen.getByRole("button", { name: /Top Up Seats/i });
    fireEvent.click(addSeatsBtn);
    await waitFor(() => {
      expect(screen.getByText(/\+10 Active/i)).toBeDefined();
    });

    // Switch billing cycle to Quarterly (-10%)
    const quarterlyTab = screen.getAllByRole("tab", { name: /Quarterly \(-10%\)/i })[0];
    fireEvent.click(quarterlyTab);

    await waitFor(() => {
      expect(screen.getByText("Quarterly billing")).toBeDefined();
    });
    expect(screen.getByText(/Billed ₹5,397\/qtr/i)).toBeDefined();

    // Switch back to Monthly and toggle WhatsApp Automation Pack add-on
    const monthlyTab = screen.getAllByRole("tab", { name: /^Monthly$/i })[0];
    fireEvent.click(monthlyTab);
    await waitFor(() => {
      expect(screen.getByText("Monthly billing")).toBeDefined();
    });

    // Toggle WhatsApp Automation Pack add-on
    const enableButtons = screen.getAllByRole("button", { name: /^Enable$/i });
    fireEvent.click(enableButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Disable$/i })).toBeDefined();
    });

    // Inspect an invoice in printable Sheet
    const invoiceBtns = screen.getAllByRole("button", { name: /^Invoice$/i });
    fireEvent.click(invoiceBtns[0]);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Print Invoice/i })).toBeDefined();
    });
    fireEvent.click(screen.getAllByRole("button", { name: /^Close$/i })[0]);

    // Cancel plan via confirmation modal and then resume
    fireEvent.click(screen.getByRole("button", { name: /Cancel Plan/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Cancellation/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Resume Auto-Renew/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Resume Auto-Renew/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Cancel Plan/i })).toBeDefined();
    });

    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
  });

  it("shows read-only banner and disables plan changes for non-owner operators", async () => {
    render(
      <StudySpaceProvider>
        <RoleSetter role="RECEPTIONIST" />
        <SubscriptionPlansPage />
      </StudySpaceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Viewing in read-only mode/i)).toBeDefined();
    });
    const upgradeBtn = screen.getByRole("button", {
      name: /Upgrade to Scale/i,
    }) as HTMLButtonElement;
    expect(upgradeBtn.disabled).toBe(true);
  });
});
