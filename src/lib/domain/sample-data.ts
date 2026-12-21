import type {
  AttendanceRecord,
  Membership,
  PaymentTransaction,
  Student,
  StudentLead,
  StudySpaceDatabase,
} from "@/types";
import type { SampleBatchMeta } from "./tenant-meta";
import { setSampleBatchMeta } from "./tenant-meta";

const SAMPLE_NAMES = [
  "Sample — Aarav Deshmukh",
  "Sample — Priya Sharma",
  "Sample — Rohan Kulkarni",
  "Sample — Sneha Patil",
  "Sample — Siddharth Joshi",
  "Sample — Kavita Verma",
  "Sample — Aditya Nair",
  "Sample — Meera Iyer",
  "Sample — Omkar Shinde",
  "Sample — Ananya Rao",
  "Sample — Vivek Tiwari",
  "Sample — Pooja Sawant",
] as const;

/**
 * Returns true if a record or ID belongs to an isolated explore-mode SampleBatch.
 * Every sample record carries the `smp-` ID prefix so Postgres and JSON snapshots
 * stay 100% consistent without requiring schema columns.
 */
export function isSampleRecord(
  itemOrId?: string | { id?: string; isSample?: boolean } | null
): boolean {
  if (!itemOrId) return false;
  if (typeof itemOrId === "string") {
    return itemOrId.startsWith("smp-");
  }
  if (itemOrId.isSample === true) return true;
  return typeof itemOrId.id === "string" && itemOrId.id.startsWith("smp-");
}

function addDaysIso(baseIso: string, delta: number): string {
  const parts = baseIso.split("-").map(Number);
  const dt =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + delta))
      : new Date(Date.now() + delta * 86_400_000);
  return dt.toISOString().slice(0, 10);
}

/**
 * Generates an isolated 12-student sample library batch (`smp-*` IDs) for a tenant.
 * Does not modify real seats, shifts, plans, or branch settings.
 */
export function createSampleBatchInDb(params: {
  db: StudySpaceDatabase;
  tenantId: string;
  branchId: string;
  todayIso?: string;
}): SampleBatchMeta {
  const { db, tenantId, branchId } = params;
  const now = new Date();
  const todayIso = params.todayIso || now.toISOString().slice(0, 10);
  const tag = Date.now().toString(36);
  const batchId = `smp-batch-${tag}`;

  const tenantShifts = (db.shifts ?? []).filter((s) => (s.tenantId || "") === tenantId);
  const defaultShift = tenantShifts[0] || {
    id: "shift-sample",
    name: "Morning Shift",
  };
  const tenantPlans = (db.plans ?? []).filter((p) => (p.tenantId || "") === tenantId);
  const defaultPlan = tenantPlans[0] || {
    id: "plan-sample",
    name: "Monthly Pass",
    basePrice: 1200,
    basePricePaise: 120000,
  };
  const feeRupees = defaultPlan.basePrice || 1200;
  const feePaise = defaultPlan.basePricePaise || feeRupees * 100;

  const newStudents: Student[] = [];
  const newMemberships: Membership[] = [];
  const newPayments: PaymentTransaction[] = [];
  const newAttendances: AttendanceRecord[] = [];
  const newLeads: StudentLead[] = [];

  for (let i = 0; i < 12; i++) {
    const idxStr = String(i + 1).padStart(2, "0");
    const studentId = `smp-stu-${tag}-${idxStr}`;
    const memId = `smp-mem-${tag}-${idxStr}`;
    const shift = tenantShifts[i % Math.max(1, tenantShifts.length)] || defaultShift;
    const seatCode = `SMP-${idxStr}`;
    const phone = `90000900${idxStr}`;

    let status: Student["status"] = "ACTIVE";
    let memStatus: Membership["status"] = "ACTIVE";
    let endOffset = 20 - i;
    let duesPaise = 0;

    if (i >= 5 && i <= 7) {
      status = "EXPIRING";
      endOffset = i - 3;
    } else if (i === 8 || i === 9) {
      status = "ACTIVE";
      endOffset = 14;
      duesPaise = 50000;
    } else if (i >= 10) {
      status = "FROZEN";
      memStatus = "PAUSED";
      endOffset = 18;
    }

    const startDate = addDaysIso(todayIso, -15);
    const endDate = addDaysIso(todayIso, endOffset);
    const duesRupees = Math.round(duesPaise / 100);
    const paidPaise = Math.max(0, feePaise - duesPaise);
    const paidRupees = Math.round(paidPaise / 100);

    const membership: Membership = {
      id: memId,
      planId: defaultPlan.id,
      planName: defaultPlan.name,
      shiftId: shift.id,
      shiftName: shift.name,
      seatId: "",
      seatCode,
      startDate,
      endDate,
      fee: feeRupees,
      feePaise,
      paidAmount: paidRupees,
      paidAmountPaise: paidPaise,
      balanceDue: duesRupees,
      balanceDuePaise: duesPaise,
      status: memStatus,
      studentId,
      studentName: SAMPLE_NAMES[i],
      isSample: true,
    };

    newMemberships.push(membership);
    newStudents.push({
      id: studentId,
      tenantId,
      branchId,
      studentCode: `SMP-${idxStr}`,
      fullName: SAMPLE_NAMES[i],
      phone,
      email: "",
      status,
      joinDate: startDate,
      activeMembership: membership,
      notes: "Sample student for onboarding exploration",
      isSample: true,
    });

    if (i < 8) {
      newPayments.push({
        id: `smp-pay-${tag}-${idxStr}`,
        tenantId,
        branchId,
        studentId,
        studentName: SAMPLE_NAMES[i],
        studentPhone: phone,
        receiptNo: `SMP-R-${idxStr}`,
        date: todayIso,
        amount: paidRupees,
        amountPaise: paidPaise,
        method: i % 2 === 0 ? "UPI" : "CASH",
        transactionType: "ADMISSION",
        planName: defaultPlan.name,
        seatCode,
        balanceRemaining: duesRupees,
        balanceRemainingPaise: duesPaise,
        notes: "Sample fee receipt (excluded from real closings)",
        isSample: true,
      });
    }

    if (i < 6) {
      newAttendances.push({
        id: `smp-att-${tag}-${idxStr}`,
        tenantId,
        studentId,
        studentName: SAMPLE_NAMES[i],
        studentPhone: phone,
        seatCode,
        shiftId: shift.id,
        shiftName: shift.name,
        type: i % 2 === 0 ? "CHECK_IN" : "CHECK_OUT",
        timestamp: i % 2 === 0 ? "07:15 AM" : "02:05 PM",
        date: todayIso,
        source: "MANUAL",
        isSample: true,
      });
    }
  }

  newLeads.push(
    {
      id: `smp-lead-${tag}-01`,
      tenantId,
      branchId,
      leadCode: "SMP-L-01",
      fullName: "Sample — Vikram Kulkarni",
      phone: "9000080001",
      source: "walk_in",
      stage: "new",
      outcome: "OPEN",
      priority: "HOT",
      score: 75,
      examGoal: "UPSC",
      notes: "Sample walk-in enquiry",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      isSample: true,
    },
    {
      id: `smp-lead-${tag}-02`,
      tenantId,
      branchId,
      leadCode: "SMP-L-02",
      fullName: "Sample — Neha Joshi",
      phone: "9000080002",
      source: "public_page",
      stage: "visit_scheduled",
      outcome: "OPEN",
      priority: "WARM",
      score: 60,
      examGoal: "CA",
      notes: "Sample public page enquiry",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      isSample: true,
    }
  );

  db.students = [...newStudents, ...(db.students ?? [])];
  db.memberships = [...newMemberships, ...(db.memberships ?? [])];
  db.payments = [...newPayments, ...(db.payments ?? [])];
  const mergedAttendance = [...newAttendances, ...(db.attendances ?? db.attendance ?? [])];
  db.attendances = mergedAttendance;
  db.attendance = mergedAttendance;
  db.studentLeads = [...newLeads, ...(db.studentLeads ?? [])];

  const meta: SampleBatchMeta = {
    id: batchId,
    createdAt: now.toISOString(),
    recordCounts: {
      students: newStudents.length,
      payments: newPayments.length,
      attendance: newAttendances.length,
      leads: newLeads.length,
    },
  };
  setSampleBatchMeta(db, tenantId, meta);
  return meta;
}

/**
 * Cleanly strips all sample records (`smp-*` or `isSample: true`) belonging to `tenantId`.
 */
export function stripSampleBatchFromDb(
  db: StudySpaceDatabase,
  tenantId: string
): { students: number; payments: number; attendance: number; leads: number } {
  const inTenant = (item: { tenantId?: string }) =>
    !item.tenantId || item.tenantId === tenantId;

  const isTargetSample = (item: { id?: string; isSample?: boolean; tenantId?: string }) =>
    inTenant(item) && isSampleRecord(item);

  const removedStudents = (db.students ?? []).filter(isTargetSample).length;
  const removedPayments = (db.payments ?? []).filter(isTargetSample).length;
  const rawAtt = db.attendances ?? db.attendance ?? [];
  const removedAttendance = rawAtt.filter(isTargetSample).length;
  const removedLeads = (db.studentLeads ?? []).filter(isTargetSample).length;

  db.students = (db.students ?? []).filter((s) => !isTargetSample(s));
  db.memberships = (db.memberships ?? []).filter((m) => !isTargetSample(m));
  db.payments = (db.payments ?? []).filter((p) => !isTargetSample(p));
  const nextAtt = rawAtt.filter((a) => !isTargetSample(a));
  db.attendances = nextAtt;
  db.attendance = nextAtt;
  db.activeSessions = (db.activeSessions ?? []).filter((s) => !isTargetSample(s));
  db.studentLeads = (db.studentLeads ?? []).filter((l) => !isTargetSample(l));

  setSampleBatchMeta(db, tenantId, undefined);
  return {
    students: removedStudents,
    payments: removedPayments,
    attendance: removedAttendance,
    leads: removedLeads,
  };
}
