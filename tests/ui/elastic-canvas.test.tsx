import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import React from "react";
import { ElasticSeatCanvas } from "@/components/seats/ElasticSeatCanvas";

describe("ElasticSeatCanvas", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("zooms in and out elastically and auto-returns to 100% original shape", () => {
    vi.useFakeTimers();

    render(
      <ElasticSeatCanvas>
        <div>S-001</div>
      </ElasticSeatCanvas>
    );

    const surface = screen.getByTestId("seat-canvas-surface");
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");
    expect(surface.style.transform).toContain("scale(1)");

    // Zoom in
    fireEvent.click(screen.getByRole("button", { name: /Zoom in/i }));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("125%");
    expect(surface.style.transform).toContain("scale(1.25)");

    // Auto-returns to 100% after elastic settle window
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");
    expect(surface.style.transform).toContain("scale(1)");

    // Zoom out and double-click to immediately snap back
    fireEvent.click(screen.getByRole("button", { name: /Zoom out/i }));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("75%");
    fireEvent.doubleClick(screen.getByTestId("seat-canvas"));
    expect(screen.getByRole("button", { name: /Reset zoom/i }).textContent).toContain("100%");
  });
});
