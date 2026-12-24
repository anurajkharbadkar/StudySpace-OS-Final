import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import React from "react";
import { SetupChecklistPanel } from "@/components/dashboard/SetupChecklistPanel";
import type { SetupChecklistPayload } from "@/lib/domain/dashboard-engine";

const sampleChecklist: SetupChecklistPayload = {
  completedCount: 8,
  totalCount: 12,
  percentComplete: 85,
  requiredCompletedCount: 3,
  requiredTotalCount: 3,
  roleMode: "OWNER",
  isDismissed: false,
  nextAction: {
    id: "payment_method",
    group: "Earn",
    label: "Save UPI ID for fee collection",
    weight: 5,
    estimateMinutes: 1,
    required: false,
    completed: false,
    href: "/settings?section=general",
  },
  steps: [
    {
      id: "account_created",
      group: "Start",
      label: "Account created",
      weight: 20,
      estimateMinutes: 0,
      required: false,
      completed: true,
      href: "/dashboard",
    },
    {
      id: "branch_details",
      group: "Start",
      label: "Confirm branch address, hours & phone",
      weight: 10,
      estimateMinutes: 1,
      required: true,
      completed: true,
      href: "/settings?section=branches",
    },
    {
      id: "add_seats",
      group: "Start",
      label: "Build rooms & seats",
      weight: 10,
      estimateMinutes: 2,
      required: true,
      completed: true,
      href: "/seats/builder",
    },
    {
      id: "shifts_plans",
      group: "Start",
      label: "Confirm shifts & plan rates",
      weight: 10,
      estimateMinutes: 1,
      required: true,
      completed: true,
      href: "/settings?section=shifts",
    },
    {
      id: "payment_method",
      group: "Earn",
      label: "Save UPI ID for fee collection",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: false,
      href: "/settings?section=general",
    },
    {
      id: "add_student",
      group: "Earn",
      label: "Admit first student",
      weight: 15,
      estimateMinutes: 2,
      required: false,
      completed: true,
      href: "/admissions/new",
    },
    {
      id: "first_payment",
      group: "Earn",
      label: "Record first fee payment",
      weight: 10,
      estimateMinutes: 1,
      required: false,
      completed: true,
      href: "/payments",
    },
    {
      id: "first_checkin",
      group: "Run",
      label: "Record first attendance check-in",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: true,
      href: "/attendance",
    },
    {
      id: "reminders",
      group: "Run",
      label: "Enable fee reminders",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: false,
      href: "/notices",
    },
    {
      id: "team_invited",
      group: "Run",
      label: "Invite desk or team staff",
      weight: 5,
      estimateMinutes: 1,
      required: false,
      completed: true,
      href: "/settings?section=team",
    },
    {
      id: "gate_qr",
      group: "Grow",
      label: "Open Gate QR poster",
      weight: 2,
      estimateMinutes: 1,
      required: false,
      completed: false,
      href: "/settings?section=branches",
    },
    {
      id: "public_page",
      group: "Grow",
      label: "Publish library public page",
      weight: 3,
      estimateMinutes: 2,
      required: false,
      completed: false,
      href: "/settings?section=branches",
    },
  ],
};

describe("SetupChecklistPanel — Hierarchical Drawer Checklist", () => {
  it("renders a slim bar and opens structured Up Next, Remaining, and collapsible Completed sections inside Drawer", () => {
    render(
      <SetupChecklistPanel
        checklist={sampleChecklist}
        tenantId="tenant-apex"
        userRole="OWNER"
        onRefreshDashboard={vi.fn()}
      />
    );

    expect(screen.getByText(/Up next: Save UPI ID for fee collection/i)).toBeDefined();
    expect(screen.getByText(/4 remaining/i)).toBeDefined();
    expect(screen.queryByText(/~\d+\s*min/i)).toBeNull();

    // Open structured Drawer
    fireEvent.click(screen.getByRole("button", { name: /Checklist \(8\/12\)/i }));

    const dialog = screen.getByRole("dialog", { name: /Library setup/i });
    expect(dialog).toBeDefined();
    expect(within(dialog).getByText(/Up next/i)).toBeDefined();
    expect(within(dialog).getByText(/Remaining \(3\)/i)).toBeDefined();
    expect(within(dialog).getByText(/Enable fee reminders/i)).toBeDefined();
    expect(within(dialog).queryByText(/~\d+\s*min/i)).toBeNull();

    // Completed milestones stay collapsed cleanly by default without strikethrough clutter
    expect(within(dialog).queryByText(/Confirm branch address, hours & phone/i)).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: /Completed \(8\)/i }));
    const completedItem = within(dialog).getByText(/Confirm branch address, hours & phone/i);
    expect(completedItem).toBeDefined();
    expect(completedItem.className).not.toContain("line-through");
  });
});
