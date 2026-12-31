import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/leads",
  useSearchParams: () => mockSearchParams,
}));

import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { StudySpaceProvider, useStudySpace } from "@/context/StudySpaceContext";
import { TopbarActionsProvider } from "@/context/TopbarActionsContext";
import { matchesSearchQuery, normalizePhoneDigits } from "@/lib/domain/formatters";
import { getStudentFilterBucket, isStudentPassExpired } from "@/lib/domain/sorting";
import { FilterChips } from "@/components/ui/FilterChips";
import { SeatGrid } from "@/components/seats/SeatGrid";
import AttendanceTerminalPage from "@/app/attendance/page";
import LeadsPage from "@/app/leads/page";
import { StudentDuesTab } from "@/components/students/StudentDuesTab";
import PlatformAdminPage from "@/app/admin/page";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import type { RoomLayout, Seat, Student } from "@/types";

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <StudySpaceProvider>
          <TopbarActionsProvider>{children}</TopbarActionsProvider>
        </StudySpaceProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

function AdminRoleSetter() {
  const { setCurrentRole } = useStudySpace();
  React.useEffect(() => {
    setCurrentRole("PLATFORM_ADMIN");
  }, [setCurrentRole]);
  return null;
}

describe("Cross-Screen Filters Consistency & Regression Suite", () => {
  beforeEach(async () => {
    localStorage.clear();
    mockSearchParams = new URLSearchParams();
    await resetDatabase();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("matchesSearchQuery normalizes phone digits without false matches on alphanumeric codes", () => {
    expect(normalizePhoneDigits("+91 98765-43210")).toBe("919876543210");
    expect(matchesSearchQuery("   ", ["Arjun Kumar"], ["+91 98765 43210"])).toBe(true);
    expect(matchesSearchQuery("+91 98765", ["Arjun Kumar"], ["9876543210"])).toBe(false);
    expect(matchesSearchQuery("98765 43210", ["Arjun Kumar"], ["+919876543210"])).toBe(true);
    expect(matchesSearchQuery("987654", ["Arjun Kumar"], ["+91 98765 43210"])).toBe(true);
    // Code query with letters ("S-012") must NOT spuriously match phone containing "012"
    expect(matchesSearchQuery("S-012", ["Priya Sharma", "APX-1015", "S-007"], ["9876501234"])).toBe(
      false
    );
    expect(matchesSearchQuery(" s-007 ", ["Priya Sharma", "S-007"], ["9876501234"])).toBe(true);
  });

  it("getStudentFilterBucket assigns mutually exclusive directory buckets", () => {
    const baseStudent = (overrides: Partial<Student>): Student => ({
      id: "stu-x",
      studentCode: "APX-1",
      fullName: "Test Student",
      phone: "9876543210",
      email: "test@example.com",
      status: "ACTIVE",
      joinDate: "2026-10-01",
      ...overrides,
    });

    expect(getStudentFilterBucket(baseStudent({ status: "PENDING" }))).toBe("PENDING");
    // Left/Archived stay in LEFT even if residual balance exists (no double-counting)
    expect(
      getStudentFilterBucket(
        baseStudent({
          status: "EXITED",
          activeMembership: {
            id: "m1",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2026-10-01",
            endDate: "2026-10-31",
            fee: 1000,
            paidAmount: 500,
            balanceDue: 500,
            balanceDuePaise: 50000,
            status: "EXPIRED",
          },
        })
      )
    ).toBe("LEFT");
    expect(getStudentFilterBucket(baseStudent({ status: "FROZEN" }))).toBe("PAUSED");
    expect(isStudentPassExpired(baseStudent({ status: "EXPIRED" }), "2026-12-29")).toBe(true);
    expect(isStudentPassExpired(baseStudent({ status: "EXITED" }), "2026-12-29")).toBe(false);
    expect(
      isStudentPassExpired(
        baseStudent({
          status: "ACTIVE",
          activeMembership: {
            id: "m-exp",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2026-10-01",
            endDate: "2026-10-31",
            fee: 1000,
            paidAmount: 1000,
            balanceDue: 0,
            status: "ACTIVE",
          },
        }),
        "2026-12-29"
      )
    ).toBe(true);
    expect(getStudentFilterBucket(baseStudent({ status: "EXPIRING" }))).toBe("NEEDS_ACTION");
    expect(
      getStudentFilterBucket(
        baseStudent({
          status: "ACTIVE",
          activeMembership: {
            id: "m2",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2026-10-01",
            endDate: "2026-10-31",
            fee: 1000,
            paidAmount: 800,
            balanceDue: 200,
            balanceDuePaise: 20000,
            status: "ACTIVE",
          },
        })
      )
    ).toBe("NEEDS_ACTION");
    expect(
      getStudentFilterBucket(
        baseStudent({
          status: "ACTIVE",
          activeMembership: {
            id: "m3",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2026-10-01",
            endDate: "2026-12-31",
            fee: 1000,
            paidAmount: 1000,
            balanceDue: 0,
            balanceDuePaise: 0,
            status: "ACTIVE",
          },
        }),
        "2026-10-15"
      )
    ).toBe("ACTIVE");
    // Expired date puts stale ACTIVE students into NEEDS_ACTION instead of ACTIVE
    expect(
      getStudentFilterBucket(
        baseStudent({
          status: "ACTIVE",
          activeMembership: {
            id: "m4",
            planId: "p1",
            planName: "Monthly",
            shiftId: "sh1",
            shiftName: "Morning",
            seatId: "seat-1",
            seatCode: "S-001",
            startDate: "2020-01-01",
            endDate: "2020-02-01",
            fee: 1000,
            paidAmount: 1000,
            balanceDue: 0,
            balanceDuePaise: 0,
            status: "ACTIVE",
          },
        }),
        "2026-10-15"
      )
    ).toBe("NEEDS_ACTION");
  });

  it("AttendanceTerminalPage filters live Inside Now rows by searchQuery (name & spaced phone) and Clear filters resets search", async () => {
    const db = await getDatabase();
    const today = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
    db.activeSessions = [
      {
        tenantId: "tenant-apex",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        checkInTime: "07:45 AM",
        date: today,
      },
      {
        tenantId: "tenant-apex",
        studentId: "stu-5",
        studentName: "Divya Lal",
        seatCode: "S-022",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        checkInTime: "08:00 AM",
        date: today,
      },
    ];
    await saveDatabase(db);

    render(
      <Wrapper>
        <AttendanceTerminalPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Divya Lal/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /Search name, phone, seat/i }));
    const searchInput = screen.getByPlaceholderText(/Search name, phone, seat/i);
    fireEvent.change(searchInput, { target: { value: "Arjun" } });

    await waitFor(() => {
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Divya Lal/i)).toBeNull();
    });

    fireEvent.change(searchInput, { target: { value: "ZZZZ-NO-MATCH" } });
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /Clear filters/i }).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Clear filters/i })[0]);
    await waitFor(() => {
      expect(screen.getAllByText(/Divya Lal/i).length).toBeGreaterThan(0);
    });
  });

  it("FilterChips supports activeValues multi-highlight and SeatGrid matches room-level zone fallback cleanly", () => {
    render(
      <FilterChips
        ariaLabel="Quick seat selectors"
        value="RESERVED"
        activeValues={["RESERVED", "AVAILABLE"]}
        onChange={vi.fn()}
        options={[
          { value: "ALL", label: "All", count: 10 },
          { value: "RESERVED", label: "Reserved", count: 6 },
          { value: "AVAILABLE", label: "Vacant", count: 4 },
        ]}
      />
    );

    expect(
      screen.getByRole("button", { name: /Reserved/i }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: /Vacant/i }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.getByRole("button", { name: /^All/i }).getAttribute("aria-pressed")).toBe(
      "false"
    );

    cleanup();

    const seatInRoom: Seat = {
      id: "seat-1",
      seatCode: "S-001",
      floor: 1,
      type: "RESERVED",
      status: "AVAILABLE",
    };
    const roomLayout: RoomLayout = {
      id: "room-ac",
      tenantId: "tenant-apex",
      name: "AC Silent Hall",
      floor: 1,
      zone: "AC_SILENT",
      rows: 1,
      cols: 1,
      cells: [{ row: 0, col: 0, cellType: "SEAT", seatId: "seat-1" }],
      updatedAt: "2026-12-01T00:00:00.000Z",
    };

    const { rerender } = render(
      <SeatGrid
        floor={1}
        seats={[seatInRoom]}
        layouts={[roomLayout]}
        statusFilter="ALL"
        typeFilter="ALL"
        zoneFilter="AC_SILENT"
        onSelectSeat={vi.fn()}
      />
    );
    expect(screen.queryByText(/No seats match/i)).toBeNull();

    // Non-matching type filter with statusFilter="ALL" should NOT print "No seats match 'ALL'"
    rerender(
      <SeatGrid
        floor={1}
        seats={[seatInRoom]}
        layouts={[roomLayout]}
        statusFilter="ALL"
        typeFilter="ROTATIONAL"
        zoneFilter="AC_SILENT"
        onSelectSeat={vi.fn()}
      />
    );
    expect(screen.getByText(/No seats match these filters/i)).toBeTruthy();
    expect(screen.queryByText(/No seats match 'ALL'/i)).toBeNull();
  });

  it("LeadsPage supports ?filter=overdue and excludes non-OPEN leads from visits_today", async () => {
    mockSearchParams = new URLSearchParams("filter=overdue");
    const nowIso = new Date().toISOString();
    const pastDueIso = new Date(Date.now() - 3 * 3600_000).toISOString();
    const futureDueIso = new Date(Date.now() + 2 * 86_400_000).toISOString();

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/student-leads")) {
        return new Response(
          JSON.stringify({
            success: true,
            leads: [
              {
                id: "sl-over",
                tenantId: "tenant-apex",
                leadCode: "LD-0001",
                fullName: "Overdue Aspirant",
                phone: "+91 98765 00001",
                stage: "new",
                outcome: "OPEN",
                source: "Walk-in",
                priority: "HOT",
                score: 80,
                nextActionAt: pastDueIso,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              {
                id: "sl-won-visit",
                tenantId: "tenant-apex",
                leadCode: "LD-0002",
                fullName: "Already Joined Visitor",
                phone: "+91 98765 00002",
                stage: "visited",
                outcome: "WON",
                source: "Walk-in",
                priority: "HOT",
                score: 100,
                nextActionAt: futureDueIso,
                visitScheduledAt: nowIso,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ],
            summary: {
              total: 2,
              open: 1,
              dueNow: 1,
              overdue: 1,
              newCount: 1,
              goingCold: 0,
              visitsToday: 0,
              wonThisMonth: 1,
              lostThisMonth: 0,
              conversionRatePercent: 50,
            },
            staffOptions: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    render(
      <Wrapper>
        <LeadsPage />
      </Wrapper>
    );

    // Overdue URL filter is active immediately and hides non-overdue leads
    await waitFor(() => {
      expect(screen.getAllByText("Overdue Aspirant").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("Already Joined Visitor")).toBeNull();

    // Switching to Visits Today excludes WON lead even when visitScheduledAt is today
    fireEvent.click(screen.getByRole("button", { name: /^Visits/i }));
    await waitFor(() => {
      expect(screen.getByText(/No enquiries match these filters/i)).toBeTruthy();
    });
    expect(screen.queryByText("Already Joined Visitor")).toBeNull();
  });

  it("StudentDuesTab provides search and ageing bucket filter chips", async () => {
    render(
      <Wrapper>
        <StudentDuesTab />
      </Wrapper>
    );

    const searchTrigger = await waitFor(() =>
      screen.getByRole("button", { name: /Search student, code, mobile, seat/i })
    );
    fireEvent.click(searchTrigger);
    const searchInput = await waitFor(() =>
      screen.getByPlaceholderText(/Search student, code, mobile, seat/i)
    );
    expect(searchInput).toBeTruthy();
    expect(screen.getByRole("button", { name: /30\+ days/i })).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: "UNMATCHED-STUDENT-999" } });
    await waitFor(() => {
      expect(
        screen.getAllByText(/No overdue accounts match these filters|No pending dues right now/i)
          .length
      ).toBeGreaterThan(0);
    });
  });

  it("PlatformAdminPage filters both tenants and callback leads via search and status chips", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/admin/tenants")) {
        return new Response(
          JSON.stringify({
            success: true,
            tenants: [
              {
                id: "t-1",
                name: "Apex Study Hall",
                code: "APX",
                status: "ACTIVE",
                subscriptionPlan: "PRO",
                receiptPrefix: "APX",
                seatsCount: 80,
                studentsCount: 40,
                staffCount: 3,
              },
              {
                id: "t-2",
                name: "Zenith Library",
                code: "ZNT",
                status: "SUSPENDED",
                subscriptionPlan: "BASIC",
                receiptPrefix: "ZNT",
                seatsCount: 40,
                studentsCount: 10,
                staffCount: 1,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/leads")) {
        return new Response(
          JSON.stringify({
            success: true,
            leads: [
              {
                id: "lr-1",
                type: "DEMO_CALLBACK",
                fullName: "Neha Deshmukh",
                phone: "+91 98220 11223",
                libraryName: "Scholars Point",
                city: "Pune",
                seatCount: "50-100",
                planInterest: "PRO",
                status: "NEW",
                createdAt: "2026-12-01T10:00:00.000Z",
              },
              {
                id: "lr-2",
                type: "TRIAL_SIGNUP",
                fullName: "Vikram Joshi",
                phone: "+91 98220 44556",
                libraryName: "Vidya Kendra",
                city: "Nagpur",
                seatCount: "100+",
                planInterest: "ENTERPRISE",
                status: "CONVERTED",
                createdAt: "2026-11-28T10:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          status: "ok",
          uptimeSeconds: 100,
          latencyMs: 5,
          database: { mode: "json", status: "ok" },
          memory: { heapUsedMb: 42 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    render(
      <Wrapper>
        <AdminRoleSetter />
        <PlatformAdminPage />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Apex Study Hall/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Zenith Library/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /^Suspended/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Zenith Library/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Apex Study Hall/i)).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /Requests & Enquiries/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Scholars Point/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Vidya Kendra/i).length).toBeGreaterThan(0);
    });

    const leadSearchInput = screen.getByPlaceholderText(/Search library, contact, city, phone/i);
    fireEvent.change(leadSearchInput, { target: { value: "98220 44556" } });
    await waitFor(() => {
      expect(screen.getAllByText(/Vidya Kendra/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Scholars Point/i)).toBeNull();
    });
  });
});
