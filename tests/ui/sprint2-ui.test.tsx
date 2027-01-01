import React from "react";
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/students",
  useSearchParams: () => new URLSearchParams(),
}));
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { StudySpaceProvider, useStudySpace } from "@/context/StudySpaceContext";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { IST_OFFSET_MINUTES } from "@/lib/domain/overstay";
import { QrTerminalModal } from "@/components/attendance/QrTerminalModal";
import AttendanceTerminalPage from "@/app/attendance/page";
import PaymentsPage from "@/app/payments/page";
import StudentsDirectoryPage from "@/app/students/page";
import ReportsPage from "@/app/reports/page";
import { ReceiptModal } from "@/components/ui/ReceiptModal";
import type { PaymentTransaction, UserRole } from "@/types";

const FORBIDDEN_GLYPHS_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}•·✓⚠️✕→↔]/u;

function istDateOffset(daysDelta: number): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000 + daysDelta * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function RoleSetter({ role }: { role?: UserRole }) {
  const { setCurrentRole } = useStudySpace();
  React.useEffect(() => {
    if (role) setCurrentRole(role);
  }, [role, setCurrentRole]);
  return null;
}

function renderWithProvider(ui: React.ReactElement, role?: UserRole) {
  return render(
    <StudySpaceProvider>
      {role ? <RoleSetter role={role} /> : null}
      {ui}
    </StudySpaceProvider>
  );
}

describe("Sprint 2 UI Integration Tests (M3)", () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetDatabase();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it("QrTerminalModal renders rotating SVG QR, 1..15s tabular countdown, aria-label='Close', and verifies scans", async () => {
    const db = await getDatabase();
    const stu7 = db.students.find((s) => s.id === "stu-7");
    const fullShift = db.shifts.find((sh) => sh.code === "FULL");
    if (stu7 && stu7.activeMembership) {
      stu7.status = "ACTIVE";
      stu7.activeMembership.status = "ACTIVE";
      stu7.activeMembership.endDate = istDateOffset(20);
      if (fullShift) {
        stu7.activeMembership.shiftId = fullShift.id;
        stu7.activeMembership.shiftName = fullShift.name;
      }
    }
    db.activeSessions = db.activeSessions.filter((s) => s.studentId !== "stu-7");
    await saveDatabase(db);

    const onClose = vi.fn();
    const { container } = renderWithProvider(<QrTerminalModal isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(container.querySelector("svg")).not.toBeNull();
      expect(container.textContent).toMatch(/tenant-apex:/i);
      expect(container.textContent).toMatch(/\b([1-9]|1[0-5])s\b/);
    });

    const monoTabular = container.querySelectorAll(".font-mono.tabular-nums");
    expect(monoTabular.length).toBeGreaterThan(0);

    const closeBtn = screen.getByRole("button", { name: "Close" });
    expect(closeBtn.getAttribute("aria-label")).toBe("Close");

    // Empty validation check
    fireEvent.click(screen.getByRole("button", { name: /Verify & Punch/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/Member ID or Member Code/i);
    });

    // Valid check-in scan
    const input = screen.getByPlaceholderText(/Member ID or Code/i);
    fireEvent.change(input, { target: { value: "APX-1039" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify & Punch/i }));

    await waitFor(() => {
      expect(screen.getByText(/Checked in Kunal Mehra/i)).toBeTruthy();
    });

    // Switch to Printed Gate Poster mode and confirm static SSBR poster renders
    fireEvent.click(screen.getByRole("button", { name: /Printed Gate Poster/i }));
    await waitFor(() => {
      expect(screen.getByTestId("static-gate-qr-svg")).toBeDefined();
      expect(container.textContent).toMatch(/SSBR:tenant-apex:/i);
      expect(screen.getByRole("button", { name: /Print Poster/i })).toBeDefined();
    });
    fireEvent.click(screen.getByRole("button", { name: /Live Screen QR/i }));

    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
  });

  it("AttendanceTerminalPage shows overstay badges, critical banner, Overstaying (N) filter, WhatsApp alert, and Export CSV", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
    const db = await getDatabase();
    const yesterday = istDateOffset(-1);
    const tomorrow = istDateOffset(1);
    db.activeSessions = [
      {
        tenantId: "tenant-apex",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        seatCode: "S-012",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        checkInTime: "07:45 AM",
        date: yesterday,
      },
      {
        tenantId: "tenant-apex",
        studentId: "stu-5",
        studentName: "Divya Lal",
        seatCode: "S-022",
        shiftId: "shift-morning",
        shiftName: "Morning Shift",
        checkInTime: "08:00 AM",
        date: tomorrow,
      },
    ];
    await saveDatabase(db);

    const { container } = renderWithProvider(<AttendanceTerminalPage />);

    const overstayFilter = await waitFor(() =>
      screen.getByRole("button", { name: /Overstaying.*1/i })
    );
    expect(screen.queryByText(/active over 45m/i)).toBeNull();
    expect(screen.queryByText(/Currently Inside Library/i)).toBeNull();
    expect(screen.getAllByText(/CRITICAL/i).length).toBeGreaterThan(0);

    fireEvent.click(overstayFilter);
    await waitFor(() => {
      expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Divya Lal/i)).toBeNull();
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Notify Overstay/i })[0]);
    expect(openSpy).toHaveBeenCalledTimes(1);
    const waUrl = String(openSpy.mock.calls[0][0]);
    expect(waUrl.startsWith("https://wa.me/919876543210?text=")).toBe(true);
    expect(FORBIDDEN_GLYPHS_REGEX.test(decodeURIComponent(waUrl))).toBe(false);

    // Overstaying desktop rows also expose direct Check out action alongside Notify Overstay
    expect(screen.getAllByRole("button", { name: /Check out/i }).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole("button", { name: /More actions/i }));
    expect(screen.getByRole("menuitem", { name: /Export Attendance CSV/i })).toBeTruthy();
    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
  });

  it("PaymentsPage supports 6-denomination closing, 10-char variance guard, blind mode, history table, and Export CSV", async () => {
    const today = istDateOffset(0);
    const db = await getDatabase();
    db.payments = [
      {
        id: "pay-ui-test-1",
        tenantId: "tenant-apex",
        receiptNo: "APX-2026-888",
        studentId: "stu-1",
        studentName: "Arjun Kumar",
        studentPhone: "+91 98765 43210",
        amount: 1000,
        amountPaise: 100000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: "CASH",
        transactionType: "ADMISSION",
        date: `${today} 09:30 AM`,
        planName: "Monthly Pass",
        seatCode: "S-012",
      },
    ];
    await saveDatabase(db);

    const { container } = renderWithProvider(<PaymentsPage />);

    const moreActionsBtn = await waitFor(() =>
      screen.getByRole("button", { name: /More actions/i })
    );
    fireEvent.click(moreActionsBtn);
    expect(screen.getByRole("menuitem", { name: /Export Payments CSV/i })).toBeTruthy();
    fireEvent.click(moreActionsBtn);
    fireEvent.click(screen.getByRole("button", { name: /Close Day/i }));

    const d500 = (await waitFor(() => screen.getByLabelText(/500/i))) as HTMLInputElement;
    fireEvent.change(d500, { target: { value: "-3" } });
    expect(Number(d500.value)).toBe(0);

    fireEvent.change(d500, { target: { value: "1" } }); // 500 vs 1000 system
    expect(document.body.textContent).toMatch(/500\.00/);

    const reasonBox = await waitFor(() =>
      screen.getByPlaceholderText(/variance|audit note/i)
    );
    fireEvent.change(reasonBox, { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: /Lock & Reconcile Day/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/10 characters/i);
      expect(d500.value).toBe("1");
    });

    fireEvent.change(reasonBox, {
      target: { value: "Authorized petty cash receipt for study room supplies" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lock & Reconcile Day/i }));

    await waitFor(async () => {
      const dbAfter = await getDatabase();
      expect(dbAfter.dailyClosings.some((dc) => dc.date === today)).toBe(true);
    });

    expect(FORBIDDEN_GLYPHS_REGEX.test(container.textContent || "")).toBe(false);
  });

  it("StudentsDirectoryPage, ReportsPage, and ReceiptModal expose CSV exports, WhatsApp links, and aria-label='Close'", async () => {
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    const { container: stuContainer } = renderWithProvider(<StudentsDirectoryPage />);
    const stuMoreBtn = await waitFor(() =>
      screen.getByRole("button", { name: /More actions/i })
    );
    fireEvent.click(stuMoreBtn);
    expect(screen.getByRole("menuitem", { name: /Export Members CSV/i })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /Pending Enrollments/i })).toBeTruthy();
    fireEvent.click(stuMoreBtn);

    const manageButtons = await waitFor(() =>
      screen.getAllByRole("button", { name: /^Manage$/i })
    );
    expect(manageButtons.length).toBeGreaterThan(0);

    // Row / Manage click opens fast side drawer with "Open Full Profile" link at the top + "Mark as left"
    fireEvent.click(manageButtons[0]);
    const fullProfileLink = await waitFor(() =>
      screen.getByRole("link", { name: /Open Full Profile/i })
    );
    expect(fullProfileLink.getAttribute("href")).toMatch(/^\/students\//);
    expect(screen.getAllByRole("button", { name: /Mark as left/i }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(FORBIDDEN_GLYPHS_REGEX.test(stuContainer.textContent || "")).toBe(false);
    cleanup();

    const { container: repContainer } = renderWithProvider(<ReportsPage />);
    const dlBtns = await waitFor(() =>
      screen.getAllByRole("button", { name: /Download CSV/i })
    );
    expect(dlBtns).toHaveLength(5);
    expect(FORBIDDEN_GLYPHS_REGEX.test(repContainer.textContent || "")).toBe(false);
    cleanup();

    const receipt: PaymentTransaction = {
      id: "pay-modal-1",
      receiptNo: "APX-2026-999",
      studentId: "stu-1",
      studentName: "Arjun Kumar",
      studentPhone: "+91 98765 43210",
      amount: 1200,
      amountPaise: 120000,
      balanceRemaining: 0,
      balanceRemainingPaise: 0,
      method: "UPI",
      date: "2026-10-13 09:00 AM",
      planName: "Monthly Pass",
      seatCode: "S-012",
    };
    const { container: rcContainer } = renderWithProvider(
      <ReceiptModal receipt={receipt} onClose={vi.fn()} />
    );
    expect(screen.getByRole("button", { name: "Close" }).getAttribute("aria-label")).toBe("Close");
    fireEvent.click(screen.getByRole("button", { name: /Send via WhatsApp/i }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Open Digital ID Card/i }));
    await waitFor(() => {
      expect(screen.getByTestId("digital-id-card")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: /Print ID Card/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Download ID Card/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Close Digital ID Card/i }));
    expect(FORBIDDEN_GLYPHS_REGEX.test(rcContainer.textContent || "")).toBe(false);
  });
});
