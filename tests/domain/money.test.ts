import { describe, it, expect } from "vitest";
import {
  rupeesToPaise,
  paiseToRupees,
  formatPaise,
  calculateBalanceDuePaise,
  calculateVariancePaise,
} from "@/lib/money";

describe("Financial Precision Engine: Minor Units (Paise) Utilities", () => {
  describe("rupeesToPaise", () => {
    it("converts whole rupee amounts accurately", () => {
      expect(rupeesToPaise(0)).toBe(0);
      expect(rupeesToPaise(1)).toBe(100);
      expect(rupeesToPaise(1200)).toBe(120000);
      expect(rupeesToPaise(3200)).toBe(320000);
      expect(rupeesToPaise(10500)).toBe(1050000);
    });

    it("converts fractional rupee amounts to integer paise", () => {
      expect(rupeesToPaise(0.5)).toBe(50);
      expect(rupeesToPaise(0.01)).toBe(1);
      expect(rupeesToPaise(1200.5)).toBe(120050);
      expect(rupeesToPaise(1200.99)).toBe(120099);
      expect(rupeesToPaise(0.99)).toBe(99);
      expect(rupeesToPaise(750.25)).toBe(75025);
    });

    it("mitigates IEEE 754 precision boundary rounding", () => {
      // 19.99 * 100 in floating point produces 1998.9999999999998
      expect(rupeesToPaise(19.99)).toBe(1999);
      // 0.07 * 100 in floating point produces 7.000000000000001
      expect(rupeesToPaise(0.07)).toBe(7);
      // 1.005 * 100
      expect(rupeesToPaise(1.005)).toBe(101);
      expect(rupeesToPaise(1.05)).toBe(105);
      expect(rupeesToPaise(10.29)).toBe(1029);
      expect(rupeesToPaise(28.99)).toBe(2899);
      expect(rupeesToPaise(1199.99)).toBe(119999);
    });

    it("rounds half-up on fractional paise fractions beyond 2 decimals", () => {
      expect(rupeesToPaise(1200.504)).toBe(120050);
      expect(rupeesToPaise(1200.505)).toBe(120051);
      expect(rupeesToPaise(1200.506)).toBe(120051);
    });

    it("handles negative rupee values accurately (e.g., cash drawer shortage)", () => {
      expect(rupeesToPaise(-50)).toBe(-5000);
      expect(rupeesToPaise(-150)).toBe(-15000);
      expect(rupeesToPaise(-0.5)).toBe(-50);
      expect(rupeesToPaise(-19.99)).toBe(-1999);
      expect(Object.is(rupeesToPaise(-0), 0)).toBe(true);
    });

    it("defends against invalid non-number values", () => {
      expect(rupeesToPaise(NaN)).toBe(0);
      // @ts-expect-error test invalid input
      expect(rupeesToPaise(null)).toBe(0);
      // @ts-expect-error test invalid input
      expect(rupeesToPaise(undefined)).toBe(0);
    });
  });

  describe("paiseToRupees", () => {
    it("converts integer paise back to rupees", () => {
      expect(paiseToRupees(0)).toBe(0);
      expect(paiseToRupees(100)).toBe(1);
      expect(paiseToRupees(120000)).toBe(1200);
      expect(paiseToRupees(120050)).toBe(1200.5);
      expect(paiseToRupees(320000)).toBe(3200);
      expect(paiseToRupees(1999)).toBe(19.99);
      expect(paiseToRupees(99)).toBe(0.99);
      expect(paiseToRupees(1)).toBe(0.01);
      expect(paiseToRupees(-5000)).toBe(-50);
      expect(paiseToRupees(-15000)).toBe(-150);
      expect(paiseToRupees(-50)).toBe(-0.5);
    });

    it("guarantees roundtrip fidelity between rupees and paise", () => {
      const amounts = [0, 1, 50, 100, 750, 1200, 3200, 5800, 10500, 99.99];
      for (const amt of amounts) {
        expect(paiseToRupees(rupeesToPaise(amt))).toBe(amt);
      }
    });
  });

  describe("formatPaise", () => {
    const normalizeSpacing = (str: string) => str.replace(/[\u00A0\u202F\s]/g, " ").trim();

    it("formats standard amounts using Indian currency locale (en-IN, INR)", () => {
      expect(normalizeSpacing(formatPaise(0))).toMatch(/^₹\s?0\.00$/);
      expect(normalizeSpacing(formatPaise(120000))).toMatch(/^₹\s?1,200\.00$/);
      expect(normalizeSpacing(formatPaise(320000))).toMatch(/^₹\s?3,200\.00$/);
      expect(normalizeSpacing(formatPaise(120050))).toMatch(/^₹\s?1,200\.50$/);
    });

    it("formats Indian grouping for Lakhs and Crores", () => {
      // 1 Lakh = 10,000,000 paise = ₹1,00,000.00
      expect(normalizeSpacing(formatPaise(10000000))).toMatch(/^₹\s?1,00,000\.00$/);
      // 10 Lakhs = 100,000,000 paise = ₹10,00,000.00
      expect(normalizeSpacing(formatPaise(100000000))).toMatch(/^₹\s?10,00,000\.00$/);
      // 1 Crore = 1,000,000,000 paise = ₹1,00,00,000.00
      expect(normalizeSpacing(formatPaise(1000000000))).toMatch(/^₹\s?1,00,00,000\.00$/);
    });

    it("formats negative amounts cleanly", () => {
      expect(normalizeSpacing(formatPaise(-5000))).toMatch(/^-₹\s?50\.00$/);
      expect(normalizeSpacing(formatPaise(-15000))).toMatch(/^-₹\s?150\.00$/);
    });

    it("supports optional hideZeroDecimals flag", () => {
      expect(normalizeSpacing(formatPaise(120000, { hideZeroDecimals: true }))).toMatch(/^₹\s?1,200$/);
      expect(normalizeSpacing(formatPaise(120050, { hideZeroDecimals: true }))).toMatch(/^₹\s?1,200\.50$/);
    });
  });

  describe("domain calculators", () => {
    it("calculates balance due correctly with deposits and payments", () => {
      // Fee: 120000, Deposit: 20000, Paid: 140000 -> Due: 0
      expect(calculateBalanceDuePaise(120000, 20000, 140000)).toBe(0);
      // Fee: 120000, Deposit: 20000, Paid: 100000 -> Due: 40000
      expect(calculateBalanceDuePaise(120000, 20000, 100000)).toBe(40000);
      // Overpayment clamps to 0
      expect(calculateBalanceDuePaise(120000, 0, 150000)).toBe(0);
    });

    it("calculates cash drawer variance correctly", () => {
      // Balanced
      expect(calculateVariancePaise(220000, 220000)).toBe(0);
      // Shortage (₹50 short)
      expect(calculateVariancePaise(335000, 340000)).toBe(-5000);
      // Surplus (₹100 excess)
      expect(calculateVariancePaise(350000, 340000)).toBe(10000);
    });
  });
});
