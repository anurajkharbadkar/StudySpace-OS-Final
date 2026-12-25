import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import SetupWizardPage from "@/app/setup/page";
import { GuidedSeatSetup } from "@/components/setup/GuidedSeatSetup";
import { DEFAULT_TENANT_MODULES } from "@/lib/domain/workspace-modules";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => ({
    seats: [],
    shifts: [
      { id: "sh-1", name: "Morning Shift", code: "MORN", startTime: "06:00 AM", endTime: "12:00 PM" },
    ],
    plans: [
      {
        id: "pl-1",
        name: "Morning Monthly",
        shiftId: "sh-1",
        durationDays: 30,
        basePrice: 1200,
        seatingType: "DEDICATED",
      },
    ],
    students: [],
    branches: [{ id: "branch-main", name: "Main Branch", code: "APX-01", isDefault: true }],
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

      if (url.startsWith("/api/settings") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            shiftsEnabled: false,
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
        "/api/settings",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ shiftsEnabled: false }),
        })
      );
    });

    // Step 8: Features & modules excludes Shift-based seating to avoid duplication
    fireEvent.click(tabs[7]);
    expect(await screen.findByTestId("module-toggle-row-attendance")).toBeDefined();
    expect(screen.queryByTestId("module-toggle-row-shifts")).toBeNull();
  });

  it("adapts steps 1, 2, 8, and 9 to the Starter (BASIC) plan quotas and module entitlements", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/onboarding/state")) {
        return new Response(
          JSON.stringify({
            shiftsEnabled: true,
            modules: {
              ...DEFAULT_TENANT_MODULES,
              attendance: false,
              lockers: false,
              waitlist: false,
              publicPage: false,
              studentApp: false,
            },
            subscription: {
              tier: "BASIC",
              code: "STARTER_499",
              planName: "Starter",
              billingCycle: "MONTHLY",
              maxSeats: 100,
              maxBranches: 1,
              activeBranchesCount: 1,
              activeSeatsCount: 40,
              addons: [],
            },
            onboarding: {
              seatCountPreset: "151-300",
              branchCountPreset: "2-3 Branches",
            },
            tenantName: "Starter Reading Room",
            branchDefaults: {
              id: "branch-main",
              name: "Main Branch",
              code: "SRR-01",
              publicSlug: "starter-main",
              address: "Pusa Road",
              phone: "9876543210",
              openingHours: "06:00 AM - 11:00 PM",
              publicStatus: "DRAFT",
            },
            summary: {
              seatCount: 40,
              studentsCount: 0,
              teamCount: 1,
              shifts: [],
              plans: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<SetupWizardPage />);

    // SubpageHeader shows opted Starter plan and Step 1 flags multi-branch upgrade
    expect(await screen.findByText(/Step 1 of 9 — Starter plan/i)).toBeDefined();
    expect(screen.getByText(/Starter plan includes 1 branch/i)).toBeDefined();

    const tabs = await screen.findAllByRole("tab");

    // Step 2 shows seat quota + warning for 151-300 signup selection
    fireEvent.click(tabs[1]);
    expect(await screen.findByText(/40 \/ 100 workspace seats used/i)).toBeDefined();
    expect(screen.getByText(/you selected 151-300 seats during signup/i)).toBeDefined();

    // Step 8 locks Growth+ & Scale modules cleanly
    fireEvent.click(tabs[7]);
    const attRow = await screen.findByTestId("module-toggle-row-attendance");
    expect((within(attRow).getByRole("switch") as HTMLInputElement).disabled).toBe(true);
    expect(within(attRow).getByRole("link", { name: /Upgrade plan/i })).toBeDefined();

    const leadsRow = screen.getByTestId("module-toggle-row-leads");
    expect((within(leadsRow).getByRole("switch") as HTMLInputElement).disabled).toBe(false);

    // Step 9 replaces Gate QR / Showcase publish with clear plan upgrade prompts
    fireEvent.click(tabs[8]);
    expect(await screen.findByText(/90-second anti-proxy QR gate check-in unlocks on Growth/i)).toBeDefined();
    expect(screen.getByText(/Live public showcase and self-admission link are included on Growth/i)).toBeDefined();
  });

  it("shows multi-branch Scale controls when user opted for Scale (ENTERPRISE)", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/onboarding/state")) {
        return new Response(
          JSON.stringify({
            shiftsEnabled: true,
            modules: { ...DEFAULT_TENANT_MODULES },
            subscription: {
              tier: "ENTERPRISE",
              code: "SCALE_1999",
              planName: "Scale",
              billingCycle: "ANNUAL",
              maxSeats: 1000,
              maxBranches: 5,
              activeBranchesCount: 2,
              activeSeatsCount: 180,
              addons: ["WHATSAPP_PACK", "REGISTER_MIGRATION"],
            },
            tenantName: "Scale Study Chain",
            branchDefaults: {
              id: "branch-main",
              name: "Main Branch",
              code: "SSC-01",
              publicSlug: "scale-main",
              address: "MG Road",
              phone: "9876543210",
              openingHours: "24x7 Open",
              publicStatus: "DRAFT",
            },
            summary: {
              seatCount: 90,
              studentsCount: 0,
              teamCount: 1,
              shifts: [],
              plans: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<SetupWizardPage />);
    expect(await screen.findByText(/Step 1 of 9 — Scale plan/i)).toBeDefined();
    expect(screen.getByText(/2 of 5 branches active/i)).toBeDefined();

    const tabs = await screen.findAllByRole("tab");
    fireEvent.click(tabs[8]);
    expect(await screen.findByText(/Multi-branch Workspace/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /^Publish$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Open poster/i })).toBeDefined();
  });

  it("invites staff inline on Step 5 without leaving the setup wizard", async () => {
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
              shifts: [],
              plans: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("/api/staff") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            user: { fullName: "Priya Verma", email: "priya@apex.in" },
            temporaryPassword: "TEMP-9021",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<SetupWizardPage />);
    const tabs = await screen.findAllByRole("tab");
    fireEvent.click(tabs[4]);

    const inviteBtn = await screen.findByRole("button", { name: /Invite staff/i });
    fireEvent.click(inviteBtn);

    fireEvent.change(screen.getByLabelText(/Staff full name/i), {
      target: { value: "Priya Verma" },
    });
    fireEvent.change(screen.getByLabelText(/Staff email or 10-digit mobile/i), {
      target: { value: "priya@apex.in" },
    });
    fireEvent.change(screen.getByLabelText(/Initial password \(optional\)/i), {
      target: { value: "OwnerInit#88" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send invite/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/staff",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"password":"OwnerInit#88"'),
        })
      );
    });
    expect(await screen.findByText(/Login ready for Priya Verma/i)).toBeDefined();
    expect(screen.getByText(/TEMP-9021/i)).toBeDefined();
  });

  it("spoon-feeds Floors -> Rooms -> Sizing (paired in 2s by default) in Step 2 and renders SeatGrid preview without numbering/review tabs", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/onboarding/state")) {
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
              seatCount: 0,
              studentsCount: 0,
              teamCount: 1,
              shifts: [],
              plans: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("/api/seats/layout") && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ layouts: [], occupiedSeatCountsByRoom: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.startsWith("/api/seats/layout") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            branchId: "branch-main",
            layouts: [],
            floors: [1],
            seatsCount: 24,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<SetupWizardPage />);
    const tabs = await screen.findAllByRole("tab");
    fireEvent.click(tabs[1]);

    // 1. Ask floors
    expect(
      await screen.findByRole("heading", { name: /How many floors does your library have/i })
    ).toBeDefined();
    expect(screen.queryByRole("tab", { name: /Review/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Skip step/i })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));

    // 2. Ask rooms on Floor 1 -> shows floor visual indicator + select 2 Rooms
    expect(
      await screen.findByRole("heading", { name: /How many rooms on Floor 1/i })
    ).toBeDefined();
    const floorGroup = screen.getByRole("group", { name: /Floor progress/i });
    expect(within(floorGroup).getByRole("button", { name: /^Floor 1$/i }).getAttribute("aria-current")).toBe("step");
    fireEvent.click(screen.getByRole("button", { name: /^2 Rooms$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));

    // 3. Size Floor 1: both rooms appear in accordion with only 1 expanded at once
    expect(
      await screen.findByRole("heading", { name: /Size Floor 1/i })
    ).toBeDefined();
    const room1Btn = screen.getByRole("button", { name: /Room 1/i });
    const room2Btn = screen.getByRole("button", { name: /Room 2/i });
    expect(room1Btn.getAttribute("aria-expanded")).toBe("true");
    expect(room2Btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(room1Btn);
    expect(room1Btn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(room2Btn);
    expect(room1Btn.getAttribute("aria-expanded")).toBe("false");
    expect(room2Btn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByText(/Study Zone/i)).toBeNull();
    expect(screen.queryByText(/Auto-layout:/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Build & Preview Map/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/seats/layout",
        expect.objectContaining({ method: "POST" })
      );
    });
    const postCall = fetchSpy.mock.calls.find(
      ([u, i]) =>
        typeof u === "string" &&
        u.startsWith("/api/seats/layout") &&
        (i as RequestInit | undefined)?.method === "POST"
    );
    const body = JSON.parse(String((postCall?.[1] as RequestInit)?.body || "{}")) as {
      floors: Array<{ rooms: Array<{ aisleAfterCols?: number[] }> }>;
    };
    expect(body.floors[0].rooms[0].aisleAfterCols).toEqual([2, 4]);

    // Renders exact SeatGrid preview from seat map module
    expect(await screen.findByTestId("guided-seat-preview")).toBeDefined();
    expect(screen.getByTestId("seat-grid")).toBeDefined();
  });

  it("shows seat-map-skeleton while layouts load and renders matched server seats after APPLY_BLUEPRINT", async () => {
    const sampleSeat = {
      id: "srv-seat-1",
      tenantId: "tenant-apex",
      branchId: "branch-main",
      seatCode: "A1",
      floor: 1,
      rowIndex: 0,
      colIndex: 0,
      zone: "AC_SILENT" as const,
      type: "DEDICATED" as const,
      status: "AVAILABLE" as const,
      isActive: true,
    };
    const sampleLayout = {
      id: "srv-room-1",
      tenantId: "tenant-apex",
      branchId: "branch-main",
      name: "Floor 1 — Study Hall",
      floor: 1,
      zone: "AC_SILENT" as const,
      rows: 1,
      cols: 1,
      updatedAt: new Date().toISOString(),
      cells: [
        {
          id: "srv-cell-1",
          roomId: "srv-room-1",
          row: 0,
          col: 0,
          cellType: "SEAT" as const,
          seatId: "srv-seat-1",
        },
      ],
    };

    const { rerender } = render(
      <GuidedSeatSetup
        tenantId="tenant-apex"
        branchId="branch-main"
        branchName="Main Branch"
        existingLayouts={[]}
        existingSeats={[sampleSeat]}
        occupiedSeatCountsByRoom={{}}
        isLoadingMap
      />
    );

    // 1. Skeleton renders while layout hydration is pending
    expect(screen.getByTestId("guided-seat-preview")).toBeDefined();
    expect(screen.getByTestId("seat-map-skeleton")).toBeDefined();
    expect(screen.queryByTestId("seat-grid")).toBeNull();

    // 2. Once layouts arrive, skeleton clears and SeatGrid displays the room seats
    rerender(
      <GuidedSeatSetup
        tenantId="tenant-apex"
        branchId="branch-main"
        branchName="Main Branch"
        existingLayouts={[sampleLayout]}
        existingSeats={[sampleSeat]}
        occupiedSeatCountsByRoom={{}}
        isLoadingMap={false}
      />
    );

    expect(screen.queryByTestId("seat-map-skeleton")).toBeNull();
    expect(screen.getByTestId("seat-grid")).toBeDefined();
    expect(screen.getByRole("button", { name: /Seat A1/i })).toBeDefined();

    // 3. Reconfigure -> Build & Preview Map renders server-matched layouts + seats
    vi.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          branchId: "branch-main",
          layouts: [sampleLayout],
          seats: [sampleSeat],
          floors: [1],
          seatsCount: 1,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    fireEvent.click(screen.getByRole("button", { name: /Reconfigure/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Build & Preview Map/i }));

    expect(await screen.findByTestId("seat-grid")).toBeDefined();
    expect(screen.getByRole("button", { name: /Seat A1/i })).toBeDefined();
  });
});
