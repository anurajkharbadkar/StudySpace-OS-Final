import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { ShiftsAndPlansCard } from "@/components/settings/ShiftsAndPlansCard";
import { Step2PlanShift } from "@/components/admissions/Step2PlanShift";
import { Step3SeatPicker } from "@/components/admissions/Step3SeatPicker";
import type { Branch, MembershipPlan, Seat, Shift } from "@/types";

const BRANCHES: Branch[] = [
  {
    id: "br-1",
    tenantId: "tenant-1",
    name: "Main Branch",
    code: "APX-01",
    isDefault: true,
    isActive: true,
    address: "Pune",
    phone: "9876543210",
    receiptPrefix: "APX",
    gracePeriodDays: 5,
    expiringWindowDays: 7,
    seatHoldMinutes: 30,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const SHIFTS: Shift[] = [
  {
    id: "shift-morn",
    code: "MORN",
    name: "Morning",
    startTime: "06:00 AM",
    endTime: "02:00 PM",
    crossesMidnight: false,
    isActive: true,
  },
  {
    id: "shift-night",
    code: "NIGHT",
    name: "Night Owl",
    startTime: "10:00 PM",
    endTime: "06:00 AM",
    crossesMidnight: true,
    isActive: true,
  },
  {
    id: "shift-old",
    code: "OLD",
    name: "Archived Slot",
    startTime: "12:00 PM",
    endTime: "04:00 PM",
    crossesMidnight: false,
    isActive: false,
  },
];

const PLANS: MembershipPlan[] = [
  {
    id: "plan-morn",
    name: "Monthly Morning",
    durationDays: 30,
    basePrice: 1200,
    basePricePaise: 120000,
    depositPaise: 30000,
    registrationFeePaise: 15000,
    maxPauseDays: 5,
    seatType: "RESERVED",
    shiftId: "shift-morn",
    shiftName: "Morning",
    billingMode: "CALENDAR_MONTH",
    proRataFirstMonth: true,
    roundingRule: "NEAREST_RUPEE",
    popular: true,
    isActive: true,
  },
  {
    id: "plan-float",
    name: "Flexible Day Pass",
    durationDays: 30,
    basePrice: 800,
    basePricePaise: 80000,
    maxPauseDays: 0,
    seatType: "ROTATIONAL",
    billingMode: "FIXED_DAYS",
    isActive: true,
  },
  {
    id: "plan-archived",
    name: "Legacy Trial",
    durationDays: 7,
    basePrice: 250,
    basePricePaise: 25000,
    maxPauseDays: 0,
    isActive: false,
  },
];

describe("Shifts & Plans Management & Admissions Guardrails", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders shifts and plans CRUD drawers, submits custom shift and plan with deposit & registration fee", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
    );
    vi.stubGlobal("fetch", fetchMock);
    const onRefresh = vi.fn(async () => {});
    const showToast = vi.fn();

    const { container } = render(
      <ShiftsAndPlansCard
        shifts={SHIFTS}
        plans={PLANS}
        branches={BRANCHES}
        students={[]}
        canModifySettings={true}
        canManagePlans={true}
        currentTenantId="tenant-1"
        currentRole="OWNER"
        onRefresh={onRefresh}
        showToast={showToast}
      />
    );

    expect(screen.getByRole("heading", { name: /Shift Schedules/i })).toBeDefined();
    expect(screen.getByRole("heading", { name: /Membership Plans & Pricing/i })).toBeDefined();
    expect(screen.getAllByText(/Monthly Morning/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Legacy Trial/i)).toBeNull();

    // Open Add Shift Drawer and submit
    fireEvent.click(screen.getByRole("button", { name: /Add Shift/i }));
    fireEvent.change(screen.getByLabelText(/Shift Name/i), {
      target: { value: "Early Bird" },
    });
    fireEvent.change(screen.getByLabelText(/Shift Code/i), {
      target: { value: "EARLY" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save Shift/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({ method: "POST" })
      );
    });

    // Open Add Plan Drawer and submit with deposit & registration fee
    fireEvent.click(screen.getByRole("button", { name: /Add Plan/i }));
    fireEvent.change(screen.getByLabelText(/Plan Name/i), {
      target: { value: "Quarterly Pro" },
    });
    fireEvent.click(screen.getByRole("button", { name: /90 Days/i }));
    fireEvent.change(screen.getByLabelText(/Default Deposit/i), {
      target: { value: "500" },
    });
    fireEvent.change(screen.getByLabelText(/Registration Fee/i), {
      target: { value: "250" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Plan/i }));

    await waitFor(() => {
      const planCall = fetchMock.mock.calls.find((c) => c[0] === "/api/plans");
      expect(planCall).toBeDefined();
      const body = JSON.parse(String((planCall![1] as RequestInit).body));
      expect(body.name).toBe("Quarterly Pro");
      expect(body.durationDays).toBe(90);
      expect(body.depositPaise).toBe(50000);
      expect(body.registrationFeePaise).toBe(25000);
    });

    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });

  it("enforces bound shift lock on Step2PlanShift and filters mismatched seat types on Step3SeatPicker", () => {
    const onSelectPlan = vi.fn();
    const onSelectShift = vi.fn();

    render(
      <Step2PlanShift
        plans={PLANS.filter((p) => p.isActive !== false)}
        shifts={SHIFTS.filter((s) => s.isActive !== false)}
        selectedPlanId="plan-morn"
        onSelectPlan={onSelectPlan}
        selectedShiftId="shift-morn"
        onSelectShift={onSelectShift}
        startDate="2026-10-16"
        onChangeStartDate={vi.fn()}
      />
    );

    const lockedNightBtn = screen.getByTestId("shift-card-shift-night") as HTMLButtonElement;
    expect(lockedNightBtn.disabled).toBe(true);
    expect(screen.getByTestId("computed-end-date").textContent).toBe("2026-10-31");

    const seats: Seat[] = [
      { id: "s1", seatCode: "S-001", floor: 1, type: "RESERVED", zone: "AC_SILENT", status: "AVAILABLE" },
      { id: "s2", seatCode: "S-002", floor: 1, type: "ROTATIONAL", zone: "GENERAL_NON_AC", status: "AVAILABLE" },
    ];

    render(
      <Step3SeatPicker
        seats={seats}
        shift={SHIFTS[0]}
        floor={1}
        onSelectFloor={vi.fn()}
        selectedSeatId=""
        onSelectSeat={vi.fn()}
        requiredSeatType="RESERVED"
      />
    );

    expect((screen.getByTestId("picker-seat-S-001") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByTestId("picker-seat-S-002") as HTMLButtonElement).disabled).toBe(true);
  });
});
