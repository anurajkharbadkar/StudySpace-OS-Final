import { describe, it, expect, beforeEach } from "vitest";
import {
  generateReceiptNumber,
  generateStudentCode,
  resetSequenceCounters,
  formatReceiptNumber,
  parseReceiptNumber,
  formatStudentCode,
  parseStudentCode,
  SequenceCounterEngine,
} from "@/lib/domain/receipt-sequence";
import { getDatabase, saveDatabase, resetDatabase } from "@/lib/db";

describe("Unit: Sequential Unique Receipt & Student Code Engine (src/lib/domain/receipt-sequence.ts)", () => {
  beforeEach(async () => {
    await resetDatabase();
    await resetSequenceCounters();
  });

  describe("Formatting & Parsing Utilities", () => {
    it("formats and parses receipt numbers correctly", () => {
      expect(formatReceiptNumber(1, "APX", 2026)).toBe("APX-2026-0001");
      expect(formatReceiptNumber(87, "APX", 2026)).toBe("APX-2026-0087");
      expect(formatReceiptNumber(999, "APX", 2026)).toBe("APX-2026-0999");
      expect(formatReceiptNumber(10000, "APX", 2026)).toBe("APX-2026-10000");

      const parsed = parseReceiptNumber("APX-2026-0087");
      expect(parsed).toEqual({ prefix: "APX", year: 2026, sequence: 87 });

      expect(parseReceiptNumber("INVALID-FORMAT")).toBeNull();
      expect(() => formatReceiptNumber(0)).toThrow();
      expect(() => formatReceiptNumber(-1)).toThrow();
      expect(() => formatReceiptNumber(1.5)).toThrow();
    });

    it("formats and parses student codes correctly", () => {
      expect(formatStudentCode(1001, "APX")).toBe("APX-1001");
      expect(formatStudentCode(1059, "APX")).toBe("APX-1059");
      expect(formatStudentCode(5, "APX")).toBe("APX-0005");

      const parsed = parseStudentCode("APX-1059");
      expect(parsed).toEqual({ prefix: "APX", sequence: 1059 });

      expect(parseStudentCode("INVALID")).toBeNull();
      expect(() => formatStudentCode(0)).toThrow();
      expect(() => formatStudentCode(-5)).toThrow();
    });
  });

  describe("SequenceCounterEngine (In-Memory Engine)", () => {
    it("increments receipts monotonically and supports peek", () => {
      const engine = new SequenceCounterEngine({ "APX:2026": 10 });
      expect(engine.peekReceipt("APX", 2026)).toBe("APX-2026-0011");
      expect(engine.nextReceipt("APX", 2026)).toBe("APX-2026-0011");
      expect(engine.nextReceipt("APX", 2026)).toBe("APX-2026-0012");
      expect(engine.peekReceipt("APX", 2026)).toBe("APX-2026-0013");
    });

    it("increments student codes monotonically and supports peek", () => {
      const engine = new SequenceCounterEngine({}, { APX: 1040 });
      expect(engine.peekStudentCode("APX")).toBe("APX-1041");
      expect(engine.nextStudentCode("APX")).toBe("APX-1041");
      expect(engine.nextStudentCode("APX")).toBe("APX-1042");
    });
  });

  describe("generateReceiptNumber (Persistent Engine)", () => {
    it("generates strictly sequential, padded receipt numbers: APX-YYYY-0001 format", async () => {
      const r1 = await generateReceiptNumber("APX", 2026);
      const r2 = await generateReceiptNumber("APX", 2026);
      const r3 = await generateReceiptNumber("APX", 2026);

      expect(r1).toBe("APX-2026-0001");
      expect(r2).toBe("APX-2026-0002");
      expect(r3).toBe("APX-2026-0003");
    });

    it("guarantees strict monotonicity: each subsequent receipt number is strictly greater", async () => {
      const receipts: string[] = [];
      for (let i = 0; i < 20; i++) {
        receipts.push(await generateReceiptNumber("APX", 2026));
      }

      for (let i = 1; i < receipts.length; i++) {
        const prevSeq = parseInt(receipts[i - 1].split("-")[2], 10);
        const currSeq = parseInt(receipts[i].split("-")[2], 10);
        expect(currSeq).toBe(prevSeq + 1);
      }
    });

    it("guarantees 100% uniqueness under high concurrent generation (zero duplicate collision)", async () => {
      const concurrency = 50;
      const promises = Array.from({ length: concurrency }, () => generateReceiptNumber("APX", 2026));
      const results = await Promise.all(promises);

      expect(results).toHaveLength(concurrency);
      const uniqueSet = new Set(results);
      expect(uniqueSet.size).toBe(concurrency);
    });

    it("handles custom prefix and year options gracefully", async () => {
      const rCustom = await generateReceiptNumber("STUDY", 2027);
      expect(rCustom).toBe("STUDY-2027-0001");

      const rObject = await generateReceiptNumber({ prefix: "BRANCH", year: 2028 });
      expect(rObject).toBe("BRANCH-2028-0001");
    });
  });

  describe("generateStudentCode (Persistent Engine)", () => {
    it("generates sequential student codes in APX-XXXX format", async () => {
      const s1 = await generateStudentCode("APX");
      const s2 = await generateStudentCode("APX");

      expect(s1).toBe("APX-1001");
      expect(s2).toBe("APX-1002");
    });

    it("guarantees unique student codes under concurrent requests", async () => {
      const concurrency = 30;
      const results = await Promise.all(Array.from({ length: concurrency }, () => generateStudentCode("APX")));
      const uniqueSet = new Set(results);
      expect(uniqueSet.size).toBe(concurrency);
    });
  });

  describe("Self-Healing Rehydration", () => {
    it("recovers sequence from highest existing payment records when counters uninitialized", async () => {
      const db = await getDatabase();
      // Remove counters to trigger rehydration
      delete (db as any).counters;
      await saveDatabase(db);

      // Existing mock data has highest payment receipt APX-2026-086
      const nextReceipt = await generateReceiptNumber("APX", 2026);
      expect(nextReceipt).toBe("APX-2026-0087");
    });

    it("recovers student code from highest existing student records when counters uninitialized", async () => {
      const db = await getDatabase();
      // Remove counters to trigger rehydration
      delete (db as any).counters;
      await saveDatabase(db);

      // Existing mock data has highest student code APX-1058
      const nextStudent = await generateStudentCode("APX");
      expect(nextStudent).toBe("APX-1059");
    });
  });
});
