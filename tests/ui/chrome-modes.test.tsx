import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import AppShell from "@/components/layout/AppShell";
import { useRegisterMobileActions, type ChromeMode } from "@/context/TopbarActionsContext";
import SettingsPage from "@/app/settings/page";
import NewAdmissionPage from "@/app/admissions/new/page";

const mockPathname = vi.fn(() => "/seats");
const mockSearchParamsGet = vi.fn((_key: string): string | null => null);

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: () => ({
    get: (k: string) => mockSearchParamsGet(k),
  }),
}));

const baseContext = {
  expiringMembershipsCount: 0,
  currentlyInsideCount: 0,
  duesOutstandingCount: 0,
  currentTenantId: "tenant-apex",
  tenantMeta: {
    id: "tenant-apex",
    name: "Apex Study Library",
    code: "APX",
    receiptPrefix: "APX",
    isActive: true,
  },
  isHydrating: false,
  hydrationError: null,
  retryHydration: vi.fn(),
  isAuthReady: true,
  branches: [
    {
      id: "branch-1",
      tenantId: "tenant-apex",
      name: "Main Branch",
      code: "APX-01",
      isActive: true,
      seatNumberingMode: "ROW_COL",
    },
  ],
  currentBranchId: "branch-1",
  setCurrentBranchId: vi.fn(),
  sessionUser: {
    id: "usr-owner",
    fullName: "Anuraj",
    email: "anuraj@apexstudy.com",
    phone: "9876543210",
    tenantId: "tenant-apex",
    role: "OWNER",
    canonicalRole: "LIBRARY_OWNER",
    defaultBranchId: "branch-1",
    branchAccessMode: "ALL",
    permissionOverrides: {},
    effectivePermissions: ["TENANT_MANAGE", "SETTINGS_MODIFY", "STUDENT_ADMIT", "SEAT_LAYOUT_EDIT"],
    authenticatedByCookie: true,
  },
  currentRole: "OWNER",
  hasUserPermission: vi.fn(() => true),
  occupiedSeatsCount: 0,
  totalSeatsCount: 24,
  shifts: [
    {
      id: "shift-1",
      name: "Morning",
      code: "MORN",
      startTime: "06:00 AM",
      endTime: "02:00 PM",
      basePricePaise: 120000,
      isActive: true,
    },
  ],
  plans: [
    {
      id: "plan-1",
      name: "Monthly Pass",
      code: "MON",
      durationDays: 30,
      pricePaise: 150000,
      isActive: true,
    },
  ],
  students: [],
  seats: [],
  payments: [],
  expenses: [],
  dailyClosings: [],
  dailyClosingMeta: null,
  refreshDailyClosing: vi.fn(),
  submitServerDailyClosing: vi.fn(),
  todayCollectionTotalPaise: 0,
  todayCashTotalPaise: 0,
  todayUpiTotalPaise: 0,
  duesOutstandingTotalPaise: 0,
  setActiveReceipt: vi.fn(),
  exportCsv: vi.fn(),
  selectedShiftId: "shift-1",
  setSelectedShiftId: vi.fn(),
  logout: vi.fn(),
  showToast: vi.fn(),
  clearToast: vi.fn(),
  toast: null,
  activeReceipt: null,
  formatPaise: (p: number) => `₹${Math.round(p / 100)}`,
  canAccessStaffConsole: true,
};

const mockUseStudySpace = vi.fn(() => baseContext);

vi.mock("@/context/StudySpaceContext", () => ({
  useStudySpace: () => mockUseStudySpace(),
  useOptionalStudySpace: () => mockUseStudySpace(),
}));

vi.mock("@/context/ThemeContext", () => ({
  useTheme: () => ({ theme: "light", setTheme: vi.fn() }),
}));

vi.mock("@/context/LanguageContext", () => ({
  useLanguage: () => ({
    locale: "en",
    setLocale: vi.fn(),
    t: {
      nav: {
        home: "Home",
        members: "Students",
        seats: "Seats",
        money: "Money",
        more: "More",
      },
      settings: {
        appearanceTitle: "Appearance & Language",
        appearanceSubtitle: "Theme and display language",
        themeLabel: "Theme",
        languageLabel: "Language",
      },
    },
  }),
}));

function ChromeModeProbe({ mode }: { mode: ChromeMode }) {
  useRegisterMobileActions({ chromeMode: mode }, [mode]);
  return <div>Focused Content</div>;
}

describe("AppShell chromeMode behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.mockReturnValue("/seats");
    mockSearchParamsGet.mockReturnValue(null);
    mockUseStudySpace.mockReturnValue(baseContext);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ users: [], branches: baseContext.branches, roles: [], rules: [] }),
    }) as unknown as typeof fetch;
  });

  it("hides Sidebar, TopNavbar, and MobileBottomNav in fullscreen mode", () => {
    const { container } = render(
      <AppShell>
        <ChromeModeProbe mode="fullscreen" />
      </AppShell>
    );

    expect(screen.getByText("Focused Content")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Toggle navigation menu/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Home$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Dashboard$/i })).toBeNull();
    expect(container.querySelector(".xl\\:pl-64")).toBeNull();
  });

  it("keeps desktop TopNavbar hidden below lg and omits MobileBottomNav in focused-mobile mode", () => {
    const { container } = render(
      <AppShell>
        <ChromeModeProbe mode="focused-mobile" />
      </AppShell>
    );

    expect(screen.getByText("Focused Content")).toBeDefined();
    const menuBtn = screen.getByRole("button", { name: /Toggle navigation menu/i });
    const topbarWrapper = menuBtn.closest("header")?.parentElement;
    expect(topbarWrapper?.className).toContain("hidden lg:block");
    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).toBeNull();
    expect(screen.getByRole("link", { name: /^Dashboard$/i })).toBeDefined();
  });

  it("treats /leads/[id] as a detail subpage hiding TopNavbar and MobileBottomNav", () => {
    mockPathname.mockReturnValue("/leads/lead-1");
    render(
      <AppShell>
        <div>Lead Detail</div>
      </AppShell>
    );

    expect(screen.getByText("Lead Detail")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Toggle navigation menu/i })).toBeNull();
    expect(screen.queryByRole("navigation", { name: /Mobile bottom navigation/i })).toBeNull();
  });

  it("switches SettingsPage into focused-mobile mode when opening a section and restores default on back", () => {
    mockPathname.mockReturnValue("/settings");
    const { container } = render(
      <AppShell>
        <SettingsPage />
      </AppShell>
    );

    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).not.toBeNull();
    const settingsHeading = screen.getAllByRole("heading", { name: /^Settings$/i });
    expect(settingsHeading.length).toBeGreaterThanOrEqual(1);

    // Click Appearance & Language section tab
    const appearanceTabs = screen.getAllByRole("tab", { name: /Appearance/i });
    fireEvent.click(appearanceTabs[0]);

    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).toBeNull();
    const menuBtn = screen.getByRole("button", { name: /Toggle navigation menu/i });
    expect(menuBtn.closest("header")?.parentElement?.className).toContain("hidden lg:block");

    // Verify focused detail uses unified sticky h-14 SubpageHeader back button
    const backBtn = screen.getByRole("button", { name: /^Settings$/i });
    expect(backBtn.closest("header")?.className).toContain("h-14");
    expect(backBtn.closest("header")?.className).toContain("border-b border-line");
    fireEvent.click(backBtn);
    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).not.toBeNull();
  });

  it("renders focused mobile Back link and hides MobileBottomNav on /admissions/new", () => {
    mockPathname.mockReturnValue("/admissions/new");
    const { container } = render(
      <AppShell>
        <NewAdmissionPage />
      </AppShell>
    );

    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).toBeNull();
    const backLink = screen.getByRole("link", { name: /^Back$/i });
    expect(backLink.getAttribute("href")).toBe("/students");
    expect(backLink.closest("header")?.className).toContain("h-14");
  });

  it("does not crash on /admissions/new when plans or shifts are empty", () => {
    mockPathname.mockReturnValue("/admissions/new");
    mockUseStudySpace.mockReturnValue({
      ...baseContext,
      plans: [],
      shifts: [],
      isHydrating: false,
    });
    const { container } = render(
      <AppShell>
        <NewAdmissionPage />
      </AppShell>
    );

    expect(container.querySelector('nav[aria-label="Mobile bottom navigation"]')).toBeNull();
    expect(screen.getByRole("link", { name: /^Back$/i })).toBeDefined();
  });

  it("scopes plans, layouts, and seats to one explicit target branch on /admissions/new when All Branches is selected", () => {
    mockPathname.mockReturnValue("/admissions/new");
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ layouts: [] }),
    }) as unknown as typeof fetch;
    global.fetch = fetchSpy;

    mockUseStudySpace.mockReturnValue({
      ...baseContext,
      currentBranchId: "ALL",
      branches: [
        ...baseContext.branches,
        {
          id: "branch-2",
          tenantId: "tenant-apex",
          name: "FC Road Branch",
          code: "APX-02",
          isActive: true,
          seatNumberingMode: "ROW_COL",
        },
      ],
    });

    render(
      <AppShell>
        <NewAdmissionPage />
      </AppShell>
    );

    expect(screen.getByText("Enrolling at Branch")).toBeDefined();
    expect(fetchSpy).toHaveBeenCalledWith("/api/seats/layout?branchId=branch-1");

    const branchSelect = screen.getByTestId("admissions-branch-select");
    fireEvent.click(branchSelect);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /FC Road Branch/i }));
    expect(fetchSpy).toHaveBeenCalledWith("/api/seats/layout?branchId=branch-2");
  });

  it("keeps persistent library identity in TopNavbar, shows ProfileMenu on mobile Home, and swaps to 3-dot More actions on subpages", () => {
    mockPathname.mockReturnValue("/dashboard");
    const { rerender } = render(
      <AppShell>
        <div>Dashboard content</div>
      </AppShell>
    );

    expect(screen.getByText("Apex Study Library (APX)")).toBeDefined();
    const homeProfileBtn = screen.getByRole("button", { name: /Open profile menu/i });
    expect(homeProfileBtn.parentElement?.parentElement?.className).not.toContain("hidden lg:block");

    mockPathname.mockReturnValue("/students");
    rerender(
      <AppShell>
        <div>Students content</div>
      </AppShell>
    );

    expect(screen.getByText("Apex Study Library (APX)")).toBeDefined();
    expect(screen.queryByRole("heading", { name: /Student Registry/i })).toBeNull();
    const subpageProfileBtn = screen.getByRole("button", { name: /Open profile menu/i });
    expect(subpageProfileBtn.parentElement?.parentElement?.className).toContain("hidden lg:block");
  });

  it("turns the TopNavbar library title itself into a branch switcher dropdown when multiple branches are active", () => {
    const setBranchMock = vi.fn();
    mockPathname.mockReturnValue("/dashboard");
    mockUseStudySpace.mockReturnValue({
      ...baseContext,
      currentBranchId: "ALL",
      setCurrentBranchId: setBranchMock,
      branches: [
        {
          id: "branch-1",
          tenantId: "tenant-apex",
          name: "Main Branch",
          code: "APX-01",
          isActive: true,
          seatNumberingMode: "ROW_COL",
        },
        {
          id: "branch-2",
          tenantId: "tenant-apex",
          name: "North Wing",
          code: "APX-02",
          isActive: true,
          seatNumberingMode: "ROW_COL",
        },
      ],
    });

    render(
      <AppShell>
        <div>Dashboard content</div>
      </AppShell>
    );

    const titleDropdown = screen.getByRole("button", {
      name: /Select active branch \(All Branches \(2\)\)/i,
    });
    expect(titleDropdown.textContent).toContain("Apex Study Library (APX)");
    expect(screen.queryByRole("combobox", { name: /Select active branch/i })).toBeNull();

    fireEvent.click(titleDropdown);
    const branch2Option = screen.getByRole("menuitemradio", {
      name: /North Wing \(APX-02\)/i,
    });
    fireEvent.click(branch2Option);
    expect(setBranchMock).toHaveBeenCalledWith("branch-2");
  });

  it("shows an upward-facing arrow on truncated toast messages to expand and collapse the full message", async () => {
    mockPathname.mockReturnValue("/seats");
    mockUseStudySpace.mockReturnValue({
      ...baseContext,
      toast: {
        id: "toast-long-1",
        type: "info",
        message: "B-05 (Reserved) — Use Edit Map or Reconfigure to move or delete this seat.",
      } as unknown as typeof baseContext.toast,
    });

    render(
      <AppShell>
        <div>Seats content</div>
      </AppShell>
    );

    const expandBtn = await screen.findByRole("button", { name: /View full message/i });
    expect(expandBtn.getAttribute("aria-expanded")).toBe("false");
    const msgSpan = screen.getByText(/B-05 \(Reserved\)/i);
    expect(msgSpan.className).toContain("truncate");

    fireEvent.click(expandBtn);
    const collapseBtn = screen.getByRole("button", { name: /Collapse message/i });
    expect(collapseBtn.getAttribute("aria-expanded")).toBe("true");
    expect(msgSpan.className).toContain("whitespace-normal");
    expect(msgSpan.className).not.toContain("truncate");
  });
});
