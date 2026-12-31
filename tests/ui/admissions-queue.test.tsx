import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdmissionsQueuePage from "@/app/admissions/page";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";

const mockRouter = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/admissions",
  useSearchParams: () => new URLSearchParams(),
}));

describe("AdmissionsQueuePage — Managed Record Queue", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) {
          return new Response(
            JSON.stringify({
              authenticated: true,
              user: {
                id: "owner-1",
                fullName: "Meera Patil",
                role: "OWNER",
                canonicalRole: "LIBRARY_OWNER",
                permissions: ["ADMISSION_CREATE", "CSV_EXPORT"],
                tenantId: "tenant-apex",
                branchIds: ["b1"],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (url.includes("/api/admissions/pending")) {
          return new Response(
            JSON.stringify({
              success: true,
              pending: [
                {
                  studentId: "stu-pending-1",
                  studentCode: "APX-1059",
                  fullName: "Demo Self Join",
                  phone: "9876549988",
                  phoneMasked: "******9988",
                  email: "demo.self@example.com",
                  emergencyContact: "9811122334",
                  examTarget: "UPSC Civil Services",
                  kycDocType: "Aadhaar Card",
                  kycDocNumber: "XXXX-8821",
                  address: "Sadashiv Peth, Pune",
                  branchId: "b1",
                  planName: "15-Day Sprint",
                  shiftName: "Morning Shift",
                  seatCode: "S-001",
                  feePaise: 75000,
                  paymentOption: "PAY_AT_DESK",
                  utrSubmitted: null,
                  pendingSubmittedAt: "2026-12-22T09:00:00.000Z",
                  pendingExpiresAt: "2026-12-23T09:00:00.000Z",
                  remainingMinutes: 180,
                  isExpired: false,
                },
                {
                  studentId: "stu-pending-2",
                  studentCode: "APX-1060",
                  fullName: "Ananya Verma",
                  phoneMasked: "******4411",
                  branchId: "b1",
                  planName: "Monthly Pass",
                  shiftName: "Evening Shift",
                  seatCode: "S-014",
                  feePaise: 150000,
                  paymentOption: "UPI_QR",
                  utrSubmitted: "UTR99881122",
                  pendingSubmittedAt: "2026-12-22T09:30:00.000Z",
                  pendingExpiresAt: "2026-12-23T09:30:00.000Z",
                  remainingMinutes: 720,
                  isExpired: false,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders structured records, queue filter chips, seat tags, and settlement actions", async () => {
    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopbarActionsProvider>
              <AdmissionsQueuePage />
            </TopbarActionsProvider>
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Demo Self Join")).toBeDefined();
    });

    expect(screen.getByText("Ananya Verma")).toBeDefined();
    expect(screen.getByText("Seat S-001")).toBeDefined();
    expect(screen.getByText("Pay at desk")).toBeDefined();
    expect(screen.getByText("UPI QR")).toBeDefined();
    expect(screen.getByText("UTR99881122")).toBeDefined();

    // Review full submitted form inside Drawer
    fireEvent.click(screen.getAllByRole("button", { name: /Review Form/i })[0]);
    await waitFor(() => {
      expect(screen.getByText(/Review Self-Enrollment Form/i)).toBeDefined();
    });
    expect(
      screen.getByRole("button", { name: /Accept Fees & Confirm Enrollment/i })
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Filter to UPI verify only -> hides Pay-at-Desk record cleanly
    fireEvent.click(screen.getByRole("button", { name: /UPI verify/i }));
    expect(screen.queryByText("Demo Self Join")).toBeNull();
    expect(screen.getByText("Ananya Verma")).toBeDefined();

    // Open '+ New Enrollment' dropdown -> Send Self-Join Link
    fireEvent.click(screen.getByRole("button", { name: /New Enrollment/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Send Self-Join Link/i }));
    await waitFor(() => {
      expect(screen.getByText(/Send Self-Enrollment Link/i)).toBeDefined();
    });
    expect(screen.getByRole("button", { name: /Copy Enrollment Link/i })).toBeDefined();
    expect(screen.getByText(/\/b\/.*\/join/i)).toBeDefined();
  });

  it("allows assigning a seat while approving a pending student who skipped seat selection", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            user: {
              id: "owner-1",
              fullName: "Meera Patil",
              role: "OWNER",
              canonicalRole: "LIBRARY_OWNER",
              permissions: ["ADMISSION_CREATE", "CSV_EXPORT"],
              tenantId: "tenant-apex",
              branchIds: ["b1"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/data")) {
        return new Response(
          JSON.stringify({
            success: true,
            tenantId: "tenant-apex",
            branches: [{ id: "b1", name: "Main", code: "APX-01", isDefault: true, isActive: true }],
            seats: [
              {
                id: "seat-free-1",
                tenantId: "tenant-apex",
                branchId: "b1",
                seatCode: "A-01",
                floor: 1,
                zone: "AC_SILENT",
                type: "RESERVED",
                status: "AVAILABLE",
                isActive: true,
              },
            ],
            shifts: [],
            plans: [],
            students: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/admissions/pending")) {
        if (init?.method === "PATCH") {
          return new Response(
            JSON.stringify({ success: true, action: "APPROVE", receiptNo: "RCP-101" }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            pending: [
              {
                studentId: "stu-unassigned-1",
                studentCode: "APX-1099",
                fullName: "Rohan Joshi",
                phoneMasked: "******8811",
                branchId: "b1",
                planName: "Monthly Pass",
                planSeatType: "RESERVED",
                shiftName: "Morning Shift",
                seatId: "",
                seatCode: "TBD",
                feePaise: 120000,
                paymentOption: "PAY_AT_DESK",
                utrSubmitted: null,
                pendingSubmittedAt: "2026-12-22T09:00:00.000Z",
                pendingExpiresAt: "2026-12-23T09:00:00.000Z",
                remainingMinutes: 400,
                isExpired: false,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ThemeProvider>
        <LanguageProvider>
          <StudySpaceProvider>
            <TopbarActionsProvider>
              <AdmissionsQueuePage />
            </TopbarActionsProvider>
          </StudySpaceProvider>
        </LanguageProvider>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Rohan Joshi")).toBeDefined();
      expect(screen.getByText("Assign seat (optional)")).toBeDefined();
    });
    expect(screen.getByText("Seat not selected")).toBeDefined();

    // Assign seat from the card dropdown and approve
    fireEvent.click(screen.getByRole("button", { name: /Assign seat for Rohan Joshi/i }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /A-01 \(Floor 1\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Approve & Collect/i }));

    await waitFor(() => {
      const patchCall = fetchMock.mock.calls.find(
        ([u, i]) => String(u).includes("/api/admissions/pending") && i?.method === "PATCH"
      );
      expect(patchCall).toBeDefined();
      const body = JSON.parse(String(patchCall?.[1]?.body || "{}")) as {
        action?: string;
        seatId?: string;
      };
      expect(body.action).toBe("APPROVE");
      expect(body.seatId).toBe("seat-free-1");
    });
  });
});
