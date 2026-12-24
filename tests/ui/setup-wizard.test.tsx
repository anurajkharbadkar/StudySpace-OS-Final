import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import SetupWizardPage from "@/app/setup/page";
import { DEFAULT_TENANT_MODULES } from "@/lib/domain/workspace-modules";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => ({
    currentTenantId: "tenant-apex",
    currentRole: "OWNER",
    sessionUser: { canonicalRole: "LIBRARY_OWNER" },
    isAuthReady: true,
    retryHydration: vi.fn().mockResolvedValue(undefined),
    showToast: vi.fn(),
  }),
}));

vi.mock("@/context/TopbarActionsContext", () => ({
  useRegisterMobileActions: vi.fn(),
}));

describe("SetupWizardPage (/setup)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("places Features & modules near the end (step 8 of 9) and puts Shift-based seating toggle on Shifts and plans", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/onboarding/state") && (!init?.method || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            shiftsEnabled: true,
            modules: { ...DEFAULT_TENANT_MODULES },
            tenantName: "Apex Study Library",
            branchDefaults: {
              id: "branch-main",
              name: "Main Branch",
              code: "APX-01",
              publicSlug: "apex-main",
              address: "Pusa Road",
              phone: "9876543210",
              openingHours: "06:00 AM - 11:00 PM",
              publicStatus: "DRAFT",
            },
            summary: {
              seatCount: 40,
              studentsCount: 0,
              teamCount: 1,
              shifts: [
                { id: "sh-1", name: "Morning Shift", startTime: "06:00", endTime: "12:00" },
              ],
              plans: [
                {
                  id: "pl-1",
                  name: "Morning Monthly",
                  shiftId: "sh-1",
                  durationDays: 30,
                  price: 1200,
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.startsWith("/api/onboarding/state") && init?.method === "PATCH") {
        return new Response(
          JSON.stringify({
            success: true,
            shiftsEnabled: false,
            modules: { ...DEFAULT_TENANT_MODULES, shifts: false },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<SetupWizardPage />);

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "1.Your library",
      "Rooms and seats",
      "Shifts and plans",
      "4.Getting paid",
      "5.Your team",
      "6.Your students",
      "7.Reminders",
      "8.Features & modules",
      "9.Go live",
    ]);

    // Step 3: Shifts and plans contains Shift-based seating toggle
    fireEvent.click(tabs[2]);
    const shiftCard = await screen.findByTestId("setup-shifts-toggle-card");
    const shiftSwitch = within(shiftCard).getByRole("switch") as HTMLInputElement;
    expect(shiftSwitch.checked).toBe(true);

    fireEvent.click(shiftSwitch);
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/onboarding/state",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ modules: { shifts: false } }),
        })
      );
    });

    // Step 8: Features & modules excludes Shift-based seating to avoid duplication
    fireEvent.click(tabs[7]);
    expect(await screen.findByTestId("module-toggle-row-attendance")).toBeDefined();
    expect(screen.queryByTestId("module-toggle-row-shifts")).toBeNull();
  });
});
