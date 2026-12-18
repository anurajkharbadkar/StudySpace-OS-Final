import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import { DismissibleBanner } from "@/components/ui/DismissibleBanner";

describe("DismissibleBanner", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders notice with action and dismisses cleanly on click, persisting in sessionStorage", () => {
    render(
      <DismissibleBanner
        storageKey="test_notice_1"
        dismissLabel="Dismiss pending admissions notice"
        action={<a href="/admissions">Review in Admissions</a>}
      >
        1 self-admission request awaits desk approval.
      </DismissibleBanner>
    );

    expect(
      screen.getByText(/1 self-admission request awaits desk approval/i)
    ).toBeDefined();
    expect(screen.getByText("Review in Admissions")).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss pending admissions notice" })
    );

    expect(
      screen.queryByText(/1 self-admission request awaits desk approval/i)
    ).toBeNull();
    expect(window.sessionStorage.getItem("test_notice_1")).toBe("1");
  });
});
