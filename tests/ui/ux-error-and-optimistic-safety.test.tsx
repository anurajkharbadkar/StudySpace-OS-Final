import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, renderHook, act } from "@testing-library/react";
import {
  CollectDuesModal,
  RenewPlanModal,
} from "@/components/students/StudentActionModals";
import { QuickAddLeadDrawer } from "@/components/leads/QuickAddLeadDrawer";
import { DEFAULT_LEADS_CONFIG } from "@/lib/domain/student-leads";
import type { MembershipPlan, Seat, Shift, Student } from "@/types";

const sampleStudent: Student = {
  id: "stu-1",
  studentCode: "APX-1001",
  fullName: "Aarav Sharma",
  phone: "+91 9876543210",
  email: "aarav@example.com",
  status: "EXPIRING",
  joinDate: "2026-01-01",
  deposit: 500,
  depositPaise: 50000,
  kycDocType: "Aadhaar Card",
  activeMembership: {
    id: "mem-1",
    planId: "plan-1",
    planName: "Monthly Reserved",
    shiftId: "shift-morning",
    shiftName: "Morning",
    seatId: "seat-1",
    seatCode: "A-1",
    startDate: "2026-01-01",
    endDate: "2026-01-31",
    fee: 1500,
    feePaise: 150000,
    paidAmount: 1000,
    paidAmountPaise: 100000,
    balanceDue: 500,
    balanceDuePaise: 50000,
    status: "ACTIVE",
  },
};

const samplePlan: MembershipPlan = {
  id: "plan-1",
  name: "Monthly Reserved",
  durationDays: 30,
  basePrice: 1500,
  basePricePaise: 150000,
  isActive: true,
};

const sampleShift: Shift = {
  id: "shift-morning",
  name: "Morning",
  code: "MORN",
  startTime: "06:00 AM",
  endTime: "02:00 PM",
  isActive: true,
};

const sampleSeats: Seat[] = [
  {
    id: "seat-1",
    tenantId: "tenant-apex",
    branchId: "br-main",
    seatCode: "A-1",
    floor: 1,
    zone: "SILENT_AC",
    rowLabel: "A",
    type: "RESERVED",
    status: "OCCUPIED",
    currentStudentId: "stu-1",
    isActive: true,
  },
  {
    id: "seat-2",
    tenantId: "tenant-apex",
    branchId: "br-main",
    seatCode: "A-2",
    floor: 1,
    zone: "SILENT_AC",
    rowLabel: "A",
    type: "RESERVED",
    status: "AVAILABLE",
    isActive: true,
  },
];

const leadsConfig = DEFAULT_LEADS_CONFIG;

describe("Aspect 4 UX Safety: Non-optimistic live financials & form error retention", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("does not apply optimistic receipts, student updates, or activeReceipt in live mode on server error", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();

    const fetchMock = vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/data")) {
        return new Response(
          JSON.stringify({
            success: true,
            tenantId: "tenant-apex",
            session: {
              authenticated: true,
              user: {
                id: "usr-owner-1",
                fullName: "Owner",
                role: "OWNER",
                canonicalRole: "LIBRARY_OWNER",
                tenantId: "tenant-apex",
                branchAccessMode: "ALL",
                permissionOverrides: {},
                effectivePermissions: [],
                authenticatedByCookie: true,
              },
            },
            shifts: [sampleShift],
            plans: [samplePlan],
            students: [sampleStudent],
            seats: sampleSeats,
            payments: [],
            attendance: [],
            activeSessions: [],
            dailyClosings: [],
            expenses: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("/api/payments")) {
        return new Response(
          JSON.stringify({ success: false, error: "Gateway timeout from ledger" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.startsWith("/api/admissions")) {
        return new Response(
          JSON.stringify({ success: false, error: "Seat already locked by another staff member" }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const { StudySpaceProvider, useStudySpace } = await import("@/context/StudySpaceContext");
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(StudySpaceProvider, null, children);

    const { result } = renderHook(() => useStudySpace(), { wrapper });

    await waitFor(() => {
      expect(result.current.students).toHaveLength(1);
    });

    let payResult: { success: boolean; receipt?: unknown; message?: string } | undefined;
    await act(async () => {
      payResult = await result.current.recordPayment("stu-1", 500, "UPI", "UPI/999");
    });

    expect(payResult?.success).toBe(false);
    expect(payResult?.receipt).toBeUndefined();
    expect(result.current.payments).toHaveLength(0);
    expect(result.current.activeReceipt).toBeNull();
    expect(result.current.students[0].activeMembership?.balanceDuePaise).toBe(50000);

    let admitResult: { success: boolean; receipt?: unknown; message?: string } | undefined;
    await act(async () => {
      admitResult = await result.current.admitNewStudent({
        fullName: "Neha Verma",
        phone: "9988776655",
        email: "neha@example.com",
        kycType: "Aadhaar Card",
        emergencyContact: "9988776600",
        planId: "plan-1",
        shiftId: "shift-morning",
        seatId: "seat-2",
        startDate: "2026-02-01",
        fee: 1500,
        deposit: 0,
        paidAmount: 1500,
        paymentMethod: "UPI",
      });
    });

    expect(admitResult?.success).toBe(false);
    expect(admitResult?.receipt).toBeUndefined();
    expect(result.current.students).toHaveLength(1);
    expect(result.current.seats.find((s) => s.id === "seat-2")?.status).toBe("AVAILABLE");
    expect(result.current.activeReceipt).toBeNull();
    expect(fetchMock).toHaveBeenCalled();
  });

  it("keeps CollectDuesModal open and preserves typed inputs on failed submit", async () => {
    const onClose = vi.fn();
    const onSubmit = vi
      .fn()
      .mockResolvedValueOnce({ success: false, error: "Payment server rejected UTR" })
      .mockResolvedValueOnce({ success: true });

    render(
      <CollectDuesModal
        isOpen
        onClose={onClose}
        student={sampleStudent}
        onSubmit={onSubmit}
      />
    );

    const refInput = screen.getByPlaceholderText(/UTR/i) as HTMLInputElement;
    fireEvent.change(refInput, { target: { value: "UTR-445566" } });
    fireEvent.click(screen.getByRole("button", { name: /Record Payment/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Payment server rejected UTR"
      );
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(refInput.value).toBe("UTR-445566");

    fireEvent.click(screen.getByRole("button", { name: /Record Payment/i }));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("keeps RenewPlanModal open and surfaces network errors when submit rejects", async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("Offline — connection dropped"));

    render(
      <RenewPlanModal
        isOpen
        onClose={onClose}
        student={sampleStudent}
        students={[sampleStudent]}
        plans={[samplePlan]}
        shifts={[sampleShift]}
        shiftsEnabled
        seats={sampleSeats}
        onSubmit={onSubmit}
      />
    );

    const paidInput = screen.getByRole("spinbutton") as HTMLInputElement;
    fireEvent.change(paidInput, { target: { value: "1200" } });
    fireEvent.submit(paidInput.closest("form")!);

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Offline — connection dropped"
      );
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(paidInput.value).toBe("1200");
  });

  it("catches offline network errors in QuickAddLeadDrawer without wiping typed enquiry fields", async () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();

    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/student-leads/check-duplicate")) {
        return new Response(
          JSON.stringify({ existingStudents: [], existingLeads: [] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new TypeError("Failed to fetch");
    });

    render(
      <QuickAddLeadDrawer
        isOpen
        onClose={onClose}
        config={leadsConfig}
        shifts={[sampleShift]}
        staffOptions={[]}
        canAssign={false}
        onCreated={onCreated}
      />
    );

    const nameInput = screen.getByLabelText(/Full Name/i) as HTMLInputElement;
    const phoneInput = screen.getByLabelText(/Mobile Number/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: "Kiran Patel" } });
    fireEvent.change(phoneInput, { target: { value: "9876501234" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Enquiry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Network error/i)).toBeTruthy();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(nameInput.value).toBe("Kiran Patel");
    expect(phoneInput.value).toBe("9876501234");
  });
});
