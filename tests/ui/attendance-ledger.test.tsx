import React from "react";
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => "/attendance",
  useSearchParams: () => new URLSearchParams(),
}));

import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { StudySpaceProvider } from "@/context/StudySpaceContext";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import {
  filterAttendanceLedger,
  summarizeAttendanceLedger,
} from "@/lib/domain/attendance-ledger";
import { sortAttendanceLedger } from "@/lib/domain/sorting";
import AttendanceTerminalPage from "@/app/attendance/page";
import type { AttendanceRecord, Seat, Student } from "@/types";

const FORBIDDEN_GLYPHS_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}•·✓⚠️✕→↔]/u;

function istDateOffset(daysDelta: number): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000 + daysDelta * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe("Attendance Ledger domain helpers & UI tab", () => {
  beforeEach(async () => {
    pushMock.mockReset();
    await resetDatabase();
  });

  afterEach(() => {
    cleanup();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("sorts 12-hour chronological ledger entries accurately across dates and tie-breaks check-out ahead of check-in", () => {
    const today = "2026-10-20";
    const yesterday = "2026-10-19";
    const records: AttendanceRecord[] = [
      {
        id: "r1",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        studentPhone: "9876543210",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_IN",
        timestamp: "08:15 AM",
        date: yesterday,
        source: "MANUAL",
      },
      {
        id: "r2",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        studentPhone: "9876543210",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_OUT",
        timestamp: "02:30 PM",
        date: today,
        durationMinutes: 375,
        source: "QR_SCAN",
      },
      {
        id: "r3",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        studentPhone: "9876543210",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_IN",
        timestamp: "08:15 AM",
        date: today,
        source: "QR_SCAN",
      },
      {
        id: "r4",
        studentId: "stu-2",
        studentName: "Priya Nair",
        studentPhone: "9876500001",
        seatCode: "S-004",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_OUT",
        timestamp: "02:30 PM",
        date: today,
        durationMinutes: 200,
        overstayStatus: "OVERSTAY",
        overstayMinutes: 20,
        source: "MANUAL",
      },
      {
        id: "r5",
        studentId: "stu-2",
        studentName: "Priya Nair",
        studentPhone: "9876500001",
        seatCode: "S-004",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_IN",
        timestamp: "02:30 PM",
        date: today,
        source: "MANUAL",
      },
    ];

    const newest = sortAttendanceLedger(records, "newest");
    expect(newest.map((r) => r.type)).toEqual([
      "CHECK_OUT",
      "CHECK_OUT",
      "CHECK_IN",
      "CHECK_IN",
      "CHECK_IN",
    ]);
    // Both CHECK_OUT entries are at 02:30 PM; CHECK_IN same minute (r5) comes after them
    expect(newest.indexOf(newest.find((r) => r.id === "r4")!)).toBeLessThan(
      newest.indexOf(newest.find((r) => r.id === "r5")!)
    );
    expect(newest[newest.length - 1].id).toBe("r1");

    const oldest = sortAttendanceLedger(records, "oldest");
    expect(oldest[0].id).toBe("r1");

    const bySeat = sortAttendanceLedger(records, "seat_number");
    expect(bySeat[0].seatCode).toBe("S-004");

    const studentsById = new Map<string, Student>([
      ["stu-1", { id: "stu-1", branchId: "br-1" } as Student],
      ["stu-2", { id: "stu-2", branchId: "br-2" } as Student],
    ]);
    const seatsByCode = new Map<string, Seat>();

    const br1TodayQr = filterAttendanceLedger({
      records,
      studentsById,
      seatsByCode,
      branchId: "br-1",
      period: "TODAY",
      eventFilter: "QR_SCAN",
      searchQuery: "",
      referenceDateIso: today,
    });
    expect(br1TodayQr.map((r) => r.id).sort()).toEqual(["r2", "r3"]);

    const summary = summarizeAttendanceLedger(records, today);
    expect(summary).toEqual({
      totalLogs: 5,
      todayCheckIns: 2,
      todayCheckOuts: 2,
      todayTotal: 4,
      qrScans: 2,
      overstaysLogged: 1,
    });
  });

  it("renders Attendance Ledger tab on /attendance with filters, period selector, duration, and detail sheet", async () => {
    const db = await getDatabase();
    const today = istDateOffset(0);
    const twoDaysAgo = istDateOffset(-2);

    db.attendance = [
      {
        id: "att-ledger-1",
        tenantId: "tenant-apex",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        studentPhone: "9876543210",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        type: "CHECK_OUT",
        timestamp: "02:35 PM",
        date: today,
        durationMinutes: 200,
        overstayStatus: "OVERSTAY",
        overstayMinutes: 35,
        source: "QR_SCAN",
      },
      {
        id: "att-ledger-2",
        tenantId: "tenant-apex",
        studentId: "stu-5",
        studentName: "Divya Lal",
        studentPhone: "9876543299",
        seatCode: "S-022",
        shiftId: "shift-evening",
        shiftName: "Evening Shift",
        type: "CHECK_IN",
        timestamp: "04:05 PM",
        date: twoDaysAgo,
        overstayStatus: "ON_TIME",
        overstayMinutes: 0,
        source: "MANUAL",
      },
    ];
    db.attendances = db.attendance;
    await saveDatabase(db);

    const { container } = render(
      <StudySpaceProvider>
        <AttendanceTerminalPage />
      </StudySpaceProvider>
    );

    const ledgerTab = await waitFor(() =>
      screen.getByRole("tab", { name: /Attendance Ledger/i })
    );
    fireEvent.click(ledgerTab);

    await waitFor(() => {
      expect(screen.getByText(/Total Logs/i)).toBeTruthy();
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/3h 20m/i).length).toBeGreaterThan(0);
    });

    // Filter to Overstay only -> Divya Lal hidden, Arjun Kumar visible
    const overstayChip = screen.getByRole("button", { name: /Overstay/i });
    fireEvent.click(overstayChip);
    await waitFor(() => {
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Divya Lal/i)).toBeNull();
    });

    // Reset chip filter, then filter period to Today via SelectDropdown
    fireEvent.click(screen.getByRole("button", { name: /^All\s*\d*$/i }));
    const periodTrigger = screen.getByRole("button", {
      name: /Filter attendance date range/i,
    });
    fireEvent.click(periodTrigger);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^Today$/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Divya Lal/i)).toBeNull();
    });

    // Inspect ledger row in MobileDetailSheet and navigate to student profile
    const inspectBtn = screen.getByRole("button", {
      name: /Inspect attendance log for Arjun Kumar/i,
    });
    fireEvent.click(inspectBtn);

    const profileBtn = await waitFor(() =>
      screen.getByRole("button", { name: /Open student profile/i })
    );
    expect(screen.getByText(/att-ledger-1/i)).toBeTruthy();
    fireEvent.click(profileBtn);
    expect(pushMock).toHaveBeenCalledWith("/students/stu-1");

    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
  });
});
