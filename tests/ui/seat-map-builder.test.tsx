import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { SeatMapBuilder } from "@/components/seats/SeatMapBuilder";
import { Step3SeatPicker } from "@/components/admissions/Step3SeatPicker";
import type { RoomLayout, Seat, Shift } from "@/types";

describe("SeatMapBuilder & Dynamic Multi-Floor Step3SeatPicker", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("walks through Floors -> Rooms -> Seat Count / Dimensions -> Review & submits APPLY_BLUEPRINT", async () => {
    const onCancel = vi.fn();
    const onSuccess = vi.fn();
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          branchId: "br-main",
          layouts: [],
          floors: [1, 2],
          seatsCount: 32,
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <SeatMapBuilder
        tenantId="tenant-apex"
        branchId="br-main"
        branchName="Main Branch"
        existingLayouts={[]}
        existingSeats={[]}
        occupiedSeatCountsByRoom={{}}
        onCancel={onCancel}
        onSuccess={onSuccess}
      />
    );

    // Step 1: Add Floor 2 via bottom "+ Add floor" button and add a 2nd room on Floor 1
    fireEvent.click(screen.getByRole("button", { name: /^Add floor$/i }));
    fireEvent.click(
      screen.getByRole("button", { name: "Increase rooms on Floor 1" })
    );

    expect(screen.getByText("2 floors")).toBeTruthy();
    expect(screen.getAllByText("Floor 2").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Next: Room Sizing/i }));

    // Step 2: Configure Room 1 by Seat Count (20) and switch to Dimensions on Floor 2
    const seatCountInput = screen.getByLabelText(/Seats in/i) as HTMLInputElement;
    fireEvent.change(seatCountInput, { target: { value: "20" } });
    expect(screen.getByText(/Auto-fits cleanly as/i).textContent).toMatch(
      /\d+ rows x \d+ seats\/row/i
    );

    // Switch Floor 2 tab and switch sizing mode to By Dimensions (2x3 = 6)
    fireEvent.click(screen.getAllByRole("button", { name: "Floor 2" })[0]);
    fireEvent.click(screen.getByRole("tab", { name: /By Dimensions/i }));
    fireEvent.change(screen.getByLabelText(/Rows \(A–Z\)/i), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText(/Seats per Row/i), {
      target: { value: "3" },
    });
    expect(screen.getAllByText(/6 seats/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(
      screen.getByRole("button", { name: /Next: Review & Numbering/i })
    );

    // Step 3: Defaults to Row & Column; submit Create Seat Map
    expect(screen.getByText("Row & Column")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Create Seat Map/i }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/seats/layout",
      expect.objectContaining({
        method: "POST",
      })
    );
    const sentBody = JSON.parse(
      String((fetchSpy.mock.calls[0]?.[1] as RequestInit)?.body)
    );
    expect(sentBody.action).toBe("APPLY_BLUEPRINT");
    expect(sentBody.numberingMode).toBe("ROW_COL");
    expect(sentBody.floors).toHaveLength(2);
    expect(sentBody.floors[0].rooms).toHaveLength(2);
  });

  it("warns and blocks seat blueprint creation when projected seats exceed opted plan maxSeats", () => {
    render(
      <SeatMapBuilder
        tenantId="tenant-starter"
        branchId="br-main"
        branchName="Main Branch"
        existingLayouts={[]}
        existingSeats={[]}
        occupiedSeatCountsByRoom={{}}
        maxSeats={100}
        planName="Starter"
        otherBranchesSeatCount={0}
        onCancel={vi.fn()}
        onSuccess={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Next: Room Sizing/i }));
    const seatCountInput = screen.getByLabelText(/Seats in/i) as HTMLInputElement;
    fireEvent.change(seatCountInput, { target: { value: "120" } });

    expect(screen.getByRole("alert").textContent).toMatch(/Starter supports up to 100 active seats/i);
    expect(screen.getByRole("link", { name: /Upgrade plan/i }).getAttribute("href")).toBe("/subscription");

    fireEvent.click(screen.getByRole("button", { name: /Next: Review & Numbering/i }));
    const submitBtn = screen.getByRole("button", { name: /Create Seat Map/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
  });

  it("Step3SeatPicker dynamically renders Floor 3 and room sections", () => {
    const onSelectFloor = vi.fn();
    const onSelectSeat = vi.fn();
    const shift: Shift = {
      id: "sh-1",
      name: "Morning Shift",
      code: "MORN",
      startTime: "06:00 AM",
      endTime: "02:00 PM",
    };
    const layouts: RoomLayout[] = [
      {
        id: "rm-f3",
        tenantId: "t1",
        name: "Silent Attic",
        floor: 3,
        zone: "WOMEN_ONLY",
        rows: 1,
        cols: 2,
        cells: [
          { row: 0, col: 0, cellType: "SEAT", seatId: "s-301" },
          { row: 0, col: 1, cellType: "SEAT", seatId: "s-302" },
        ],
        updatedAt: "",
      },
    ];
    const seats: Seat[] = [
      {
        id: "s-101",
        seatCode: "A-01",
        floor: 1,
        type: "DEDICATED",
        status: "AVAILABLE",
      },
      {
        id: "s-301",
        roomId: "rm-f3",
        seatCode: "F3-A-01",
        floor: 3,
        zone: "WOMEN_ONLY",
        type: "DEDICATED",
        status: "AVAILABLE",
      },
      {
        id: "s-302",
        roomId: "rm-f3",
        seatCode: "F3-A-02",
        floor: 3,
        zone: "WOMEN_ONLY",
        type: "DEDICATED",
        status: "OCCUPIED",
      },
    ];

    render(
      <Step3SeatPicker
        seats={seats}
        layouts={layouts}
        shift={shift}
        floor={3}
        onSelectFloor={onSelectFloor}
        selectedSeatId="s-301"
        onSelectSeat={onSelectSeat}
      />
    );

    expect(screen.getByTestId("seat-picker-floor-1")).toBeTruthy();
    expect(screen.getByTestId("seat-picker-floor-3")).toBeTruthy();
    expect(screen.getByText("Silent Attic")).toBeTruthy();
    expect(screen.getByText(/Showing Floor 3 \(2 stations\)/i)).toBeTruthy();
    expect(screen.getAllByText("Women-Only Zone").length).toBeGreaterThanOrEqual(1);
  });
});
