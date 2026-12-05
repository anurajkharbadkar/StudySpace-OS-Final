import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { ElasticSeatCanvas } from "@/components/seats/ElasticSeatCanvas";
import { SeatGrid } from "@/components/seats/SeatGrid";

describe("ElasticSeatCanvas & Multi-Room SeatGrid", () => {
  it("zooms smoothly toward bounds and resets via Fit controls", () => {
    render(
      <ElasticSeatCanvas headerLeft={<span>Floor 1 Canvas</span>}>
        <div>S-001</div>
      </ElasticSeatCanvas>
    );

    const surface = screen.getByTestId("seat-canvas-surface");
    expect(screen.queryByRole("button", { name: /Reset zoom/i })).toBeNull();
    expect(surface.style.transform).toContain("scale(1)");

    // Zoom in stays at 1.25 cleanly without jumping back mid-inspection
    fireEvent.click(screen.getByRole("button", { name: /Zoom in/i }));
    expect(surface.style.transform).toContain("scale(1.25)");

    // Clicking Fit returns to scale(1)
    fireEvent.click(screen.getByRole("button", { name: /Fit canvas/i }));
    expect(surface.style.transform).toContain("scale(1)");

    // Zoom out and double-click canvas to fit
    fireEvent.click(screen.getByRole("button", { name: /Zoom out/i }));
    expect(surface.style.transform).toContain("scale(0.75)");
    fireEvent.doubleClick(screen.getByTestId("seat-canvas"));
    expect(surface.style.transform).toContain("scale(1)");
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
  });
});
