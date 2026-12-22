import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { LiveNowSection } from "@/components/dashboard/LiveNowSection";
import type { LiveNowPayload } from "@/lib/domain/dashboard-engine";

const SAMPLE_LIVE: LiveNowPayload = {
  inside: 6,
  capacity: 80,
  occupancyPercent: 8,
  overstayCount: 6,
  freeSeats: { "shift-morning": 73, "shift-afternoon": 74 },
  shifts: [
    {
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      freeSeats: 73,
      occupiedSeats: 2,
      totalSeats: 80,
    },
    {
      shiftId: "shift-afternoon",
      shiftName: "Afternoon Shift",
      freeSeats: 74,
      occupiedSeats: 1,
      totalSeats: 80,
    },
    {
      shiftId: "shift-evening",
      shiftName: "Evening Shift",
      freeSeats: 74,
      occupiedSeats: 1,
      totalSeats: 80,
    },
    {
      shiftId: "shift-fullday",
      shiftName: "Full Day Pass",
      freeSeats: 73,
      occupiedSeats: 2,
      totalSeats: 80,
    },
  ],
};

describe("LiveNowSection", () => {
  it("renders hall capacity, interactive overstay trigger, 2-column shift cards, and retry control", () => {
    const onOpenOverstay = vi.fn();
    const onRetryRefresh = vi.fn();

    render(
      <LiveNowSection
        live={SAMPLE_LIVE}
        updatedText="Updated just now"
        refreshError
        onRetryRefresh={onRetryRefresh}
        onOpenOverstay={onOpenOverstay}
      />
    );

    expect(screen.getByText("8% full")).toBeDefined();
    expect(screen.getByText("74 open")).toBeDefined();
    expect(screen.getByText("Morning Shift")).toBeDefined();
    expect(screen.getByText("Full Day Pass")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /6 overstay/i }));
    expect(onOpenOverstay).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Refresh failed, retry/i }));
    expect(onRetryRefresh).toHaveBeenCalledTimes(1);
  });
});
