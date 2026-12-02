import { describe, it, expect } from "vitest";
import {
  doesShiftOverlap,
  doesDateRangeOverlap,
  validateSeatShiftAvailability,
  normalizeShiftCode,
  SHIFT_COLLISION_MATRIX,
  ShiftCode,
} from "@/lib/domain/shift-collision";
import type { ActiveMembership } from "@/types";

describe("Unit: Shift Collision & Conflict Prevention Engine (src/lib/domain/shift-collision.ts)", () => {
  const ALL_SHIFTS: ShiftCode[] = ["MORN", "AFTN", "EVEN", "NIGHT", "FULL"];

  describe("Shift Window Intersect Matrix (All 25 Combinations)", () => {
    const expectedOverlapMatrix: Record<ShiftCode, Record<ShiftCode, boolean>> = {
      MORN: { MORN: true,  AFTN: false, EVEN: false, NIGHT: false, FULL: true  },
      AFTN: { MORN: false, AFTN: true,  EVEN: true,  NIGHT: false, FULL: true  },
      EVEN: { MORN: false, AFTN: true,  EVEN: true,  NIGHT: false, FULL: true  },
      NIGHT: { MORN: false, AFTN: false, EVEN: false, NIGHT: true,  FULL: true  },
      FULL: { MORN: true,  AFTN: true,  EVEN: true,  NIGHT: true,  FULL: true  },
    };

    ALL_SHIFTS.forEach((shiftA) => {
      ALL_SHIFTS.forEach((shiftB) => {
        const expected = expectedOverlapMatrix[shiftA][shiftB];
        it(`evaluates doesShiftOverlap(${shiftA}, ${shiftB}) === ${expected}`, () => {
          expect(doesShiftOverlap(shiftA, shiftB)).toBe(expected);
          expect(SHIFT_COLLISION_MATRIX[shiftA][shiftB]).toBe(expected);
        });
      });
    });

    it("enforces mathematical symmetry: doesShiftOverlap(A, B) === doesShiftOverlap(B, A)", () => {
      for (const a of ALL_SHIFTS) {
        for (const b of ALL_SHIFTS) {
          expect(doesShiftOverlap(a, b)).toBe(doesShiftOverlap(b, a));
        }
      }
    });

    it("enforces reflexivity: any shift always overlaps with itself", () => {
      for (const shift of ALL_SHIFTS) {
        expect(doesShiftOverlap(shift, shift)).toBe(true);
      }
    });

    it("enforces FULL DAY dominance: FULL overlaps with every other shift", () => {
      for (const shift of ALL_SHIFTS) {
        expect(doesShiftOverlap("FULL", shift)).toBe(true);
        expect(doesShiftOverlap(shift, "FULL")).toBe(true);
      }
    });

    it("verifies disjoint shift pairs", () => {
      expect(doesShiftOverlap("MORN", "AFTN")).toBe(false);
      expect(doesShiftOverlap("MORN", "EVEN")).toBe(false);
      expect(doesShiftOverlap("MORN", "NIGHT")).toBe(false);
      expect(doesShiftOverlap("AFTN", "NIGHT")).toBe(false);
      expect(doesShiftOverlap("EVEN", "NIGHT")).toBe(false);
    });

    it("verifies afternoon and evening overlap by 2 hours (16:00 to 18:00)", () => {
      expect(doesShiftOverlap("AFTN", "EVEN")).toBe(true);
      expect(doesShiftOverlap("EVEN", "AFTN")).toBe(true);
    });
  });

  describe("Shift Code Normalization", () => {
    it("normalizes uppercase and lowercase strings", () => {
      expect(normalizeShiftCode("morn")).toBe("MORN");
      expect(normalizeShiftCode("MORN")).toBe("MORN");
      expect(normalizeShiftCode("shift-morning")).toBe("MORN");
      expect(normalizeShiftCode("morning")).toBe("MORN");
      expect(normalizeShiftCode("aftn")).toBe("AFTN");
      expect(normalizeShiftCode("shift-afternoon")).toBe("AFTN");
      expect(normalizeShiftCode("even")).toBe("EVEN");
      expect(normalizeShiftCode("shift-evening")).toBe("EVEN");
      expect(normalizeShiftCode("night")).toBe("NIGHT");
      expect(normalizeShiftCode("shift-night")).toBe("NIGHT");
      expect(normalizeShiftCode("night-owl")).toBe("NIGHT");
      expect(normalizeShiftCode("night_owl")).toBe("NIGHT");
      expect(normalizeShiftCode("full")).toBe("FULL");
      expect(normalizeShiftCode("shift-fullday")).toBe("FULL");
      expect(normalizeShiftCode("full day")).toBe("FULL");
    });

    it("throws an error on unrecognized or empty shift inputs", () => {
      expect(() => normalizeShiftCode("")).toThrow();
      expect(() => normalizeShiftCode("INVALID_SHIFT")).toThrow();
      // @ts-expect-error test invalid type
      expect(() => normalizeShiftCode(null)).toThrow();
    });
  });

  describe("doesDateRangeOverlap (Closed-Interval Date Math)", () => {
    it("detects identical date ranges as overlapping", () => {
      expect(doesDateRangeOverlap("2026-10-01", "2026-10-31", "2026-10-01", "2026-10-31")).toBe(true);
    });

    it("detects fully enclosed sub-ranges as overlapping", () => {
      expect(doesDateRangeOverlap("2026-10-01", "2026-12-31", "2026-10-15", "2026-10-30")).toBe(true);
      expect(doesDateRangeOverlap("2026-10-15", "2026-10-30", "2026-10-01", "2026-12-31")).toBe(true);
    });

    it("detects overlapping dates that partially intersect", () => {
      expect(doesDateRangeOverlap("2026-10-01", "2026-10-20", "2026-10-15", "2026-10-31")).toBe(true);
      expect(doesDateRangeOverlap("2026-10-15", "2026-10-31", "2026-10-01", "2026-10-20")).toBe(true);
    });

    it("detects single-day boundary touches as overlapping (inclusive dates)", () => {
      expect(doesDateRangeOverlap("2026-10-01", "2026-10-15", "2026-10-15", "2026-10-31")).toBe(true);
      expect(doesDateRangeOverlap("2026-10-15", "2026-10-31", "2026-10-01", "2026-10-15")).toBe(true);
    });

    it("identifies completely disjoint dates as non-overlapping", () => {
      expect(doesDateRangeOverlap("2026-10-01", "2026-10-14", "2026-10-15", "2026-10-31")).toBe(false);
      expect(doesDateRangeOverlap("2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31")).toBe(false);
    });

    it("throws error on invalid date formats or inverted start/end", () => {
      expect(() => doesDateRangeOverlap("invalid", "2026-10-31", "2026-10-01", "2026-10-31")).toThrow();
      expect(() => doesDateRangeOverlap("2026-10-31", "2026-10-01", "2026-10-01", "2026-10-31")).toThrow();
    });
  });

  describe("validateSeatShiftAvailability (Comprehensive Business Rules)", () => {
    const makeMembership = (override: Partial<ActiveMembership> = {}): ActiveMembership => ({
      id: "mem-existing-1",
      planId: "plan-monthly",
      planName: "Monthly Pass",
      shiftId: "shift-morning",
      shiftName: "Morning Shift",
      seatId: "seat-10",
      seatCode: "S-010",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      fee: 1200,
      feePaise: 120000,
      paidAmount: 1200,
      paidAmountPaise: 120000,
      balanceDue: 0,
      balanceDuePaise: 0,
      status: "ACTIVE",
      ...override,
    });

    it("allows booking on an entirely vacant desk with no existing memberships", () => {
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-01", "2026-10-31", []);
      expect(res.available).toBe(true);
      expect(res.conflictReason).toBeUndefined();
    });

    it("allows booking if existing memberships belong to different seats", () => {
      const existing = [makeMembership({ seatId: "seat-99" })];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-01", "2026-10-31", existing);
      expect(res.available).toBe(true);
    });

    it("rejects booking same shift on same seat with overlapping dates", () => {
      const existing = [makeMembership({ seatId: "seat-10", shiftId: "shift-morning" })];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-15", "2026-11-15", existing);
      expect(res.available).toBe(false);
      expect(res.conflictReason).toContain("already reserved");
    });

    it("allows booking same shift on same seat with DISJOINT dates (sequential renewal/turnover)", () => {
      const existing = [makeMembership({ seatId: "seat-10", startDate: "2026-10-01", endDate: "2026-10-31" })];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-11-01", "2026-11-30", existing);
      expect(res.available).toBe(true);
    });

    it("allows booking DISJOINT shifts on the same seat during overlapping dates (Seat Multiplexing)", () => {
      const existing = [makeMembership({ seatId: "seat-10", shiftId: "shift-morning" })];
      const res = validateSeatShiftAvailability("seat-10", "NIGHT", "2026-10-01", "2026-10-31", existing);
      expect(res.available).toBe(true);
    });

    it("rejects FULL DAY booking on a seat with active Morning student", () => {
      const existing = [makeMembership({ seatId: "seat-10", shiftId: "shift-morning" })];
      const res = validateSeatShiftAvailability("seat-10", "FULL", "2026-10-01", "2026-10-31", existing);
      expect(res.available).toBe(false);
      expect(res.conflictReason).toContain("Full Day");
      expect(res.conflictReason).toContain("already reserved");
    });

    it("rejects any shift booking on a seat with active FULL DAY student", () => {
      const existing = [makeMembership({ seatId: "seat-10", shiftId: "shift-fullday" })];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-15", "2026-10-25", existing);
      expect(res.available).toBe(false);
      expect(res.conflictReason).toContain("Full Day");
      expect(res.conflictReason).toContain("already reserved");
    });

    it("ignores COMPLETED or CANCELLED memberships when checking availability", () => {
      const existing = [makeMembership({ seatId: "seat-10", status: "PAUSED" as any })];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-01", "2026-10-31", existing);
      expect(res.available).toBe(true);
    });

    it("rejects booking if the seat is marked as BLOCKED for maintenance", () => {
      const seats = [
        { id: "seat-10", seatCode: "S-010", status: "BLOCKED", blockedReason: "AC duct repair under maintenance" },
      ];
      const res = validateSeatShiftAvailability("seat-10", "MORN", "2026-10-01", "2026-10-31", [], { seats });
      expect(res.available).toBe(false);
      expect(res.conflictReason).toContain("blocked for maintenance");
      expect(res.conflictReason).toContain("AC duct repair");
    });

    it("allows renewal without self-collision using excludeMembershipId", () => {
      const existing = [makeMembership({ id: "mem-renew-target", seatId: "seat-10", shiftId: "shift-morning" })];
      const res = validateSeatShiftAvailability(
        "seat-10",
        "MORN",
        "2026-10-15",
        "2026-11-15",
        existing,
        { excludeMembershipId: "mem-renew-target" }
      );
      expect(res.available).toBe(true);
    });
  });
});
