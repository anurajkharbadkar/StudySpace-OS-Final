import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import { TrialOnboardingWizard } from "@/components/onboarding/TrialOnboardingWizard";

describe("TrialOnboardingWizard (/start-trial)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("collects Mobile/Email + Password on Step 1, supports Other shift on Step 2, and launches from Plan Step 3", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, redirectTo: "/dashboard" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" />);

    // No city picker chips
    expect(screen.queryByRole("button", { name: /^Pune$/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Jaipur$/i })).toBeNull();

    // Step 1: Library, City, Name, Mobile/Email, Password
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

    // Step 2: Other shift reveals custom input
    fireEvent.click(screen.getByRole("button", { name: /Other Custom schedule/i }));
    fireEvent.change(screen.getByLabelText(/Custom shift schedule/i), {
      target: { value: "4 shifts 6am-10pm" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue to Plan & Launch/i }));

    // Step 3: Plan selection only + Launch
    expect(screen.queryByLabelText(/Create Password/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Growth/i }));
    fireEvent.click(screen.getByRole("button", { name: /Launch VSP Workspace/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/auth/signup-trial",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  it("opens simple Guided Demo popup modal when clicking Request Guided Demo link", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, leadId: "LD-POPUP99" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<TrialOnboardingWizard initialPlan="DEMO" />);

    fireEvent.click(screen.getByRole("button", { name: /Request Guided Demo/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    const modal = within(dialog);
    expect(modal.getByText(/Request a Guided Demo/i)).toBeDefined();

    fireEvent.change(modal.getByLabelText(/Your Name/i), {
      target: { value: "Sneha Kulkarni" },
    });
    fireEvent.change(modal.getByLabelText(/WhatsApp \/ Mobile/i), {
      target: { value: "9822011223" },
    });
    fireEvent.change(modal.getByLabelText(/Library \/ Abhyasika Name/i), {
      target: { value: "Pragati Reading Room" },
    });
    fireEvent.change(modal.getByLabelText(/^City$/i), {
      target: { value: "Pune" },
    });

    fireEvent.click(modal.getByRole("button", { name: /^Request Guided Demo$/i }));

    await waitFor(() => {
      expect(modal.getByText(/Reference ID: LD-POPUP99/i)).toBeDefined();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/leads",
      expect.objectContaining({ method: "POST" })
    );
  });
});
