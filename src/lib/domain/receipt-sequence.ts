/**
 * src/lib/domain/receipt-sequence.ts
 * 
 * StudySpace OS - Monotonic Sequential Identifier Engine
 * Generates audit-compliant, unique, zero-padded receipt numbers (APX-YYYY-0001)
 * and student admission codes (APX-1001) with concurrency-safe mutex locks
 * and self-healing rehydration from database records.
 */

import { getDatabase, saveDatabase } from "@/lib/db";

/**
 * Formats a sequence number into a canonical receipt number: PREFIX-YYYY-XXXX.
 * E.g., formatReceiptNumber(1, 'APX', 2026) -> "APX-2026-0001"
 */
export function formatReceiptNumber(seq: number, prefix = "APX", year = new Date().getFullYear()): string {
  if (!Number.isInteger(seq) || seq <= 0) {
    throw new Error("Sequence number must be a positive integer");
  }
  const padded = seq.toString().padStart(4, "0");
  return `${prefix}-${year}-${padded}`;
}

/**
 * Parses a receipt number string into its components.
 */
export function parseReceiptNumber(receiptNo: string): { prefix: string; year: number; sequence: number } | null {
  if (!receiptNo || typeof receiptNo !== "string") return null;
  const match = /^([A-Z0-9]+)-(\d{4})-(\d+)$/.exec(receiptNo.trim());
  if (!match) return null;
  return {
    prefix: match[1],
    year: parseInt(match[2], 10),
    sequence: parseInt(match[3], 10),
  };
}

/**
 * Formats a sequence number into a canonical student code: PREFIX-XXXX.
 * E.g., formatStudentCode(1001, 'APX') -> "APX-1001"
 */
export function formatStudentCode(seq: number, prefix = "APX"): string {
  if (!Number.isInteger(seq) || seq <= 0) {
    throw new Error("Sequence number must be a positive integer");
  }
  const padded = seq.toString().padStart(4, "0");
  return `${prefix}-${padded}`;
}

/**
 * Parses a student code string into its components.
 */
export function parseStudentCode(studentCode: string): { prefix: string; sequence: number } | null {
  if (!studentCode || typeof studentCode !== "string") return null;
  const match = /^([A-Z0-9]+)-(\d+)$/.exec(studentCode.trim());
  if (!match) return null;
  return {
    prefix: match[1],
    sequence: parseInt(match[2], 10),
  };
}

/**
 * In-memory sequence counter engine for unit tests and local isolation.
 */
export class SequenceCounterEngine {
  private receiptCounters: Map<string, number> = new Map();
  private studentCounters: Map<string, number> = new Map();

  constructor(initialReceipts: Record<string, number> = {}, initialStudents: Record<string, number> = {}) {
    Object.entries(initialReceipts).forEach(([k, v]) => this.receiptCounters.set(k, v));
    Object.entries(initialStudents).forEach(([k, v]) => this.studentCounters.set(k, v));
  }

  public nextReceipt(prefix = "APX", year = new Date().getFullYear()): string {
    const key = `${prefix}:${year}`;
    const current = this.receiptCounters.get(key) || 0;
    const next = current + 1;
    this.receiptCounters.set(key, next);
    return formatReceiptNumber(next, prefix, year);
  }

  public nextStudentCode(prefix = "APX"): string {
    const key = prefix;
    const current = this.studentCounters.get(key) || 1000;
    const next = current + 1;
    this.studentCounters.set(key, next);
    return formatStudentCode(next, prefix);
  }

  public peekReceipt(prefix = "APX", year = new Date().getFullYear()): string {
    const key = `${prefix}:${year}`;
    const next = (this.receiptCounters.get(key) || 0) + 1;
    return formatReceiptNumber(next, prefix, year);
  }

  public peekStudentCode(prefix = "APX"): string {
    const key = prefix;
    const next = (this.studentCounters.get(key) || 1000) + 1;
    return formatStudentCode(next, prefix);
  }
}

// Global mutex to serialize concurrent generation calls and prevent race condition gaps/duplicates
let sequenceMutex = Promise.resolve();

function withSequenceMutex<T>(operation: () => Promise<T>): Promise<T> {
  const next = sequenceMutex.then(operation, operation);
  sequenceMutex = next.then(() => {}, () => {});
  return next;
}

export type GenerateReceiptOptions = {
  prefix?: string;
  year?: number;
};

export function allocateReceiptNumberInDb(
  db: {
    counters?: { receipts?: Record<string, number>; studentCodes?: Record<string, number> };
    payments: Array<{ receiptNo: string; tenantId?: string }>;
  },
  prefix = "APX",
  year = new Date().getFullYear(),
  tenantId?: string
): string {
  const cleanTenantId = tenantId?.trim();
  const counterKey = cleanTenantId
    ? `${cleanTenantId}:${prefix}:${year}`
    : `${prefix}:${year}`;
  if (!db.counters) {
    db.counters = { receipts: {}, studentCodes: {} };
  }
  if (!db.counters.receipts) {
    db.counters.receipts = {};
  }
  if (db.counters.receipts[counterKey] === undefined) {
    let maxFound = 0;
    for (const payment of db.payments) {
      if (cleanTenantId && (payment.tenantId || "tenant-apex") !== cleanTenantId) {
        continue;
      }
      const parsed = parseReceiptNumber(payment.receiptNo);
      if (parsed && parsed.prefix === prefix && parsed.year === year) {
        if (parsed.sequence > maxFound) maxFound = parsed.sequence;
      }
    }
    db.counters.receipts[counterKey] = maxFound;
  }
  const nextSeq = db.counters.receipts[counterKey] + 1;
  db.counters.receipts[counterKey] = nextSeq;
  return formatReceiptNumber(nextSeq, prefix, year);
}

export function allocateStudentCodeInDb(
  db: {
    counters?: { receipts?: Record<string, number>; studentCodes?: Record<string, number> };
    students: Array<{ studentCode: string; tenantId?: string }>;
  },
  prefix = "APX",
  tenantId?: string
): string {
  const cleanTenantId = tenantId?.trim();
  const counterKey = cleanTenantId ? `${cleanTenantId}:${prefix}` : prefix;
  if (!db.counters) {
    db.counters = { receipts: {}, studentCodes: {} };
  }
  if (!db.counters.studentCodes) {
    db.counters.studentCodes = {};
  }
  if (db.counters.studentCodes[counterKey] === undefined) {
    let maxFound = 1000;
    for (const student of db.students) {
      if (cleanTenantId && (student.tenantId || "tenant-apex") !== cleanTenantId) {
        continue;
      }
      const parsed = parseStudentCode(student.studentCode);
      if (parsed && parsed.prefix === prefix) {
        if (parsed.sequence > maxFound) maxFound = parsed.sequence;
      }
    }
    db.counters.studentCodes[counterKey] = maxFound;
  }
  const nextSeq = db.counters.studentCodes[counterKey] + 1;
  db.counters.studentCodes[counterKey] = nextSeq;
  return formatStudentCode(nextSeq, prefix);
}

/**
 * Generates the next monotonic receipt number atomically.
 * Supports both positional arguments: generateReceiptNumber('APX', 2026)
 * and options object: generateReceiptNumber({ prefix: 'APX', year: 2026 })
 */
export async function generateReceiptNumber(
  prefixOrOptions?: string | GenerateReceiptOptions,
  yearArg?: number
): Promise<string> {
  let prefix = "APX";
  let year = new Date().getFullYear();

  if (typeof prefixOrOptions === "string") {
    prefix = prefixOrOptions;
    if (typeof yearArg === "number") {
      year = yearArg;
    }
  } else if (prefixOrOptions && typeof prefixOrOptions === "object") {
    if (prefixOrOptions.prefix) prefix = prefixOrOptions.prefix;
    if (typeof prefixOrOptions.year === "number") year = prefixOrOptions.year;
  }

  return withSequenceMutex(async () => {
    const counterKey = `${prefix}:${year}`;
    const db = await getDatabase();

    if (!db.counters) {
      db.counters = { receipts: {}, studentCodes: {} };
    }
    if (!db.counters.receipts) {
      db.counters.receipts = {};
    }

    // Self-healing rehydration if counter uninitialized
    if (db.counters.receipts[counterKey] === undefined) {
      let maxFound = 0;
      for (const payment of db.payments) {
        const parsed = parseReceiptNumber(payment.receiptNo);
        if (parsed && parsed.prefix === prefix && parsed.year === year) {
          if (parsed.sequence > maxFound) maxFound = parsed.sequence;
        }
      }
      db.counters.receipts[counterKey] = maxFound;
    }

    const nextSeq = db.counters.receipts[counterKey] + 1;
    db.counters.receipts[counterKey] = nextSeq;

    await saveDatabase(db);
    return formatReceiptNumber(nextSeq, prefix, year);
  });
}

export type GenerateStudentCodeOptions = {
  prefix?: string;
};

/**
 * Generates the next monotonic student code atomically.
 * Supports both positional arguments: generateStudentCode('APX')
 * and options object: generateStudentCode({ prefix: 'APX' })
 */
export async function generateStudentCode(
  prefixOrOptions?: string | GenerateStudentCodeOptions
): Promise<string> {
  let prefix = "APX";

  if (typeof prefixOrOptions === "string") {
    prefix = prefixOrOptions;
  } else if (prefixOrOptions && typeof prefixOrOptions === "object") {
    if (prefixOrOptions.prefix) prefix = prefixOrOptions.prefix;
  }

  return withSequenceMutex(async () => {
    const counterKey = prefix;
    const db = await getDatabase();

    if (!db.counters) {
      db.counters = { receipts: {}, studentCodes: {} };
    }
    if (!db.counters.studentCodes) {
      db.counters.studentCodes = {};
    }

    // Self-healing rehydration if counter uninitialized
    if (db.counters.studentCodes[counterKey] === undefined) {
      let maxFound = 1000;
      for (const student of db.students) {
        const parsed = parseStudentCode(student.studentCode);
        if (parsed && parsed.prefix === prefix) {
          if (parsed.sequence > maxFound) maxFound = parsed.sequence;
        }
      }
      db.counters.studentCodes[counterKey] = maxFound;
    }

    const nextSeq = db.counters.studentCodes[counterKey] + 1;
    db.counters.studentCodes[counterKey] = nextSeq;

    await saveDatabase(db);
    return formatStudentCode(nextSeq, prefix);
  });
}

/**
 * Resets sequence counters in database (primarily used by test suites).
 */
export async function resetSequenceCounters(): Promise<void> {
  return withSequenceMutex(async () => {
    const db = await getDatabase();
    const currentYear = new Date().getFullYear();
    db.counters = {
      receipts: {
        "APX:2026": 0,
        [`APX:${currentYear}`]: 0,
      },
      studentCodes: {
        APX: 1000,
      },
    };
    await saveDatabase(db);
  });
}
