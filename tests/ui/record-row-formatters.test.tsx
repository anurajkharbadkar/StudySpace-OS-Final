import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import {
  formatCompactDuration,
  formatShortDate,
  formatShortDateTime,
  formatDayGroupLabel,
  formatRelativeMembershipEnd,
  formatPaymentMethodLabel,
  formatExpenseCategoryLabel,
} from "@/lib/domain/formatters";
import { RecordRow } from "@/components/ui/RecordRow";
import { FilterChips } from "@/components/ui/FilterChips";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";

const FORBIDDEN_GLYPHS_REGEX = /[•·✓✕→]/;

describe("Domain Formatters & Shared Mobile Record Components", () => {
  afterEach(() => {
    cleanup();
  });

  it("formats durations, short dates, payment modes, categories, and relative expiries cleanly", () => {
    expect(formatCompactDuration(45)).toBe("45m");
    expect(formatCompactDuration(200)).toBe("3h 20m");
    expect(formatCompactDuration(72759)).toBe("50d 12h");

    const ref = new Date("2026-10-13T10:00:00+05:30");
    expect(formatShortDate("2026-10-20", ref)).toBe("20 Oct");
    expect(formatShortDateTime("2026-09-21 11:20 AM", ref)).toBe("21 Sep, 11:20 AM");
    expect(formatDayGroupLabel("2026-10-13 09:00 AM", ref)).toBe("Today");
    expect(formatDayGroupLabel("2026-10-12 06:20 PM", ref)).toBe("Yesterday");
    expect(formatDayGroupLabel("2026-09-21 11:20 AM", ref)).toBe("21 Sep");

    const expSoon = formatRelativeMembershipEnd("2026-10-16", ref);
    expect(expSoon.keyValue).toBe("3");
    expect(expSoon.keyUnit).toBe("days left");
    expect(expSoon.summaryText).toBe("Expires in 3 days");

    const expFuture = formatRelativeMembershipEnd("2026-10-31", ref);
    expect(expFuture.keyValue).toBe("31 Oct");
    expect(expFuture.keyUnit).toBe("ends");

    const expired = formatRelativeMembershipEnd("2026-10-11", ref);
    expect(expired.isExpired).toBe(true);
    expect(expired.keyValue).toBe("2");
    expect(expired.keyUnit).toBe("days over");

    expect(formatPaymentMethodLabel("BANK_TRANSFER")).toBe("Bank transfer");
    expect(formatExpenseCategoryLabel("ELECTRICITY")).toBe("Electricity");
  });

  it("renders RecordRow with isolated button click vs row press and zero forbidden glyphs", () => {
    const onRowPress = vi.fn();
    const onRenew = vi.fn();

    const { container } = render(
      <RecordRow
        avatarText=""
        title="सुनील पाटील"
        status={{ tone: "warn", label: "Expiring" }}
        context={["S-041", "Monthly"]}
        keyMetric="3"
        keyUnit="days left"
        keyTone="warn"
        onPress={onRowPress}
        primaryAction={{
          label: "Renew",
          onClick: onRenew,
        }}
      />
    );

    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Renew" }));
    expect(onRenew).toHaveBeenCalledTimes(1);
    expect(onRowPress).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "सुनील पाटील" }));
    expect(onRowPress).toHaveBeenCalledTimes(1);
  });

  it("switches FilterChips and handles MobileDetailSheet More actions + confirm step", () => {
    const onChipChange = vi.fn();
    const onDangerConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <>
        <FilterChips
          value="ALL"
          onChange={onChipChange}
          options={[
            { value: "ALL", label: "All", count: 6 },
            { value: "OVER", label: "Past shift", count: 2 },
          ]}
        />
        <MobileDetailSheet
          isOpen={true}
          onClose={onClose}
          title="Priya Sharma"
          subtitle="Monthly Pass"
          fields={[
            { label: "Seat", value: "S-007", mono: true },
            { label: "Ends", value: "20 Oct" },
          ]}
          secondaryActions={[
            {
              id: "cancel-pass",
              label: "Cancel pass",
              danger: true,
              confirmTitle: "Cancel pass?",
              onClick: onDangerConfirm,
            },
          ]}
        />
      </>
    );

    fireEvent.click(screen.getByRole("button", { name: /Past shift/i }));
    expect(onChipChange).toHaveBeenCalledWith("OVER");

    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel pass" }));
    expect(onDangerConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole("button", { name: "Cancel pass" })[0]);
    expect(onDangerConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
