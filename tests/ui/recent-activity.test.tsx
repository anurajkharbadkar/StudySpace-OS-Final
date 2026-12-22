import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import { RecentActivitySection } from "@/components/dashboard/RecentActivitySection";
import type { DashboardActivityItem } from "@/lib/domain/dashboard-engine";

const BASE_NOW_MS = Date.parse("2026-12-22T16:00:00Z");

const SAMPLE_ACTIVITIES: DashboardActivityItem[] = [
  {
    id: "act-1",
    kind: "SYSTEM",
    title: "Generated 10 lockers on Floor 1 (L-)",
    context: "By Anuraj",
    statusLabel: "SETTINGS UPDATE",
    tone: "neutral",
    timestamp: "2026-12-22T15:48:00Z",
    link: "/lockers",
  },
  {
    id: "act-2",
    kind: "SYSTEM",
    title: "Anuraj updated their profile photo and details",
    context: "By Anuraj",
    statusLabel: "SETTINGS UPDATE",
    tone: "neutral",
    timestamp: "2026-12-22T14:00:00Z",
    link: "/settings",
  },
  {
    id: "act-3",
    kind: "PAYMENT",
    title: "Arjun Kumar",
    context: "APX-2026-041 | UPI",
    statusLabel: "Payment",
    tone: "ok",
    amountPaise: 150000,
    timestamp: "2026-12-21T10:30:00Z",
    link: "/payments",
  },
];

describe("RecentActivitySection", () => {
  it("humanizes system labels, renders relative timestamps and amounts, and links rows cleanly", () => {
    const { container } = render(
      <RecentActivitySection
        items={SAMPLE_ACTIVITIES}
        referenceNowMs={BASE_NOW_MS}
      />
    );

    expect(screen.getByText("3 recent")).toBeDefined();
    expect(screen.getByText("Lockers")).toBeDefined();
    expect(screen.getByText("Profile")).toBeDefined();
    expect(screen.getByText("Payment")).toBeDefined();
    expect(screen.queryByText("SETTINGS UPDATE")).toBeNull();
    expect(screen.getByText("12m ago")).toBeDefined();
    expect(screen.getByText("2h ago")).toBeDefined();
    expect(screen.getByText("₹1,500.00")).toBeDefined();
    expect(container.textContent).not.toMatch(/[•·✓✕→]/);
  });
});
