import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import { ActionInboxSection } from "@/components/dashboard/ActionInboxSection";
import { TodayRegisterCard } from "@/components/dashboard/TodayRegisterCard";
import type {
  DashboardUpcomingItem,
  FocusItem,
} from "@/lib/domain/dashboard-engine";

const FOCUS_ITEMS: FocusItem[] = [
  {
    rule: "collect_dues",
    priority: "high",
    count: 2,
    amountPaise: 120000,
    title: "Collect dues",
    message: "₹1,200 due from 2 students",
    actionLabel: "Collect",
    actionKind: "collect_dues",
    link: "/memberships?filter=needs_action",
    dismissible: false,
    oldestTimestampMs: Date.now(),
  },
  {
    rule: "overstay",
    priority: "high",
    count: 1,
    title: "Still inside",
    message: "1 student still inside past shift",
    actionLabel: "Check out",
    actionKind: "check_out",
    link: "/attendance",
    dismissible: false,
    oldestTimestampMs: Date.now(),
  },
];

const UPCOMING_ITEMS: DashboardUpcomingItem[] = [
  {
    id: "up-1",
    kind: "EXPIRING",
    studentId: "stu-1",
    title: "Riya Sharma",
    subtitle: "Monthly Pass",
    badgeLabel: "2d left",
    tone: "warn",
    dateIso: "2026-12-27",
    link: "/students/stu-1",
  },
];

describe("ActionInboxSection & TodayRegisterCard", () => {
  it("filters between All, Dues & Renewals, and Approvals & Ops without duplicating items", () => {
    render(
      <ActionInboxSection
        focusItems={FOCUS_ITEMS}
        allFocusItems={FOCUS_ITEMS}
        upcomingItems={UPCOMING_ITEMS}
        pendingAdmissionsCount={2}
        pendingRequestsCount={1}
        hasHiddenRules={false}
        openMenuRule={null}
        onToggleMenu={vi.fn()}
        onRunAction={vi.fn()}
        onSnoozeOrDismiss={vi.fn()}
        onOpenSeeAll={vi.fn()}
      />
    );

    expect(screen.getByText(/2 self-enrollments waiting for confirmation/i)).toBeDefined();
    expect(screen.getByText(/1 student portal request awaiting reply/i)).toBeDefined();
    expect(screen.getByText(/₹1,200 due from 2 students/i)).toBeDefined();

    // Switch to Dues & Renewals tab
    fireEvent.click(screen.getByRole("tab", { name: /Dues & Renewals/i }));
    expect(screen.getByText(/₹1,200 due from 2 students/i)).toBeDefined();
    expect(screen.getByText("Riya Sharma")).toBeDefined();
    expect(screen.queryByText(/self-enrollments waiting/i)).toBeNull();

    // Switch to Approvals & Ops tab
    fireEvent.click(screen.getByRole("tab", { name: /Approvals & Ops/i }));
    expect(screen.getByText(/2 self-enrollments waiting for confirmation/i)).toBeDefined();
    expect(screen.getByText(/1 student still inside past shift/i)).toBeDefined();
    expect(screen.queryByText(/₹1,200 due from 2 students/i)).toBeNull();
  });

  it("renders TodayRegisterCard with Cash/UPI/Card+Bank breakdown and closing badge", () => {
    render(
      <TodayRegisterCard
        totalCollectionPaise={450000}
        cashPaise={150000}
        upiPaise={250000}
        cardPaise={30000}
        bankPaise={20000}
        isRegisterClosed={false}
      />
    );

    expect(screen.getByText("₹4,500.00")).toBeDefined();
    expect(screen.getByText("₹1,500.00")).toBeDefined();
    expect(screen.getByText("₹2,500.00")).toBeDefined();
    expect(screen.getByText("₹500.00")).toBeDefined();
    expect(screen.getByText("Open")).toBeDefined();
    expect(screen.getByRole("link", { name: /Daily closing/i })).toBeDefined();
  });
});
