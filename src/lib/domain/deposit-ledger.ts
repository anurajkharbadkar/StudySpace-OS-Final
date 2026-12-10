import crypto from "crypto";
import type { DepositLedgerEntry, PaymentMethod, StudySpaceDatabase } from "@/types";

export function recordDepositLedgerEntry(
  db: StudySpaceDatabase,
  entry: {
    tenantId: string;
    studentId: string;
    type: DepositLedgerEntry["type"];
    amountPaise: number;
    balanceAfterPaise: number;
    method?: PaymentMethod;
    paymentId?: string;
    reason?: string;
    recordedBy?: string;
  }
): DepositLedgerEntry {
  const item: DepositLedgerEntry = {
    id: `dep-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
    tenantId: entry.tenantId,
    studentId: entry.studentId,
    type: entry.type,
    amountPaise: Math.max(0, Math.round(entry.amountPaise)),
    balanceAfterPaise: Math.max(0, Math.round(entry.balanceAfterPaise)),
    ...(entry.method ? { method: entry.method } : {}),
    ...(entry.paymentId ? { paymentId: entry.paymentId } : {}),
    ...(entry.reason ? { reason: entry.reason } : {}),
    ...(entry.recordedBy ? { recordedBy: entry.recordedBy } : {}),
    createdAt: new Date().toISOString(),
  };

  db.depositLedger = [item, ...(db.depositLedger || [])];
  return item;
}
