import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";

describe("TrialOnboardingWizard (/start-trial)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("completes 3-step instant free trial with operational setup on Step 2 and plans on Step 3", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, redirectTo: "/dashboard" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" initialMode="TRIAL" />);

    // Floor map preview should not be present
    expect(screen.queryByText(/Floor Map Preview/i)).toBeNull();

    // Step 1
    fireEvent.change(screen.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Vidya Study Point" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Jaipur$/i }));
    fireEvent.change(screen.getByLabelText(/Your Name/i), {
      target: { value: "Vikram Joshi" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9876543210" },
    });

    // Request Guided Demo link should exist at bottom of Step 1
    expect(
      screen.getByRole("button", { name: /Request Guided Demo/i })
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Continue to Library Setup/i }));

    // Step 2: capacity, shifts, branches, current workflow
    fireEvent.click(screen.getByRole("button", { name: /151 to 300/i }));
    fireEvent.click(screen.getByRole("button", { name: /24x7 Open/i }));
    fireEvent.click(screen.getByRole("button", { name: /2-3 Branches/i }));
    fireEvent.click(screen.getByRole("button", { name: /Excel \/ Sheets/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Plan/i }));

    // Step 3: plan selection on last page + owner login
    fireEvent.click(screen.getByRole("button", { name: /Growth/i }));
    fireEvent.change(screen.getByLabelText(/Owner Email/i), {
      target: { value: "vikram@vidyastudy.com" },
    });
    fireEvent.change(screen.getByLabelText(/Create Password/i), {
      target: { value: "secret1234" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Launch VSP Workspace/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/signup-trial",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("switches to guided demo from Step 1 link and submits with setup notes", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leadId: "LD-WIZARD99" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" initialMode="TRIAL" />);

    fireEvent.click(screen.getByRole("button", { name: /Request Guided Demo/i }));
    expect(
      screen.getByRole("heading", { name: /Book a 15-minute guided walkthrough/i })
    ).toBeDefined();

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

    fireEvent.click(screen.getByRole("button", { name: /Continue to Library Setup/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Plan/i }));

    fireEvent.click(screen.getByRole("button", { name: /Growth/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+ Migrating from Excel \/ register/i }));
    fireEvent.click(screen.getByRole("button", { name: /Book Free Setup & Demo/i }));

    await waitFor(() => {
      expect(screen.getByText(/Reference ID: LD-WIZARD99/i)).toBeDefined();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/leads",
      expect.objectContaining({ method: "POST" })
    );
  });
});
