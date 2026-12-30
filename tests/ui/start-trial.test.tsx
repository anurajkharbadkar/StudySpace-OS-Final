import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";
import { WorkspaceModulesPanel } from "@/components/ui/WorkspaceModulesPanel";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { DEFAULT_TENANT_MODULES } from "@/lib/domain/workspace-modules";
import RequestDemoPage from "@/app/request-demo/page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

describe("TrialOnboardingWizard (/start-trial)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("collects Mobile/Email + Password on Step 1, configures library on Step 2, and launches from Plan Step 3", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, redirectTo: "/setup" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" />);

    expect(screen.queryByRole("button", { name: /^Pune$/i })).toBeNull();
    const demoLink = screen.getByRole("link", { name: /Request Guided Demo/i });
    expect(demoLink.getAttribute("href")).toBe("/request-demo");

    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Vidya Study Point" },
    });
    fireEvent.change(screen.getByLabelText(/^City$/i), {
      target: { value: "Jaipur" },
    });
    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Vikram Joshi" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile \/ Email/i), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText(/Create Password/i), {
      target: { value: "secret1234" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Continue to Library Setup/i }));

    fireEvent.click(screen.getByRole("button", { name: /Other Custom schedule/i }));
    fireEvent.change(screen.getByLabelText(/Custom shift schedule/i), {
      target: { value: "4 shifts 6am-10pm" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue to Plan & Launch/i }));

    expect(screen.queryByLabelText(/Create Password/i)).toBeNull();
    expect(screen.queryByText(/Choose your features/i)).toBeNull();
    expect(screen.queryByText(/14-Day Free Trial/i)).toBeNull();
    expect(screen.getByText(/1 branch, up to 70 seats \(expandable at ₹10\/seat\)/i)).toBeDefined();
    expect(screen.getByText(/1 branch, up to 120 seats \(expandable at ₹10\/seat\)/i)).toBeDefined();
    expect(screen.getByText(/Up to 5 branches and 350 total seats/i)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /Growth/i }));
    expect(screen.getByRole("button", { name: /Pay ₹999\.00 & Launch VSP/i })).toBeDefined();

    // Switch to Quarterly (-10%) and confirm 10% discounted monthly rates & 3-month total
    fireEvent.click(screen.getByRole("tab", { name: /Quarterly \(-10%\)/i }));
    expect(screen.getByText("₹449")).toBeDefined();
    expect(screen.getByText("₹899")).toBeDefined();
    expect(screen.getByText("₹1,799")).toBeDefined();
    expect(screen.getByText("₹2,697/qtr")).toBeDefined();
    expect(screen.getByText(/Total payable: ₹2,697\.00/i)).toBeDefined();

    // Check "Need more seats?" and slide to +20 extra seats (+₹200/mo * 3 = +₹600/qtr)
    fireEvent.click(
      screen.getByRole("checkbox", { name: /Need more seats on Growth\?/i })
    );
    const seatSlider = screen.getByRole("slider", {
      name: /Extra seats slider for Growth/i,
    });
    fireEvent.change(seatSlider, { target: { value: "20" } });
    expect(screen.getByText("₹1,099")).toBeDefined();
    expect(screen.getByText("₹3,297/qtr")).toBeDefined();
    expect(screen.getByText(/Total payable: ₹3,297\.00/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Pay ₹3,297\.00 & Launch VSP/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/signup-trial",
        expect.objectContaining({ method: "POST" })
      );
    });
    const postInit = fetchSpy.mock.calls[0]?.[1] as { body?: string } | undefined;
    const postedBody = JSON.parse(postInit?.body || "{}") as {
      billingCycle?: string;
      extraSeats?: number;
      shiftPattern?: string;
      customShiftText?: string;
      branchCount?: string;
      currentSystem?: string;
      modules?: Record<string, boolean>;
    };
    expect(postedBody.billingCycle).toBe("QUARTERLY");
    expect(postedBody.extraSeats).toBe(20);
    expect(postedBody.shiftPattern).toBe("OTHER");
    expect(postedBody.customShiftText).toBe("4 shifts 6am-10pm");
    expect(postedBody.branchCount).toBe("1 Branch");
    expect(postedBody.currentSystem).toBe("Paper Register");
    expect(postedBody.modules?.shifts).toBe(true);
    expect(postedBody.modules?.attendance).toBe(false);
    expect(postedBody.modules?.leads).toBe(false);
    expect(postedBody.modules?.financeControls).toBe(false);
    expect(postedBody.modules?.expenses).toBe(true);
  });

  it("renders WorkspaceModulesPanel with inline spinner inside active switch while loading", () => {
    render(
      <WorkspaceModulesPanel
        modules={{ ...DEFAULT_TENANT_MODULES, attendance: false }}
        busyKey="attendance"
        onToggle={vi.fn()}
      />
    );

    const row = screen.getByTestId("module-toggle-row-attendance");
    const switchEl = within(row).getByRole("switch") as HTMLInputElement;
    expect(switchEl.disabled).toBe(true);
    expect(row.querySelector(".animate-spin")).not.toBeNull();

    const lockersRow = screen.getByTestId("module-toggle-row-lockers");
    expect((within(lockersRow).getByRole("switch") as HTMLInputElement).disabled).toBe(true);
    expect(lockersRow.querySelector(".animate-spin")).toBeNull();
  });

  it("renders dedicated /request-demo page and submits to /api/leads", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leadId: "LD-PAGE99" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<RequestDemoPage />);

    expect(screen.getByRole("heading", { name: /Request a Guided Demo/i })).toBeDefined();

    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Sneha Kulkarni" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9822011223" },
    });
    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Pragati Reading Room" },
    });
    fireEvent.change(screen.getByLabelText(/^City$/i), {
      target: { value: "Pune" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Request Guided Demo/i }));

    await waitFor(() => {
      expect(screen.getByText(/Reference ID: LD-PAGE99/i)).toBeDefined();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/leads",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("renders native OAuth href for single-click navigation and resets spinner cleanly on browser pageshow", async () => {
    render(<GoogleSignInButton mode="login" tenantCode="apx" />);

    const link = screen.getByRole("link", { name: /Continue with Google/i }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/api/auth/google/start?mode=login&tenantCode=APX");
    expect(link.getAttribute("aria-disabled")).toBe("false");

    fireEvent.click(link);
    expect(link.getAttribute("aria-disabled")).toBe("true");
    expect(link.querySelector(".animate-spin")).not.toBeNull();

    // Simulate returning via browser Back / closing Google auth (bfcache pageshow)
    fireEvent(window, new Event("pageshow"));
    await waitFor(() => {
      expect(link.getAttribute("aria-disabled")).toBe("false");
    });
    expect(link.querySelector(".animate-spin")).toBeNull();
  });
});
