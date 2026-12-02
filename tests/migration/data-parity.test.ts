import { describe, it, expect } from "vitest";
import { getDatabase } from "@/lib/db";
import { computeMigrationChecksum } from "../../scripts/migrate-json-to-pg";

describe("Sprint 3 Migration: JSON-to-PostgreSQL Checksum Parity", () => {
  it("computes deterministic row counts and integer paise totals from repository DB", async () => {
    const db = await getDatabase();
    const checksum = computeMigrationChecksum(db);

    expect(checksum.tenants).toBeGreaterThanOrEqual(1);
    expect(checksum.seats).toBe(db.seats.length);
    expect(checksum.students).toBe(db.students.length);
    expect(checksum.payments).toBe(db.payments.length);
    expect(Number.isInteger(checksum.totalCollectedPaise)).toBe(true);
    expect(checksum.totalCollectedPaise).toBeGreaterThanOrEqual(0);
  });
});
