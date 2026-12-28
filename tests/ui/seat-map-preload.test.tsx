import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import SeatMapPage from "@/app/seats/page";
import { Step3SeatPicker } from "@/components/admissions/Step3SeatPicker";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";
import type { RoomLayout, Seat } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function makeSeat(id: string, seatCode: string): Seat {
  return {
    id,
    tenantId: "tenant-apex",
    branchId: "br-main",
    seatCode,
    floor: 1,
    zone: "SILENT_AC",
    rowLabel: seatCode.split("-")[0] || "A",
    type: "DEDICATED",
    status: "AVAILABLE",
    isActive: true,
  };
}

const sampleSeats: Seat[] = [
  makeSeat("seat-1", "A-1"),
  makeSeat("seat-2", "A-2"),
  makeSeat("seat-3", "A-3"),
  makeSeat("seat-4", "A-4"),
];

const savedLayouts: RoomLayout[] = [
  {
    id: "room-alpha",
    tenantId: "tenant-apex",
    branchId: "br-main",
    name: "Room Alpha",
    floor: 1,
    zone: "SILENT_AC",
    rows: 1,
    cols: 2,
    displayOrder: 0,
    updatedAt: "2026-01-01T00:00:00.000Z",
    cells: [
      { row: 0, col: 0, cellType: "SEAT", seatId: "seat-1" },
      { row: 0, col: 1, cellType: "SEAT", seatId: "seat-2" },
    ],
  },
  {
    id: "room-beta",
    tenantId: "tenant-apex",
    branchId: "br-main",
    name: "Room Beta",
    floor: 1,
    zone: "SILENT_AC",
    rows: 1,
    cols: 2,
    displayOrder: 1,
    updatedAt: "2026-01-01T00:00:00.000Z",
    cells: [
      { row: 0, col: 0, cellType: "SEAT", seatId: "seat-3" },
      { row: 0, col: 1, cellType: "SEAT", seatId: "seat-4" },
    ],
  },
];

const mockStudySpaceState = vi.fn();

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => mockStudySpaceState(),
  useOptionalStudySpace: () => mockStudySpaceState(),
}));

describe("Seat map pre-load skeleton vs derived fallback", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockStudySpaceState.mockReturnValue({
      seats: sampleSeats,
      shifts: [{ id: "sh-1", name: "Full Day", startTime: "06:00", endTime: "23:00", hours: 17 }],
      shiftsEnabled: false,
      modules: { lockers: true, waitlist: true },
      students: [],
      branches: [{ id: "br-main", name: "Main Branch", isDefault: true, isActive: true }],
      currentBranchId: "br-main",
      setCurrentBranchId: vi.fn(),
      selectedShiftId: "sh-1",
      setSelectedShiftId: vi.fn(),
      selectedFloor: 1,
      setSelectedFloor: vi.fn(),
      toggleSeatMaintenance: vi.fn(),
      reassignSeat: vi.fn(),
      getSeatForShift: (seat: Seat) => seat,
      currentTenantId: "tenant-apex",
      tenantMeta: { id: "tenant-apex", name: "Apex", code: "APX", receiptPrefix: "R" },
      currentRole: "OWNER",
      hasUserPermission: () => true,
      retryHydration: vi.fn(),
      isHydrating: false,
      isAuthReady: true,
      showToast: vi.fn(),
    });
  });

  it("shows seat-map-skeleton instead of derived single-room fallback while /api/seats/layout is pending, then swaps cleanly to saved multi-room layout", async () => {
    let resolveLayout!: (res: Response) => void;
    const layoutPromise = new Promise<Response>((resolve) => {
      resolveLayout = resolve;
    });

    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/api/seats/layout")) {
        return layoutPromise;
      }
      if (url.includes("/api/lockers")) {
        return Promise.resolve(
          new Response(JSON.stringify({ lockers: [{ id: "l-1" }] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ waitlist: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    render(
      <TopbarActionsProvider>
        <SeatMapPage />
      </TopbarActionsProvider>
    );

    // While /api/seats/layout is in flight, skeleton is shown and derived fallback is NOT flashed
    expect(screen.getByTestId("seat-map-skeleton")).toBeTruthy();
    expect(screen.queryByText(/Main Study Hall/i)).toBeNull();

    // Resolve saved multi-room layout
    resolveLayout(
      new Response(
        JSON.stringify({
          layouts: savedLayouts,
          floors: [1],
          occupiedSeatCountsByRoom: {},
          occupiedSeatCodes: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    await waitFor(() => {
      expect(screen.queryByTestId("seat-map-skeleton")).toBeNull();
    });
    expect(screen.getAllByText("Room Alpha").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Room Beta").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Main Study Hall/i)).toBeNull();
  });

  it("falls back to derived layout only AFTER /api/seats/layout settles with zero saved layouts", async () => {
    vi.spyOn(global, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.includes("/api/seats/layout")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ layouts: [], floors: [1] }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ lockers: [], waitlist: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    });

    render(
      <TopbarActionsProvider>
        <SeatMapPage />
      </TopbarActionsProvider>
    );

    await waitFor(() => {
      expect(screen.queryByTestId("seat-map-skeleton")).toBeNull();
    });
    expect(screen.getAllByText(/Main Study Hall/i).length).toBeGreaterThanOrEqual(1);
  });

  it("shows seat-map-skeleton in Step3SeatPicker while layouts are loading", () => {
    const { rerender } = render(
      <Step3SeatPicker
        seats={sampleSeats}
        layouts={[]}
        isLoadingLayouts={true}
        floor={1}
        onSelectFloor={vi.fn()}
        selectedSeatId=""
        onSelectSeat={vi.fn()}
      />
    );

    expect(screen.getByTestId("seat-map-skeleton")).toBeTruthy();
    expect(screen.queryByText(/Main Study Hall/i)).toBeNull();

    rerender(
      <Step3SeatPicker
        seats={sampleSeats}
        layouts={savedLayouts}
        isLoadingLayouts={false}
        floor={1}
        onSelectFloor={vi.fn()}
        selectedSeatId=""
        onSelectSeat={vi.fn()}
      />
    );

    expect(screen.queryByTestId("seat-map-skeleton")).toBeNull();
    expect(screen.getByText("Room Alpha")).toBeTruthy();
    expect(screen.getByText("Room Beta")).toBeTruthy();
  });
});
