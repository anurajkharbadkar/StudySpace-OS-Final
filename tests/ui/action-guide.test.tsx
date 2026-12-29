import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { FilterChips } from "@/components/ui/FilterChips";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TableActionPill } from "@/components/ui/DataTable";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { EditStudentModal } from "@/components/students/StudentActionModals";
import { getAppNavItems } from "@/lib/domain/app-nav";
import type { Student } from "@/types";

const BASE_STUDENT: Student = {
  id: "stu-guide-1",
  tenantId: "tenant-apex",
  studentCode: "APX-2001",
  fullName: "Kunal Mehra",
  phone: "+91 97110 99887",
  email: "",
  examTarget: "",
  joinDate: "2026-10-01",
  status: "EXPIRED",
};

describe("Action Guide & Guiding Dot Trail", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("FilterChips renders semantic guiding dots when dotTone is set and highlights guidedValue", () => {
    const { container } = render(
      <FilterChips
        ariaLabel="Filter students"
        value="ALL"
        guidedValue="NEEDS_ACTION"
        onChange={vi.fn()}
        options={[
          { value: "ALL", label: "All", count: 12 },
          { value: "NEEDS_ACTION", label: "Needs action", count: 5, dotTone: "red" },
          { value: "EXPIRING", label: "Expiring", count: 2, dotTone: "amber" },
        ]}
      />
    );

    expect(container.querySelector(".bg-bad-dot")).not.toBeNull();
    expect(container.querySelector(".bg-warn-dot")).not.toBeNull();
    const guidedBtn = screen.getByRole("button", { name: /Needs action/i });
    expect(guidedBtn.className).toContain("ring-2");
  });

  it("MobileDetailSheet renders guiding dot inside guided primaryAction", () => {
    const { container } = render(
      <MobileDetailSheet
        isOpen={true}
        onClose={vi.fn()}
        title="Kunal Mehra"
        subtitle="Monthly Pass"
        fields={[{ label: "Seat", value: "S-041", mono: true }]}
        primaryAction={{
          label: "Renew Plan",
          dotTone: "red",
          dotPulse: true,
          onClick: vi.fn(),
        }}
      />
    );

    expect(screen.getByRole("button", { name: "Renew Plan" })).toBeDefined();
    expect(container.querySelector(".motion-safe\\:animate-ping")).not.toBeNull();
  });

  it("EditStudentModal guides staff directly to missing mandatory fields when guideMissing is true", () => {
    render(
      <EditStudentModal
        isOpen={true}
        onClose={vi.fn()}
        student={BASE_STUDENT}
        guideMissing={true}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText(/to finish this profile/i)).toBeDefined();
    expect(screen.getByText(/target exam \/ goal/i)).toBeDefined();

    const examTrigger = screen.getByRole("button", { name: /Exam Target/i });
    fireEvent.click(examTrigger);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /UPSC Civil Services/i }));

    expect(screen.queryByText(/to finish this profile/i)).toBeNull();
  });

  it("getAppNavItems prioritizes red dot on Students when studentsNeedsActionCount > 0", () => {
    const items = getAppNavItems({
      isPlatformAdmin: false,
      locale: "en",
      labels: {
        home: "Dashboard",
        members: "Students",
        seats: "Seat Map",
        attendance: "Gate Check-In",
        money: "Payments",
        reports: "Reports",
        settings: "Settings",
      },
      hasPermission: () => true,
      expiringMembershipsCount: 2,
      studentsNeedsActionCount: 4,
      leadsDueCount: 0,
      currentlyInsideCount: 0,
      duesOutstandingCount: 0,
    });

    const studentsItem = items.find((i) => i.href === "/students");
    expect(studentsItem?.dotVariant).toBe("red");
    expect(studentsItem?.dotLabel).toBe("4 need action");
  });

  it("SegmentedControl and TableActionPill render top-right guiding dots when dotTone is set", () => {
    const { container } = render(
      <>
        <SegmentedControl
          variant="underline"
          ariaLabel="Payments tabs"
          value="ledger"
          onChange={vi.fn()}
          options={[
            { value: "ledger", label: "Payments Ledger" },
            { value: "dues", label: "Dues & Reminders", count: 3, dotTone: "red" },
          ]}
        />
        <TableActionPill label="Check out" showChevron dotTone="amber" onClick={vi.fn()} />
      </>
    );

    expect(container.querySelector(".bg-bad-dot")).not.toBeNull();
    expect(container.querySelector(".bg-warn-dot")).not.toBeNull();
  });
});
