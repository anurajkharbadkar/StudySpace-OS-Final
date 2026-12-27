import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { ElasticSeatCanvas } from "@/components/seats/ElasticSeatCanvas";
import { SeatGrid } from "@/components/seats/SeatGrid";
import { SeatMapInspectorPanel } from "@/components/seats/SeatMapInspectorPanel";

describe("ElasticSeatCanvas & Multi-Room SeatGrid", () => {
  it("zooms smoothly toward bounds and resets via 100% / Fit controls", () => {
    render(
      <ElasticSeatCanvas headerLeft={<span>Floor 1 Canvas</span>}>
        <div>S-001</div>
      </ElasticSeatCanvas>
    );

    const surface = screen.getByTestId("seat-canvas-surface");
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");
    expect(surface.style.transform).toContain("scale(1)");

    // Zoom in stays at 125% cleanly without jumping back mid-inspection
    fireEvent.click(screen.getByRole("button", { name: /Zoom in/i }));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("125%");
    expect(surface.style.transform).toContain("scale(1.25)");

    // Clicking Reset returns to 100%
    fireEvent.click(screen.getByRole("button", { name: /Reset zoom/i }));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");

    // Zoom out and double-click canvas to fit
    fireEvent.click(screen.getByRole("button", { name: /Zoom out/i }));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("75%");
    fireEvent.doubleClick(screen.getByTestId("seat-canvas"));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");
  });

  it("renders multiple rooms on a single floor canvas and exposes inline row/col steppers in edit mode", () => {
    const onAddRow = () => {};
    const onRemoveRow = () => {};
    const onAddCol = () => {};
    const onRemoveCol = () => {};

    render(
      <SeatGrid
        floor={1}
        seats={[]}
        layouts={[
          {
            id: "room-a",
            tenantId: "tenant-apex",
            name: "Silent Hall",
            floor: 1,
            rows: 3,
            cols: 4,
            cells: [],
            updatedAt: new Date().toISOString(),
          },
          {
            id: "room-b",
            tenantId: "tenant-apex",
            name: "Girls Reading Room",
            floor: 1,
            rows: 2,
            cols: 3,
            cells: [],
            updatedAt: new Date().toISOString(),
          },
        ]}
        statusFilter="ALL"
        onSelectSeat={() => {}}
        isEditing
        activeRoomId="room-a"
        onAddRow={onAddRow}
        onRemoveRow={onRemoveRow}
        onAddCol={onAddCol}
        onRemoveCol={onRemoveCol}
      />
    );

    expect(screen.getByTestId("room-block-room-a")).toBeDefined();
    expect(screen.getByTestId("room-block-room-b")).toBeDefined();
    expect(screen.getByRole("button", { name: /Add row to Silent Hall/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Remove column from Silent Hall/i })).toBeDefined();
    expect(screen.getAllByText("A").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("B").length).toBeGreaterThanOrEqual(1);
  });

  it("supports contained horizontally scrollable canvas without zoom overlay in edit mode", () => {
    render(
      <ElasticSeatCanvas disabledPan contained>
        <div>Wide Grid</div>
      </ElasticSeatCanvas>
    );

    const canvas = screen.getByTestId("seat-canvas");
    expect(canvas.className).toContain("overflow-x-auto");
    expect(canvas.parentElement?.className).not.toContain("-mx-8");
    expect(screen.queryByRole("button", { name: /Zoom in/i })).toBeNull();
  });

  it("supports tap-to-move on SeatGrid and synced edits in SeatMapInspectorPanel", () => {
    const onTapMoveCell = vi.fn();
    const onRenameRoom = vi.fn();
    const onChangeRoomZone = vi.fn();

    const layout = {
      id: "room-a",
      tenantId: "tenant-apex",
      name: "Main Study Hall",
      floor: 1,
      zone: "AC_SILENT",
      rows: 2,
      cols: 2,
      cells: [{ row: 0, col: 0, cellType: "SEAT" as const, seatId: "seat-1" }],
      updatedAt: new Date().toISOString(),
    };
    const seat = {
      id: "seat-1",
      tenantId: "tenant-apex",
      roomId: "room-a",
      seatCode: "A-01",
      floor: 1,
      zone: "AC_SILENT",
      rowIndex: 0,
      colIndex: 0,
      rowLabel: "A",
      isActive: true,
      type: "DEDICATED" as const,
      status: "AVAILABLE" as const,
    };

    render(
      <div>
        <SeatGrid
          floor={1}
          seats={[seat]}
          layouts={[layout]}
          statusFilter="ALL"
          onSelectSeat={() => {}}
          isEditing
          containedCanvas
          hideInlineRoomHeaderInputs
          activeBrush="MOVE"
          onTapMoveCell={onTapMoveCell}
          activeRoomId="room-a"
        />
        <SeatMapInspectorPanel
          floor={1}
          draftLayouts={[layout]}
          activeRoom={layout}
          floorSeats={[seat]}
          activeBrush="MOVE"
          moveSourceCell={{ roomId: "room-a", row: 0, col: 0 }}
          isSavingLayout={false}
          onSelectRoom={() => {}}
          onAddRoom={() => {}}
          onDeleteRoom={() => {}}
          onRenameRoom={onRenameRoom}
          onChangeRoomZone={onChangeRoomZone}
          onAddRow={() => {}}
          onRemoveRow={() => {}}
          onAddCol={() => {}}
          onRemoveCol={() => {}}
          onOpenGenerateGrid={() => {}}
          onCancelMove={() => {}}
        />
      </div>
    );

    fireEvent.click(screen.getByRole("button", { name: /Seat A-01/i }));
    expect(onTapMoveCell).toHaveBeenCalledWith("room-a", 0, 0);

    fireEvent.change(screen.getByLabelText(/Room Name/i), {
      target: { value: "Quiet Wing" },
    });
    expect(onRenameRoom).toHaveBeenCalledWith("room-a", "Quiet Wing");
    expect(screen.getByText(/Item selected — tap destination cell/i)).toBeDefined();
  });
});
