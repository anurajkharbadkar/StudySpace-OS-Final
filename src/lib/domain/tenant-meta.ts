import type { StudySpaceDatabase } from "@/types";

export interface TenantExtensionMeta {
  seatHolds?: import("./seat-holds").SeatHoldRecord[];
  coupons?: import("./coupons").PromoCoupon[];
  periodLockDate?: string; // YYYY-MM-DD
  settlements?: Array<{
    id: string;
    date: string;
    method: "UPI" | "CARD" | "BANK_TRANSFER";
    amountPaise: number;
    utrNumber: string;
    reconciledBy: string;
    reconciledAt: string;
  }>;
  cashHandovers?: Array<{
    id: string;
    date: string;
    amountPaise: number;
    fromStaff: string;
    toOwner: string;
    notes?: string;
    createdAt: string;
  }>;
  helpdeskTickets?: Array<{
    id: string;
    studentId?: string;
    studentName: string;
    category: string;
    subject: string;
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
    createdAt: string;
  }>;
  referrals?: Array<{
    id: string;
    referrerStudentId: string;
    referredPhone: string;
    rewardPaise: number;
    status: "PENDING" | "CREDITED";
    createdAt: string;
  }>;
  creditWalletPaise?: number;
  featureFlags?: Record<string, boolean>;
}

export function getTenantExtensionMeta(
  db: StudySpaceDatabase,
  tenantId: string
): TenantExtensionMeta {
  const branch =
    (db.branches || []).find((b) => b.tenantId === tenantId && b.isDefault) ||
    (db.branches || []).find((b) => b.tenantId === tenantId);
  const cfg = branch?.focusRulesConfig as (Record<string, unknown> | undefined);
  const raw = cfg?._extMeta;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as TenantExtensionMeta;
  }
  return {};
}

export function setTenantExtensionMeta(
  db: StudySpaceDatabase,
  tenantId: string,
  updater: (prev: TenantExtensionMeta) => TenantExtensionMeta
): TenantExtensionMeta {
  const branches = db.branches || [];
  let idx = branches.findIndex((b) => b.tenantId === tenantId && b.isDefault);
  if (idx === -1) idx = branches.findIndex((b) => b.tenantId === tenantId);
  const prev = getTenantExtensionMeta(db, tenantId);
  const next = updater(prev);
  if (idx !== -1) {
    const b = branches[idx];
    const cfg = (b.focusRulesConfig ?? {}) as Record<string, unknown>;
    branches[idx] = {
      ...b,
      focusRulesConfig: {
        ...cfg,
        _extMeta: next,
      } as never,
    };
    db.branches = branches;
  }
  return next;
}
