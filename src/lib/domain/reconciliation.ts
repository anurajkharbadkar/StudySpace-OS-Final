import type { Branch, StudySpaceDatabase, Tenant } from "@/types";
import { rupeesToPaise } from "@/lib/money";
import { allocateUniqueBranchSlug } from "./tenant-identifiers";

export interface FinancialSnapshot {
  tenantId: string;
  studentCount: number;
  membershipCount: number;
  receiptCount: number;
  totalFeePaise: number;
  totalPaidPaise: number;
  totalBalanceDuePaise: number;
  totalDepositPaise: number;
  netPaymentsPaise: number;
}

export interface ReconciliationResult {
  tenantId: string;
  matched: boolean;
  discrepancies: string[];
  before: FinancialSnapshot;
  after: FinancialSnapshot;
}

export function defaultBranchIdForTenant(tenantId: string): string {
  return `branch-${tenantId}-main`;
}

export function buildDefaultBranchForTenant(
  tenant: Tenant,
  existingBranches: Branch[] = []
): Branch {
  const slug = allocateUniqueBranchSlug({
    branches: existingBranches,
    tenantSlug: tenant.slug || tenant.name || tenant.code || tenant.id,
    branchNameOrCode: "main",
  });
  return {
    id: defaultBranchIdForTenant(tenant.id),
    tenantId: tenant.id,
    name: `${tenant.name} — Main Branch`,
    code: `${tenant.code || "MAIN"}-01`,
    slug,
    address: tenant.address || "",
    phone: tenant.phone || "",
    openingHours: "06:00 AM - 11:00 PM",
    receiptPrefix: tenant.receiptPrefix || tenant.code || "LIB",
    gracePeriodDays: 3,
    expiringWindowDays: 7,
    seatHoldMinutes: 10,
    isDefault: true,
    isActive: true,
    createdAt: tenant.createdAt || new Date().toISOString(),
  };
}

export function captureFinancialSnapshot(
  db: StudySpaceDatabase,
  tenantId: string
): FinancialSnapshot {
  const students = (db.students ?? []).filter(
    (s) => !s.tenantId || s.tenantId === tenantId
  );
  const memberships = students
    .map((s) => s.activeMembership)
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  const payments = (db.payments ?? []).filter(
    (p) => !p.tenantId || p.tenantId === tenantId
  );

  let totalFeePaise = 0;
  let totalPaidPaise = 0;
  let totalBalanceDuePaise = 0;
  for (const m of memberships) {
    totalFeePaise += m.feePaise ?? rupeesToPaise(m.fee || 0);
    totalPaidPaise += m.paidAmountPaise ?? rupeesToPaise(m.paidAmount || 0);
    totalBalanceDuePaise += m.balanceDuePaise ?? rupeesToPaise(m.balanceDue || 0);
  }

  let totalDepositPaise = 0;
  for (const s of students) {
    totalDepositPaise += s.depositPaise ?? rupeesToPaise(s.deposit || 0);
  }

  let netPaymentsPaise = 0;
  for (const p of payments) {
    const amt = p.amountPaise ?? rupeesToPaise(p.amount || 0);
    netPaymentsPaise += p.transactionType === "REFUND" ? -amt : amt;
  }

  return {
    tenantId,
    studentCount: students.length,
    membershipCount: memberships.length,
    receiptCount: payments.length,
    totalFeePaise,
    totalPaidPaise,
    totalBalanceDuePaise,
    totalDepositPaise,
    netPaymentsPaise,
  };
}

/**
 * Idempotently creates a default branch for every tenant and backfills `branchId`
 * onto all unbranched entities, preserving all monetary values.
 */
export function backfillDefaultBranches(db: StudySpaceDatabase): {
  branchesCreated: number;
  recordsBackfilled: number;
} {
  const tenants = db.tenants ?? [];
  const branches = db.branches ?? [];
  let branchesCreated = 0;
  let recordsBackfilled = 0;

  const defaultBranchByTenant = new Map<string, string>();
  for (const tenant of tenants) {
    let existing = branches.find(
      (b) => b.tenantId === tenant.id && b.isDefault
    );
    if (!existing) {
      existing = branches.find((b) => b.tenantId === tenant.id);
    }
    if (!existing) {
      existing = buildDefaultBranchForTenant(tenant, branches);
      branches.push(existing);
      branchesCreated++;
    }
    defaultBranchByTenant.set(tenant.id, existing.id);
  }

  const studentTenantById = new Map<string, string>();
  const studentBranchById = new Map<string, string>();
  for (const s of db.students ?? []) {
    if (s.tenantId) studentTenantById.set(s.id, s.tenantId);
  }

  const assignBranch = <T extends { tenantId?: string; branchId?: string }>(
    items: T[] | undefined
  ) => {
    for (const item of items ?? []) {
      const tid = item.tenantId;
      if (!tid) continue;
      const bid = defaultBranchByTenant.get(tid) || defaultBranchIdForTenant(tid);
      if (!item.branchId) {
        item.branchId = bid;
        recordsBackfilled++;
      }
    }
  };

  assignBranch(db.seats as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.shifts as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.plans as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.students as Array<{ tenantId?: string; branchId?: string }>);
  for (const s of db.students ?? []) {
    if (s.branchId) studentBranchById.set(s.id, s.branchId);
  }
  for (const m of (db.memberships ?? []) as Array<{
    tenantId?: string;
    branchId?: string;
    studentId?: string;
  }>) {
    if (!m.branchId) {
      const tid = m.tenantId || (m.studentId ? studentTenantById.get(m.studentId) : undefined);
      const bid =
        (m.studentId ? studentBranchById.get(m.studentId) : undefined) ||
        (tid ? defaultBranchByTenant.get(tid) || defaultBranchIdForTenant(tid) : undefined);
      if (bid) {
        m.branchId = bid;
        recordsBackfilled++;
      }
    }
  }
  assignBranch(db.payments as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.expenses as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.dailyClosings as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.lockers as Array<{ tenantId?: string; branchId?: string }>);
  assignBranch(db.waitlist as Array<{ tenantId?: string; branchId?: string }>);

  for (const student of db.students ?? []) {
    if (student.activeMembership) {
      const m = student.activeMembership as { tenantId?: string; branchId?: string };
      if (!m.branchId) {
        const tid = m.tenantId || student.tenantId;
        const resolvedBranch =
          student.branchId ||
          (tid ? defaultBranchByTenant.get(tid) || defaultBranchIdForTenant(tid) : undefined);
        if (resolvedBranch) {
          m.branchId = resolvedBranch;
          recordsBackfilled++;
        }
      }
    }
  }

  db.branches = branches;
  return { branchesCreated, recordsBackfilled };
}

export function reconcileSnapshots(
  before: FinancialSnapshot,
  after: FinancialSnapshot
): ReconciliationResult {
  const discrepancies: string[] = [];
  const fields: Array<keyof Omit<FinancialSnapshot, "tenantId">> = [
    "studentCount",
    "membershipCount",
    "receiptCount",
    "totalFeePaise",
    "totalPaidPaise",
    "totalBalanceDuePaise",
    "totalDepositPaise",
    "netPaymentsPaise",
  ];

  for (const f of fields) {
    if (before[f] !== after[f]) {
      discrepancies.push(`${f}: before=${before[f]} after=${after[f]}`);
    }
  }

  return {
    tenantId: before.tenantId,
    matched: discrepancies.length === 0,
    discrepancies,
    before,
    after,
  };
}
