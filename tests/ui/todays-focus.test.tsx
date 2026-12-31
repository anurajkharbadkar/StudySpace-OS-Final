import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import React from "react";
import { TodaysFocusSection } from "@/components/dashboard/TodaysFocusSection";
import { CustomizeTilesDrawer, FocusAllDrawer } from "@/components/dashboard/DashboardSheets";
import type { FocusItem } from "@/lib/domain/dashboard-engine";
import type { DashboardTileId } from "@/types";

const SAMPLE_ITEMS: FocusItem[] = [
  {
    rule: "collect_dues",
    priority: "high",
    count: 3,
    amountPaise: 155000,
    title: "Collect dues",
    message: "₹1,550 due from 3 students",
    actionLabel: "Collect",
    actionKind: "collect_dues",
    link: "/memberships?filter=needs_action",
    dismissible: false,
    oldestTimestampMs: Date.now(),
  },
  {
    rule: "leads_new_uncontacted",
    priority: "high",
    count: 2,
    title: "New enquiries waiting",
    message: "2 new enquiries have not been contacted",
    actionLabel: "Call now",
    actionKind: "navigate",
    link: "/leads?stage=new",
    dismissible: false,
    oldestTimestampMs: Date.now(),
  },
  {
    rule: "seats_free_waitlist",
    priority: "medium",
    count: 1,
    title: "Waitlist match",
    message: "3 free seats, 1 waiting",
    actionLabel: "Assign",
    actionKind: "navigate",
    link: "/waitlist",
    dismissible: true,
    oldestTimestampMs: Date.now(),
  },
];

describe("TodaysFocusSection", () => {
  it("renders domain category labels, priority badges, row-level click action, and dismiss menu without repetitive filler", () => {
    const onRunAction = vi.fn();
    const onToggleMenu = vi.fn();
    const onSnoozeOrDismiss = vi.fn();
    const onOpenSeeAll = vi.fn();

    render(
      <TodaysFocusSection
        items={SAMPLE_ITEMS}
        totalFocusCount={8}
        hasHiddenRules={false}
        openMenuRule="seats_free_waitlist"
        onToggleMenu={onToggleMenu}
        onRunAction={onRunAction}
        onSnoozeOrDismiss={onSnoozeOrDismiss}
        onOpenSeeAll={onOpenSeeAll}
      />
    );

    expect(screen.getByText("8 open")).toBeDefined();
    expect(screen.getByText("Collect dues")).toBeDefined();
    expect(screen.getByText("New enquiries waiting")).toBeDefined();
    expect(screen.getByText("Waitlist match")).toBeDefined();
    expect(screen.queryByText(/Action needed/i)).toBeNull();

    // Clicking the CTA button fires once (does not double-trigger parent row)
    fireEvent.click(screen.getByRole("button", { name: "Collect" }));
    expect(onRunAction).toHaveBeenCalledTimes(1);
    expect(onRunAction).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);

    // Clicking snooze inside the options menu triggers snooze without calling row action
    fireEvent.click(screen.getByRole("button", { name: "Snooze 1 day" }));
    expect(onSnoozeOrDismiss).toHaveBeenCalledWith("seats_free_waitlist", "snooze1", 1);
    expect(onRunAction).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /See all/i }));
    expect(onOpenSeeAll).toHaveBeenCalledTimes(1);
  });

  it("renders calm All caught up empty state when no items need attention", () => {
    render(
      <TodaysFocusSection
        items={[]}
        totalFocusCount={0}
        hasHiddenRules={false}
        openMenuRule={null}
        onToggleMenu={vi.fn()}
        onRunAction={vi.fn()}
        onSnoozeOrDismiss={vi.fn()}
        onOpenSeeAll={vi.fn()}
      />
    );

    expect(screen.getByText("All caught up")).toBeDefined();
  });

  it("FocusAllDrawer filters by urgency chips, hides snooze links behind overflow menu, and restores snoozed rules", () => {
    const onRunAction = vi.fn();
    const onSnoozeOrDismiss = vi.fn();
    const onRestoreRule = vi.fn();
    const onClose = vi.fn();

    render(
      <FocusAllDrawer
        isOpen
        onClose={onClose}
        items={[
          ...SAMPLE_ITEMS,
          {
            rule: "low_occupancy_shift",
            priority: "low",
            count: 1,
            title: "Low shift occupancy",
            message: "Afternoon Shift is at 1% occupancy",
            actionLabel: "Review plans",
            actionKind: "navigate",
            link: "/seats",
            dismissible: true,
            oldestTimestampMs: Date.now(),
          },
        ]}
        snoozedOrDismissedRules={["quiet_students"]}
        onRunAction={onRunAction}
        onSnoozeOrDismiss={onSnoozeOrDismiss}
        onRestoreRule={onRestoreRule}
      />
    );

    // Priority filter chips render cleanly without inline snooze spam by default
    expect(screen.queryByRole("button", { name: "Snooze 1 day" })).toBeNull();
    const filterGroup = screen.getByRole("group", {
      name: /Filter focus actions by urgency/i,
    });
    fireEvent.click(within(filterGroup).getByRole("button", { name: /Follow up/i }));
    expect(screen.getByText("3 free seats, 1 waiting")).toBeDefined();
    expect(screen.queryByText("₹1,550 due from 3 students")).toBeNull();

    // Opening Options menu exposes Snooze 1 day cleanly
    fireEvent.click(screen.getByRole("button", { name: "Options for Waitlist match" }));
    fireEvent.click(screen.getByRole("button", { name: "Snooze 1 day" }));
    expect(onSnoozeOrDismiss).toHaveBeenCalledWith("seats_free_waitlist", "snooze1", 1);

    // Restore snoozed rule
    fireEvent.click(screen.getByRole("button", { name: /Restore/i }));
    expect(onRestoreRule).toHaveBeenCalledWith("quiet_students");
  });

  it("CustomizeTilesDrawer enforces min-3/max-4 explicit feedback, supports reordering & reset, and saves ordered tiles", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const available: DashboardTileId[] = [
      "collection_today",
      "dues_outstanding",
      "active_students",
      "occupancy",
      "inside_now",
      "expiring_passes",
    ];

    render(
      <CustomizeTilesDrawer
        isOpen
        onClose={onClose}
        availableTileIds={available}
        selectedTileIds={[
          "collection_today",
          "dues_outstanding",
          "active_students",
          "occupancy",
        ]}
        onSave={onSave}
      />
    );

    // Clicking an available tile at 4/4 shows explicit feedback instead of silently replacing tile 1
    fireEvent.click(screen.getByRole("button", { name: /Inside now/i }));
    expect(
      screen.getByText(/Maximum 4 tiles selected\. Remove one above first\./i)
    ).toBeDefined();

    // Remove Occupancy -> 3/4, then trying to remove another shows min-3 feedback
    fireEvent.click(screen.getByRole("button", { name: "Remove Occupancy" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Active members" }));
    expect(
      screen.getByText(/Keep at least 3 tiles on the dashboard\./i)
    ).toBeDefined();

    // Add Inside now -> 4/4, move it up one slot, and save
    fireEvent.click(screen.getByRole("button", { name: /Inside now/i }));
    fireEvent.click(screen.getByRole("button", { name: "Move Inside now up" }));
    fireEvent.click(screen.getByRole("button", { name: /Save tiles/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith([
        "collection_today",
        "dues_outstanding",
        "inside_now",
        "active_students",
      ]);
    });
  });
});
