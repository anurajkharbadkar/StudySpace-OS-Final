import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { SummaryStrip } from "@/components/ui/SummaryStrip";
import { ControlsRow } from "@/components/ui/ControlsRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { formatPaise, formatWholeRupees } from "@/lib/money";
import StudentsDirectoryPage from "@/app/students/page";
import MembershipsPage from "@/app/memberships/page";
import PaymentsPage from "@/app/payments/page";
import ExpensesPage from "@/app/expenses/page";
import AttendanceTerminalPage from "@/app/attendance/page";
import { Download } from "lucide-react";

const FORBIDDEN_GLYPHS_REGEX = /[•·✓✕→]/;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/students",
  useSearchParams: () => new URLSearchParams(),
}));

function renderModule(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <LanguageProvider>
        <StudySpaceProvider>{ui}</StudySpaceProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

describe("Module Page Anatomy Spec (SummaryStrip, ControlsRow, ResultLine, Whole Rupees)", () => {
  afterEach(() => {
    cleanup();
  });

  it("formats whole rupees for lists/summaries and preserves paise decimals for detail views", () => {
    expect(formatWholeRupees(1370000)).toBe("₹13,700");
    expect(formatWholeRupees(0)).toBe("₹0");
    expect(formatPaise(1370000)).toBe("₹13,700.00");
  });

  it("renders SummaryStrip without borders/cards and opens Breakdown sheet on tap", () => {
    const { container } = render(
      <SummaryStrip
        mainLabel="Total collected"
        mainValue="₹13,700"
        secondary={[
          { label: "cash", value: "₹5,000" },
          { label: "due", value: "₹1,200", tone: "bad" },
        ]}
        desktopItems={[
          { label: "Total Collected", value: "₹13,700" },
          { label: "Cash Drawer", value: "₹5,000" },
          { label: "Pending Dues", value: "₹1,200", tone: "bad" },
        ]}
        breakdownTitle="Collections Breakdown"
        breakdownRows={[
          { label: "Total Collected", value: "₹13,700.00" },
          { label: "Cash Drawer", value: "₹5,000.00" },
        ]}
      />
    );

    const section = container.querySelector("section")!;
    expect(section.className).toContain("border-b");
    expect(section.className).not.toContain("rounded-");
    expect(section.className).not.toContain("bg-white");
    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);

    fireEvent.click(
      screen.getByRole("button", { name: /Open Collections Breakdown breakdown/i })
    );
    expect(screen.getByRole("dialog", { name: /Collections Breakdown/i })).toBeDefined();
    expect(screen.getByText("₹13,700.00")).toBeDefined();
  });

  it("renders ControlsRow, ResultLine, and PageHeader overflow menu cleanly", () => {
    const onExport = vi.fn();
    const onFilter = vi.fn();

    const { container } = render(
      <>
        <PageHeader
          title="Payments"
          overflowItems={[
            { id: "export", label: "Export Payments CSV", icon: Download, onClick: onExport },
          ]}
        />
        <ControlsRow
          searchQuery=""
          onSearchChange={vi.fn()}
          searchPlaceholder="Search receipts..."
          chips={[
            { value: "OVER", label: "Needs action", count: 2, dotTone: "red" },
            { value: "CASH", label: "Cash", count: 5 },
          ]}
          filterValue="ALL"
          onFilterChange={onFilter}
          resultCount={7}
          resultNoun="receipts"
          sortValue="default"
          onSortChange={vi.fn()}
          sortOptions={[{ key: "default", label: "Newest first" }]}
        />
      </>
    );

    expect(screen.getByText("7")).toBeDefined();
    expect(screen.getByText(/receipts/i)).toBeDefined();
    expect(screen.queryByText(/Sorted by:/i)).toBeNull();
    expect(screen.getByRole("button", { name: /Sorted by: Newest first/i })).toBeDefined();
    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /More actions/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Export Payments CSV/i }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it("removes duplicated headings, Showing N text, and legacy banners across all 5 list modules", () => {
    const modules = [
      <StudentsDirectoryPage key="students" />,
      <MembershipsPage key="memberships" />,
      <PaymentsPage key="payments" />,
      <ExpensesPage key="expenses" />,
      <AttendanceTerminalPage key="attendance" />,
    ];

    for (const mod of modules) {
      const { container } = renderModule(mod);
      expect(screen.queryByText(/Transaction Ledger/i)).toBeNull();
      expect(screen.queryByText(/Currently Inside Library/i)).toBeNull();
      expect(screen.queryByText(/Showing \d+/i)).toBeNull();
      expect(screen.queryByText(/active over 45m/i)).toBeNull();
      expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
      cleanup();
    }
  });
});
