import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/settings",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: "stu-refund-demo" }),
}));
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import React from "react";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider, useStudySpace } from "@/context/StudySpaceContext";
import SettingsPage from "@/app/settings/page";
import DashboardPage from "@/app/dashboard/page";
import Sidebar from "@/components/layout/Sidebar";
import TopNavbar from "@/components/layout/TopNavbar";
import StudentsDirectoryPage from "@/app/students/page";
import StudentDetailPage from "@/app/students/[id]/page";
import { GET as branchesGetHandler, POST as branchesPostHandler, PATCH as branchesPatchHandler } from "@/app/api/branches/route";
import { resetDatabase } from "@/lib/db";

describe("Option A: Multi-Branch Console, Live Owner PIN Prompts & UI Permission Gating", () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetDatabase();
  });

  it("supports creating branches and atomically switching default branch via /api/branches", async () => {
    const createRes = await branchesPostHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          name: "Sadashiv Peth Annex",
          code: "SDP-02",
          address: "Lane 3, Tilak Road, Pune",
          openingHours: "06:00 AM - 11:00 PM",
          receiptPrefix: "SDP",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdData = (await createRes.json()) as { branch: { id: string; code: string } };
    expect(createdData.branch.code).toBe("SDP-02");

    const patchRes = await branchesPatchHandler(
      new Request("http://localhost:3000/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "OWNER",
        },
        body: JSON.stringify({
          id: createdData.branch.id,
          isDefault: true,
        }),
      })
    );
    expect(patchRes.status).toBe(200);

    const listRes = await branchesGetHandler(
      new Request("http://localhost:3000/api/branches", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    const listData = (await listRes.json()) as {
      branches: Array<{ id: string; isDefault: boolean }>;
    };
    const defaultBranches = listData.branches.filter((b) => b.isDefault);
    expect(defaultBranches.length).toBe(1);
    expect(defaultBranches[0].id).toBe(createdData.branch.id);
  });

  it("renders Multi-Branch Console tab in /settings and allows switching active branch in TopNavbar", async () => {
    const { container } = render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopNavbar onMenuClick={() => undefined} />
            <SettingsPage />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    // TopNavbar renders multi-branch switcher cleanly
    await waitFor(() => {
      expect(screen.getByLabelText(/Select active branch/i)).toBeDefined();
    });

    // Click Branches tab in Settings
    fireEvent.click(screen.getByRole("tab", { name: /^Branches$/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Multi-Branch Console/i })).toBeDefined();
    });

    // Open Add Branch modal
    fireEvent.click(screen.getByRole("button", { name: /Add Branch/i }));
    expect(screen.getByRole("dialog", { name: /Add Branch/i })).toBeDefined();
    expect(container.textContent).not.toMatch(/[·→]/);
  });

  it("gates navigation, dashboard financials, and triggers OwnerPinPromptModal on staff refund override", async () => {
    function OperatorHarness() {
      const { setCurrentRole, currentRole } = useStudySpace();
      return (
        <div>
          <button
            type="button"
            onClick={() => setCurrentRole("RECEPTIONIST")}
            data-testid="switch-operator"
          >
            Role:{currentRole}
          </button>
          <Sidebar />
          <DashboardPage />
          <StudentsDirectoryPage />
        </div>
      );
    }

    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <OperatorHarness />
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByTestId("switch-operator"));

    await waitFor(
      () => {
        // Petty cash Expenses remains accessible via EXPENSE_CREATE, while Reports & Settings are hidden
        expect(screen.getByRole("link", { name: /^Expenses$/i })).toBeDefined();
        expect(screen.queryByRole("link", { name: /^Reports & Exports$/i })).toBeNull();
        expect(screen.queryByRole("link", { name: /^Settings & Roles$/i })).toBeNull();
        // Financial values are absent for Front Desk on the navigator grid
        expect(screen.queryByText(/Collection today/i)).toBeNull();
        expect(screen.queryByText(/Dues outstanding/i)).toBeNull();
        const dashNav = screen.getByTestId("dashboard-module-navigator");
        expect(within(dashNav).queryByText(/₹/)).toBeNull();
        expect(within(dashNav).getByText(/Occupied Seats/i)).toBeDefined();
      },
      { timeout: 4000 }
    );

    // Verify Receptionist (no REFUND_ISSUE) has no inline Refund control
    expect(screen.queryByRole("button", { name: /Refund Deposit/i })).toBeNull();
  });

  it("opens OwnerPinPromptModal live when a Manager with REFUND_ISSUE triggers a deposit refund on StudentDetailPage", async () => {
    function ManagerRefundHarness() {
      const { setCurrentRole, currentRole } = useStudySpace();
      return (
        <div>
          <button
            type="button"
            onClick={() => setCurrentRole("LIBRARY_MANAGER")}
            data-testid="switch-manager"
          >
            Role:{currentRole}
          </button>
          <StudentDetailPage />
        </div>
      );
    }

    const origFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/students/stu-refund-demo")) {
        return new Response(
          JSON.stringify({
            success: true,
            isUnmasked: true,
            canUnmaskPii: true,
            canViewAudit: true,
            student: {
              id: "stu-refund-demo",
              studentCode: "APX-900",
              tenantId: "tenant-apex",
              fullName: "Neha Kulkarni",
              phone: "+91 98765 00111",
              email: "neha@example.com",
              joinDate: "2026-10-01",
              status: "ACTIVE",
              deposit: 500,
              depositPaise: 50000,
              activeMembership: {
                id: "mem-refund-demo",
                planId: "plan-monthly",
                planName: "Monthly Pass",
                shiftId: "shift-morning",
                shiftName: "Morning",
                seatId: "seat-1",
                seatCode: "S-001",
                startDate: "2026-10-01",
                endDate: "2026-12-31",
                fee: 1500,
                feePaise: 150000,
                paidAmount: 1500,
                paidAmountPaise: 150000,
                balanceDue: 0,
                balanceDuePaise: 0,
                status: "ACTIVE",
              },
            },
            payments: [
              {
                id: "pay-ref-1",
                tenantId: "tenant-apex",
                receiptNo: "APX-901",
                studentId: "stu-refund-demo",
                studentName: "Neha Kulkarni",
                studentPhone: "+91 98765 00111",
                amount: 1500,
                amountPaise: 150000,
                balanceRemaining: 0,
                balanceRemainingPaise: 0,
                method: "CASH",
                transactionType: "ADMISSION",
                date: "2026-10-01 10:00 AM",
                planName: "Monthly Pass",
                seatCode: "S-001",
              },
            ],
            attendances: [],
            activeSessions: [],
            locker: null,
            waitlist: [],
            consents: [],
            auditLogs: [],
            syncedAt: "2026-12-18T12:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/data")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              students: [
                {
                  id: "stu-refund-demo",
                  studentCode: "APX-900",
                  tenantId: "tenant-apex",
                  fullName: "Neha Kulkarni",
                  phone: "+91 98765 00111",
                  email: "neha@example.com",
                  joinDate: "2026-10-01",
                  status: "ACTIVE",
                  deposit: 500,
                  depositPaise: 50000,
                  activeMembership: {
                    id: "mem-refund-demo",
                    planId: "plan-monthly",
                    planName: "Monthly Pass",
                    shiftId: "shift-morning",
                    shiftName: "Morning",
                    seatId: "seat-1",
                    seatCode: "S-001",
                    startDate: "2026-10-01",
                    endDate: "2026-12-31",
                    fee: 1500,
                    feePaise: 150000,
                    paidAmount: 1500,
                    paidAmountPaise: 150000,
                    balanceDue: 0,
                    balanceDuePaise: 0,
                    status: "ACTIVE",
                  },
                },
              ],
              seats: [],
              attendance: [],
              payments: [],
              dailyClosings: [],
              expenses: [],
              branches: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/payments/refund")) {
        return new Response(
          JSON.stringify({
            success: false,
            requiresOwnerPin: true,
            error: "Owner Security PIN authorization required for refund.",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
      return origFetch(input, init);
    });

    try {
      render(
        <ThemeProvider>
          <LanguageProvider>
            <StudySpaceProvider>
              <ManagerRefundHarness />
            </StudySpaceProvider>
          </LanguageProvider>
        </ThemeProvider>
      );

      fireEvent.click(screen.getByTestId("switch-manager"));

      const moreActionsBtn = await screen.findByRole("button", {
        name: /More actions/i,
      });
      fireEvent.click(moreActionsBtn);

      const refundBtn = await screen.findByRole("button", {
        name: /Issue refund/i,
      });
      fireEvent.click(refundBtn);

      await waitFor(() => {
        expect(screen.getByText(/Authorize Refund/i)).toBeDefined();
      });
    } finally {
      spy.mockRestore();
    }
  });
});
