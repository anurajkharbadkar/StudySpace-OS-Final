import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";

describe("TrialOnboardingWizard (/start-trial)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("updates live workspace preview and submits an instant free trial across 3 steps", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, redirectTo: "/dashboard" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" initialMode="TRIAL" />);

    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Vidya Study Point" },
    });
    // Auto-generated code VSP should appear in live preview
    expect(screen.getByText("VSP")).toBeDefined();

    // Tap quick city chip
    fireEvent.click(screen.getByRole("button", { name: /^Jaipur$/i }));

    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Vikram Joshi" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9876543210" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Continue to Size & Plan/i }));

    // Step 2: select capacity & plan
    fireEvent.click(screen.getByRole("button", { name: /Multi-Hall Center/i }));
    fireEvent.click(screen.getByRole("button", { name: /Growth/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Owner Login/i }));

    // Step 3: owner email & password
    fireEvent.change(screen.getByLabelText(/Owner Email/i), {
      target: { value: "vikram@vidyastudy.com" },
    });
    fireEvent.change(screen.getByLabelText(/Create Password/i), {
      target: { value: "secret1234" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Launch My Library Now/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/signup-trial",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("submits guided demo callback and renders Reference ID confirmation", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leadId: "LD-WIZARD99" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="GROWTH_999" initialMode="CALLBACK" />);

    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Pragati Reading Room" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Pune$/i }));
    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Sneha Kulkarni" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9822011223" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Continue to Size & Plan/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Confirm/i }));

    fireEvent.click(screen.getByRole("button", { name: /\+ Migrating from Excel \/ register/i }));
    fireEvent.click(screen.getByRole("button", { name: /Book Free Setup & Trial/i }));

    await waitFor(() => {
      expect(screen.getByText(/Reference ID: LD-WIZARD99/i)).toBeDefined();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/leads",
      expect.objectContaining({ method: "POST" })
    );
  });
});
