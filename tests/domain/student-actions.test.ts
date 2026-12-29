import { describe, it, expect } from "vitest";
import { deriveStudentRecordState } from "@/lib/domain/student-actions";
import type { Student } from "@/types";

const BASE_STUDENT: Student = {
  id: "stu-1",
  studentCode: "APX-1001",
  fullName: "Priya Sharma",
  phone: "+91 98765 11223",
  email: "priya@example.com",
  status: "ACTIVE",
  joinDate: "2026-01-10",
  activeMembership: {
    id: "mem-1",
    planId: "plan-1",
    planName: "Monthly Pass",
    shiftId: "shift-1",
    shiftName: "Morning Shift",
    seatId: "seat-7",
    seatCode: "S-007",
    startDate: "2026-10-01",
    endDate: "2026-12-25",
    fee: 1000,
    feePaise: 100000,
    paidAmount: 1000,
    paidAmountPaise: 100000,
    balanceDue: 0,
    balanceDuePaise: 0,
    status: "ACTIVE",
  },
};

const FULL_PERMS = {
  canAdmit: true,
  canCollectPayments: true,
  canTransferSeat: true,
};

describe("deriveStudentRecordState", () => {
  const todayIso = "2026-12-08";

  it("prioritizes Dues (Remind primary, Collect secondary) over Renew when expired and owing", () => {
    const student: Student = {
      ...BASE_STUDENT,
      status: "EXPIRING",
      activeMembership: {
        ...BASE_STUDENT.activeMembership!,
        endDate: "2026-10-14",
        balanceDue: 100,
        balanceDuePaise: 10000,
      },
    };

    const res = deriveStudentRecordState(student, todayIso, FULL_PERMS);
    expect(res.statusLabel).toBe("Overdue");
    expect(res.statusTone).toBe("bad");
    expect(res.rowAction).toEqual({ kind: "REMIND", label: "Remind" });
    expect(res.sheetFocusedAction).toEqual({
      kind: "REMIND",
      label: "Send WhatsApp reminder",
    });
    expect(res.menuFlags.showCollect).toBe(true);
    expect(res.menuFlags.showRenew).toBe(true);
    expect(res.menuFlags.showPause).toBe(false);
    expect(res.menuFlags.showWhatsApp).toBe(false);
  });

  it("surfaces Renew when expired/expiring with zero dues, even if student.status is ACTIVE", () => {
    const student: Student = {
      ...BASE_STUDENT,
      status: "ACTIVE",
      activeMembership: {
        ...BASE_STUDENT.activeMembership!,
        endDate: "2026-10-15",
      },
    };

    const res = deriveStudentRecordState(student, todayIso, FULL_PERMS);
    expect(res.statusLabel).toBe("Expired");
    expect(res.rowAction).toEqual({ kind: "RENEW", label: "Renew" });
    expect(res.sheetFocusedAction).toEqual({
      kind: "RENEW",
      label: "Renew plan",
    });
    expect(res.menuFlags.showRenew).toBe(false);
    expect(res.menuFlags.showWhatsApp).toBe(true);
  });

  it("handles Paused/Frozen passes with Resume primary and hides Freeze menu item", () => {
    const student: Student = {
      ...BASE_STUDENT,
      status: "FROZEN",
      activeMembership: {
        ...BASE_STUDENT.activeMembership!,
        status: "PAUSED",
        balanceDuePaise: 20000,
      },
    };

    const res = deriveStudentRecordState(student, todayIso, FULL_PERMS);
    expect(res.statusLabel).toBe("Paused");
    expect(res.statusTone).toBe("neutral");
    expect(res.rowAction).toEqual({ kind: "RESUME", label: "Resume" });
    expect(res.sheetFocusedAction).toEqual({
      kind: "RESUME",
      label: "Resume plan",
    });
    expect(res.menuFlags.showPause).toBe(false);
    expect(res.menuFlags.showCollect).toBe(true);
  });

  it("hides operational mutations for Archived/Exited students", () => {
    const student: Student = {
      ...BASE_STUDENT,
      status: "EXITED",
      activeMembership: {
        ...BASE_STUDENT.activeMembership!,
        balanceDuePaise: 50000,
      },
    };

    const res = deriveStudentRecordState(student, todayIso, FULL_PERMS);
    expect(res.statusLabel).toBe("Left");
    expect(res.rowAction).toBeNull();
    expect(res.sheetFocusedAction).toEqual({
      kind: "VIEW_DETAILS",
      label: "View student details",
    });
    expect(res.menuFlags).toEqual({
      showCollect: false,
      showStartPlan: false,
      showRenew: false,
      showEdit: false,
      showChangeSeat: false,
      showPause: false,
      showWhatsApp: true,
    });
  });

  it("keeps Active students with zero dues uncluttered on rows and omits seat/pause when no activeMembership", () => {
    const activeClean = deriveStudentRecordState(BASE_STUDENT, todayIso, FULL_PERMS);
    expect(activeClean.statusLabel).toBe("Active");
    expect(activeClean.rowAction).toBeNull();
    expect(activeClean.sheetFocusedAction).toEqual({
      kind: "WHATSAPP",
      label: "Message on WhatsApp",
    });

    const staleOverdueWithFuturePass = deriveStudentRecordState(
      {
        ...BASE_STUDENT,
        status: "OVERDUE",
      },
      todayIso,
      FULL_PERMS
    );
    expect(staleOverdueWithFuturePass.statusLabel).toBe("Active");
    expect(staleOverdueWithFuturePass.statusTone).toBe("ok");
    expect(staleOverdueWithFuturePass.needsRenewal).toBe(false);
    expect(staleOverdueWithFuturePass.rowAction).toBeNull();

    const noMembership: Student = {
      ...BASE_STUDENT,
      activeMembership: undefined,
    };
    const noMemRes = deriveStudentRecordState(noMembership, todayIso, FULL_PERMS);
    expect(noMemRes.needsFirstPlan).toBe(true);
    expect(noMemRes.needsRenewal).toBe(false);
    expect(noMemRes.menuFlags.showChangeSeat).toBe(false);
    expect(noMemRes.menuFlags.showPause).toBe(false);
  });

  it("respects RBAC permission flags", () => {
    const restricted = deriveStudentRecordState(
      {
        ...BASE_STUDENT,
        status: "EXPIRING",
        activeMembership: {
          ...BASE_STUDENT.activeMembership!,
          endDate: "2026-10-14",
          balanceDuePaise: 10000,
        },
      },
      todayIso,
      { canAdmit: false, canCollectPayments: false, canTransferSeat: false }
    );
    expect(restricted.rowAction).toEqual({ kind: "REMIND", label: "Remind" });
    expect(restricted.menuFlags.showCollect).toBe(false);
    expect(restricted.menuFlags.showRenew).toBe(false);
    expect(restricted.menuFlags.showEdit).toBe(false);
    expect(restricted.menuFlags.showChangeSeat).toBe(false);
    expect(restricted.menuFlags.showPause).toBe(false);
  });
});
