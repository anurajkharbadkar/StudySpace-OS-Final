import { describe, it, expect } from "vitest";
import {
  applyStableSnapshotOrder,
  compareNames,
  getDayGroupLabel,
  getPassGroup,
  getStudentMajorStatusGroup,
  sortAttendance,
  sortDuesAgeing,
  sortExpenses,
  sortLockers,
  sortPassesInGroup,
  sortPayments,
  sortStaff,
  sortStudents,
  sortWaitlist,
} from "@/lib/domain/sorting";
import type {
  AttendanceRecord,
  Expense,
  Locker,
  PaymentTransaction,
  Student,
  WaitlistEntry,
} from "@/types";

const TODAY = "2026-12-08";

function makeStudent(overrides: Partial<Student> & { id: string; fullName: string }): Student {
  return {
    studentCode: `APX-${overrides.id}`,
    phone: "+91 90000 00000",
    email: `${overrides.id}@example.com`,
    status: "ACTIVE",
    joinDate: "2026-01-01",
    ...overrides,
  };
}

describe("sorting domain helpers", () => {
  it("sorts names case-insensitively, ignoring leading spaces, and handles Devanagari", () => {
    const names = ["  vikram", "Arjun", "आरव", "कबीर", "arjun"];
    const sorted = [...names].sort(compareNames);
    expect(sorted[0].trim().toLowerCase()).toBe("arjun");
    expect(sorted[sorted.length - 1]).toBe("कबीर");
  });

  it("sorts Students by urgency (Ended/Overdue -> Dues -> Expiring <=7d -> Active) with empty endDates last", () => {
    const activeNoEnd = makeStudent({ id: "5", fullName: "Zoya", status: "ACTIVE" });
    const activeLater = makeStudent({
      id: "4",
      fullName: "Aarav",
      status: "ACTIVE",
      activeMembership: {
        id: "m4",
        planId: "p1",
        planName: "Monthly",
        shiftId: "s1",
        shiftName: "Morning",
        seatId: "st4",
        seatCode: "S-004",
        startDate: "2026-11-01",
        endDate: "2027-01-20",
        fee: 1000,
        paidAmount: 1000,
        balanceDue: 0,
        status: "ACTIVE",
      },
    });
    const expiringSoon = makeStudent({
      id: "3",
      fullName: "Kunal",
      status: "EXPIRING",
      activeMembership: {
        ...activeLater.activeMembership!,
        id: "m3",
        endDate: "2026-12-11",
      },
    });
    const hasDues = makeStudent({
      id: "2",
      fullName: "Priya",
      status: "ACTIVE",
      activeMembership: {
        ...activeLater.activeMembership!,
        id: "m2",
        endDate: "2026-12-30",
        balanceDue: 250,
        balanceDuePaise: 25000,
      },
    });
    const overdue = makeStudent({
      id: "1",
      fullName: "Rohan",
      status: "OVERDUE",
      activeMembership: {
        ...activeLater.activeMembership!,
        id: "m1",
        endDate: "2026-12-01",
      },
    });

    const sorted = sortStudents(
      [activeNoEnd, activeLater, expiringSoon, hasDues, overdue],
      "default",
      TODAY
    );
    expect(sorted.map((s) => s.id)).toEqual(["1", "3", "2", "4", "5"]);
    expect(
      sorted.map((s) => getStudentMajorStatusGroup(s, TODAY).key)
    ).toEqual(["EXPIRED", "EXPIRING", "ACTIVE", "ACTIVE", "NO_PLAN"]);
  });

  it("sorts Passes inside groups (Needs action, Active, Ended earlier)", () => {
    const needsDues = {
      studentId: "a",
      studentName: "A",
      studentStatus: "ACTIVE" as const,
      membership: {
        ...makeStudent({ id: "a", fullName: "A" }),
        id: "ma",
        planId: "p1",
        planName: "Monthly",
        shiftId: "s1",
        shiftName: "Morning",
        seatId: "1",
        seatCode: "S-001",
        startDate: "2026-11-01",
        endDate: "2026-12-20",
        fee: 1000,
        paidAmount: 500,
        balanceDue: 500,
        balanceDuePaise: 50000,
        status: "ACTIVE" as const,
      },
    };
    const activePass = {
      ...needsDues,
      studentId: "b",
      studentName: "B",
      membership: { ...needsDues.membership, balanceDue: 0, balanceDuePaise: 0 },
    };
    const endedPass = {
      ...activePass,
      studentId: "c",
      studentName: "C",
      membership: { ...activePass.membership, endDate: "2026-11-15" },
    };

    expect(getPassGroup(needsDues, TODAY)).toBe("NEEDS_ACTION");
    expect(getPassGroup(activePass, TODAY)).toBe("ACTIVE");
    expect(getPassGroup(endedPass, TODAY)).toBe("ENDED_EARLIER");

    const sortedEnded = sortPassesInGroup(
      [
        { ...endedPass, studentId: "old", membership: { ...endedPass.membership, endDate: "2026-10-01" } },
        { ...endedPass, studentId: "recent", membership: { ...endedPass.membership, endDate: "2026-11-20" } },
      ],
      "ENDED_EARLIER",
      "default"
    );
    expect(sortedEnded.map((x) => x.studentId)).toEqual(["recent", "old"]);
  });

  it("sorts Payments and Expenses newest first and computes Today/Yesterday group labels", () => {
    const payments: PaymentTransaction[] = [
      {
        id: "p1",
        receiptNo: "R-1",
        studentId: "s1",
        studentName: "A",
        studentPhone: "1",
        amount: 500,
        balanceRemaining: 0,
        method: "UPI",
        planName: "Monthly",
        seatCode: "S-01",
        date: "2026-12-07T10:00:00Z",
      },
      {
        id: "p2",
        receiptNo: "R-2",
        studentId: "s2",
        studentName: "B",
        studentPhone: "2",
        amount: 1500,
        balanceRemaining: 0,
        method: "CASH",
        planName: "Monthly",
        seatCode: "S-02",
        date: "2026-12-08T09:00:00Z",
      },
    ];
    expect(sortPayments(payments, "default").map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(sortPayments(payments, "highest_amount").map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(getDayGroupLabel("2026-12-08T09:00:00Z", TODAY)).toBe("Today");
    expect(getDayGroupLabel("2026-12-07T09:00:00Z", TODAY)).toBe("Yesterday");

    const expenses: Expense[] = [
      {
        id: "e1",
        tenantId: "t1",
        category: "OTHER",
        description: "Tea",
        amount: 200,
        amountPaise: 20000,
        date: "2026-12-01",
        recordedBy: "Owner",
      },
      {
        id: "e2",
        tenantId: "t1",
        category: "ELECTRICITY",
        description: "Power",
        amount: 5000,
        amountPaise: 500000,
        date: "2026-12-08",
        recordedBy: "Owner",
      },
    ];
    expect(sortExpenses(expenses, "default").map((e) => e.id)).toEqual(["e2", "e1"]);
  });

  it("sorts Attendance with still-inside longest duration first, then checked-out latest first", () => {
    const records: AttendanceRecord[] = [
      {
        id: "out-old",
        studentId: "1",
        studentName: "A",
        studentPhone: "1",
        seatCode: "S-01",
        shiftId: "sh1",
        shiftName: "Morning",
        type: "CHECK_OUT",
        timestamp: "09:00:00Z",
        date: "2026-12-08",
      },
      {
        id: "in-short",
        studentId: "2",
        studentName: "B",
        studentPhone: "2",
        seatCode: "S-02",
        shiftId: "sh1",
        shiftName: "Morning",
        type: "CHECK_IN",
        timestamp: "10:00:00Z",
        date: "2026-12-08",
      },
      {
        id: "in-long",
        studentId: "3",
        studentName: "C",
        studentPhone: "3",
        seatCode: "S-03",
        shiftId: "sh1",
        shiftName: "Morning",
        type: "CHECK_IN",
        timestamp: "05:00:00Z",
        date: "2026-12-08",
      },
      {
        id: "out-new",
        studentId: "4",
        studentName: "D",
        studentPhone: "4",
        seatCode: "S-04",
        shiftId: "sh1",
        shiftName: "Morning",
        type: "CHECK_OUT",
        timestamp: "11:00:00Z",
        date: "2026-12-08",
      },
    ];
    expect(sortAttendance(records, "default").map((r) => r.id)).toEqual([
      "in-long",
      "in-short",
      "out-new",
      "out-old",
    ]);
  });

  it("sorts Waitlist FIFO, Lockers urgent-first, Dues ageing oldest/largest first, and Staff by role", () => {
    const waitlist: WaitlistEntry[] = [
      {
        id: "w2",
        tenantId: "t1",
        studentName: "B",
        phone: "2",
        preferredShiftId: "s1",
        createdAt: "2026-12-05",
        status: "WAITING",
      },
      {
        id: "w1",
        tenantId: "t1",
        studentName: "A",
        phone: "1",
        preferredShiftId: "s1",
        createdAt: "2026-12-01",
        status: "WAITING",
      },
    ];
    expect(sortWaitlist(waitlist, "default").map((w) => w.id)).toEqual(["w1", "w2"]);

    const lockers: Locker[] = [
      {
        id: "l1",
        tenantId: "t1",
        lockerCode: "L-01",
        floor: 1,
        rentPaise: 10000,
        depositPaise: 50000,
        status: "AVAILABLE",
        keyStatus: "AT_DESK",
      },
      {
        id: "l2",
        tenantId: "t1",
        lockerCode: "L-10",
        floor: 1,
        rentPaise: 10000,
        depositPaise: 50000,
        status: "ASSIGNED",
        keyStatus: "WITH_STUDENT",
        assignedStudentId: "stu-ov",
      },
    ];
    const stuMap = new Map<string, Student>([
      ["stu-ov", makeStudent({ id: "stu-ov", fullName: "Overdue", status: "OVERDUE" })],
    ]);
    expect(sortLockers(lockers, "default", stuMap, TODAY).map((l) => l.id)).toEqual(["l2", "l1"]);

    const dues = sortDuesAgeing(
      [
        { student: makeStudent({ id: "d1", fullName: "A" }), balancePaise: 50000, daysOverdue: 15 },
        { student: makeStudent({ id: "d2", fullName: "B" }), balancePaise: 20000, daysOverdue: 95 },
        { student: makeStudent({ id: "d3", fullName: "C" }), balancePaise: 80000, daysOverdue: 95 },
      ],
      "default"
    );
    expect(dues.map((d) => d.student.id)).toEqual(["d3", "d2", "d1"]);

    const staff = sortStaff(
      [
        { id: "u1", name: "Zoya", role: "STAFF" },
        { id: "u2", name: "Aman", role: "OWNER" },
        { id: "u3", name: "Bharat", role: "MANAGER" },
      ],
      "default"
    );
    expect(staff.map((u) => u.id)).toEqual(["u2", "u3", "u1"]);
  });

  it("preserves snapshot order so rows do not jump after an inline action", () => {
    const updated = [{ id: "2" }, { id: "1" }, { id: "3" }];
    const stabilized = applyStableSnapshotOrder(updated, (x) => x.id, ["1", "2"]);
    expect(stabilized.map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});
