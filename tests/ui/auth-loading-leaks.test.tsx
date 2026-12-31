import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";
import Sidebar from "@/components/layout/Sidebar";
import TopNavbar from "@/components/layout/TopNavbar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import AppShell from "@/components/layout/AppShell";
import PlatformAdminPage from "@/app/admin/page";
import ReportsPage from "@/app/reports/page";
import SettingsPage from "@/app/settings/page";
import PaymentsPage from "@/app/payments/page";

const mockPathname = vi.fn(() => "/admin");
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useRouter: () => ({ push: mockPush }),
}));

const baseMockContext = {
  expiringMembershipsCount: 0,
  currentlyInsideCount: 0,
  duesOutstandingCount: 0,
  currentTenantId: "tenant-apex",
  tenantMeta: null as { id: string; name: string; code: string; receiptPrefix: string } | null,
  isHydrating: true,
  hydrationError: null,
  retryHydration: vi.fn(),
  isAuthReady: false,
  branches: [],
  currentBranchId: "ALL",
  setCurrentBranchId: vi.fn(),
  sessionUser: null as {
    id: string;
    fullName: string;
    tenantId: string;
    role: string;
    canonicalRole: string;
    defaultBranchId: string | null;
    branchAccessMode: string;
    permissionOverrides: Record<string, boolean>;
    effectivePermissions: string[];
    authenticatedByCookie: boolean;
  } | null,
  currentRole: "RECEPTIONIST",
  hasUserPermission: vi.fn((_perm: string): boolean => false),
  occupiedSeatsCount: 0,
  totalSeatsCount: 0,
  shifts: [],
  plans: [],
  students: [],
  seats: [],
  payments: [],
  expenses: [],
  dailyClosings: [],
  dailyClosingMeta: null,
  refreshDailyClosing: vi.fn(),
  submitServerDailyClosing: vi.fn(),
  todayCollectionTotalPaise: 500_000,
  todayCashTotalPaise: 320_000,
  todayUpiTotalPaise: 180_000,
  duesOutstandingTotalPaise: 0,
  setActiveReceipt: vi.fn(),
  exportCsv: vi.fn(),
  selectedShiftId: "",
  setSelectedShiftId: vi.fn(),
  logout: vi.fn(),
  showToast: vi.fn(),
  clearToast: vi.fn(),
  toast: null,
  activeReceipt: null,
  formatPaise: (p: number) => `₹${Math.round(p / 100)}`,
};

const mockUseStudySpace = vi.fn(() => baseMockContext);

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
        members: "Members",
        seats: "Seats",
        money: "Money",
        more: "More",
      },
    },
  }),
}));

describe("Auth Loading & Cross-Role UI Leak Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.mockReturnValue("/admin");
    mockUseStudySpace.mockReturnValue({ ...baseMockContext });
  });

  it("does not leak library modules, shift widget, or Platform Admin Restricted screen while isAuthReady is false", () => {
    render(
      <>
        <Sidebar />
        <TopNavbar onMenuClick={() => {}} />
        <MobileBottomNav onMoreClick={() => {}} />
        <PlatformAdminPage />
      </>
    );

    // Sidebar nav items & shift widget are hidden until auth resolves
    expect(screen.getByLabelText(/Loading navigation/i)).toBeDefined();
    expect(screen.queryByRole("link", { name: /^Dashboard$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Attendance$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Payments & Ledger$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Reports & Exports$/i })).toBeNull();
    expect(screen.queryByText(/Current Shift/i)).toBeNull();
    expect(screen.queryByText(/Occupancy Rate/i)).toBeNull();

    // Mobile bottom nav hides operator tabs until auth resolves
    expect(screen.queryByRole("link", { name: /Home/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Money/i })).toBeNull();

    // Admin page shows skeleton instead of flashing "Platform Admin Access Required"
    expect(screen.getByTestId("admin-loading-skeleton")).toBeDefined();
    expect(screen.queryByText(/Platform Admin Access Required/i)).toBeNull();
  });

  it("does not flash restricted Reports or Settings sections while isAuthReady is false", () => {
    render(
      <>
        <ReportsPage />
        <SettingsPage />
      </>
    );

    expect(screen.getByTestId("loading-skeleton")).toBeDefined();
    expect(screen.getByTestId("settings-loading-skeleton")).toBeDefined();
    expect(screen.queryByText(/Gross Revenue/i)).toBeNull();
    expect(screen.queryByText(/Staff Directory/i)).toBeNull();
    expect(screen.queryByText(/Security & PIN/i)).toBeNull();
  });

  it("isolates PLATFORM_ADMIN to Platform Console and Settings inside AppShell and Sidebar", () => {
    mockPathname.mockReturnValue("/dashboard");
    mockUseStudySpace.mockReturnValue({
      ...baseMockContext,
      isAuthReady: true,
      isHydrating: false,
      currentRole: "PLATFORM_ADMIN",
      hasUserPermission: vi.fn(() => true),
      sessionUser: {
        id: "usr-platform-admin",
        fullName: "Platform Admin",
        tenantId: "tenant-apex",
        role: "PLATFORM_ADMIN",
        canonicalRole: "PLATFORM_ADMIN",
        defaultBranchId: null,
        branchAccessMode: "MULTI_BRANCH",
        permissionOverrides: {},
        effectivePermissions: ["TENANT_MANAGE"],
        authenticatedByCookie: true,
      },
    });

    render(
      <AppShell>
        <div>Secret Library Dashboard</div>
      </AppShell>
    );

    expect(screen.getByRole("link", { name: /^Platform Console$/i })).toBeDefined();
    expect(screen.getByRole("link", { name: /^Back to Platform Console$/i })).toBeDefined();
    expect(screen.queryByRole("link", { name: /^Dashboard$/i })).toBeNull();
    expect(screen.queryByText(/Current Shift/i)).toBeNull();
    expect(screen.queryByText(/Secret Library Dashboard/i)).toBeNull();
    expect(screen.getByText(/Platform Admin Console Scope/i)).toBeDefined();
  });

  it("hides expected Cash Drawer and Total Collected amounts on PaymentsPage in blind closing mode", () => {
    mockPathname.mockReturnValue("/payments");
    mockUseStudySpace.mockReturnValue({
      ...baseMockContext,
      isAuthReady: true,
      isHydrating: false,
      currentRole: "FRONT_DESK_OPERATOR",
      hasUserPermission: vi.fn((perm: string): boolean => perm === "PAYMENT_COLLECT" || perm === "DAILY_CLOSING_BLIND"),
      sessionUser: {
        id: "usr-recp-1",
        fullName: "Receptionist",
        tenantId: "tenant-apex",
        role: "RECEPTIONIST",
        canonicalRole: "FRONT_DESK_OPERATOR",
        defaultBranchId: "branch-1",
        branchAccessMode: "LOCKED",
        permissionOverrides: {},
        effectivePermissions: ["PAYMENT_COLLECT", "DAILY_CLOSING_BLIND"],
        authenticatedByCookie: true,
      },
    });

    render(<PaymentsPage />);

    expect(screen.getAllByText("Blind Mode").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Hidden").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("₹3200")).toBeNull();
    expect(screen.queryByText("₹5000")).toBeNull();
  });

  it("renders sectioned navigation groups in Sidebar without the removed Current Shift box", () => {
    mockPathname.mockReturnValue("/dashboard");
    mockUseStudySpace.mockReturnValue({
      ...baseMockContext,
      isAuthReady: true,
      isHydrating: false,
      currentRole: "OWNER",
      hasUserPermission: vi.fn(() => true),
      sessionUser: {
        id: "usr-owner-1",
        fullName: "Owner",
        tenantId: "tenant-apex",
        role: "OWNER",
        canonicalRole: "LIBRARY_OWNER",
        defaultBranchId: "branch-1",
        branchAccessMode: "ALL",
        permissionOverrides: {},
        effectivePermissions: ["TENANT_MANAGE"],
        authenticatedByCookie: true,
      },
      totalSeatsCount: 80,
    });

    render(<Sidebar />);

    expect(screen.getByRole("group", { name: "Daily Operations" })).toBeDefined();
    expect(screen.getByRole("group", { name: "Finance" })).toBeDefined();
    expect(screen.getByRole("group", { name: "Reports" })).toBeDefined();
    expect(screen.getByRole("group", { name: "Portals & Support" })).toBeDefined();
    expect(screen.getByRole("group", { name: "Primary shortcuts" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Current Shift" })).toBeNull();
    expect(screen.queryByText(/Occupancy Rate/i)).toBeNull();
  });
});
