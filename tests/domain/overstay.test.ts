import { describe, it, expect } from "vitest";
import {
  parseTimeToMinutes,
  resolveShiftWindow,
  calculateSessionOverstay,
  summarizeOverstayStatuses,
  sortShiftsChronologically,
  pickActiveShiftForClock,
} from "@/lib/domain/overstay";

describe("Shift Overstay Domain Engine (src/lib/domain/overstay.ts)", () => {
  describe("parseTimeToMinutes", () => {
    it("parses 12-hour and 24-hour time formats accurately", () => {
      expect(parseTimeToMinutes("06:00 AM")).toBe(360);
      expect(parseTimeToMinutes("12:00 PM")).toBe(720);
      expect(parseTimeToMinutes("12:30 AM")).toBe(30);
      expect(parseTimeToMinutes("02:00 PM")).toBe(840);
      expect(parseTimeToMinutes("06:00")).toBe(360);
      expect(parseTimeToMinutes("14:00")).toBe(840);
      expect(parseTimeToMinutes("22:00")).toBe(1320);
      expect(parseTimeToMinutes("23:59")).toBe(1439);
    });

    it("throws clear error on invalid or empty time strings", () => {
      expect(() => parseTimeToMinutes("")).toThrow();
      expect(() => parseTimeToMinutes("25:00")).toThrow();
      expect(() => parseTimeToMinutes("13:00 PM")).toThrow();
      expect(() => parseTimeToMinutes("00:30 AM")).toThrow();
      expect(() => parseTimeToMinutes("invalid")).toThrow();
    });
  });

  describe("resolveShiftWindow", () => {
    it("resolves seed 12h shifts and canonical 24h night shift", () => {
      const morning = resolveShiftWindow("shift-morning");
      expect(morning.startTime).toBe("06:00 AM");
      expect(morning.endTime).toBe("02:00 PM");

      const night = resolveShiftWindow("shift-night");
      expect(night.startTime).toBe("22:00");
      expect(night.endTime).toBe("06:00");
      expect(night.crossesMidnight).toBe(true);

      const nightByName = resolveShiftWindow("NIGHT");
      expect(nightByName.crossesMidnight).toBe(true);
    });
  });

  describe("calculateSessionOverstay — same-day shift boundaries", () => {
    const morningShift = { startTime: "06:00 AM", endTime: "02:00 PM" };

    it("returns ON_TIME before and at exact scheduled shift end", () => {
      const before = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T13:59:00+05:30"),
      });
      expect(before.status).toBe("ON_TIME");
      expect(before.overstayMinutes).toBe(0);
      expect(before.isOverstaying).toBe(false);

      const exactEnd = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:00:00+05:30"),
      });
      expect(exactEnd.status).toBe("ON_TIME");
      expect(exactEnd.overstayMinutes).toBe(0);
      expect(exactEnd.isOverstaying).toBe(false);
    });

    it("classifies 1 to 15 minutes past shift end as GRACE_PERIOD", () => {
      const subMinute = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:00:30+05:30"),
      });
      expect(subMinute.status).toBe("GRACE_PERIOD");
      expect(subMinute.overstayMinutes).toBe(1);
      expect(subMinute.isOverstaying).toBe(false);

      const boundary15 = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:15:00+05:30"),
      });
      expect(boundary15.status).toBe("GRACE_PERIOD");
      expect(boundary15.overstayMinutes).toBe(15);
      expect(boundary15.isOverstaying).toBe(false);
    });

    it("classifies 16 to 45 minutes past shift end as OVERSTAY", () => {
      const boundary16 = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:16:00+05:30"),
      });
      expect(boundary16.status).toBe("OVERSTAY");
      expect(boundary16.overstayMinutes).toBe(16);
      expect(boundary16.isOverstaying).toBe(true);

      const boundary45 = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:45:00+05:30"),
      });
      expect(boundary45.status).toBe("OVERSTAY");
      expect(boundary45.overstayMinutes).toBe(45);
      expect(boundary45.isOverstaying).toBe(true);
    });

    it("classifies >45 minutes past shift end as CRITICAL_OVERSTAY", () => {
      const boundary46 = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:15 AM",
        shift: morningShift,
        now: new Date("2026-10-13T14:46:00+05:30"),
      });
      expect(boundary46.status).toBe("CRITICAL_OVERSTAY");
      expect(boundary46.overstayMinutes).toBe(46);
      expect(boundary46.isOverstaying).toBe(true);
    });

    it("produces identical results regardless of UTC vs +05:30 Date construction", () => {
      const viaIst = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:00",
        shift: { startTime: "06:00", endTime: "14:00" },
        now: new Date("2026-10-13T14:16:00+05:30"),
      });
      const viaUtc = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "06:00",
        shift: { startTime: "06:00", endTime: "14:00" },
        now: new Date("2026-10-13T08:46:00.000Z"),
      });
      expect(viaUtc).toEqual(viaIst);
    });
  });

  describe("calculateSessionOverstay — midnight-crossing shifts", () => {
    const nightShift = { startTime: "22:00", endTime: "06:00", crossesMidnight: true };

    it("schedules end on next calendar day for pre-midnight check-ins", () => {
      const onTime = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "22:15",
        shift: nightShift,
        now: new Date("2026-10-14T05:50:00+05:30"),
      });
      expect(onTime.status).toBe("ON_TIME");
      expect(onTime.scheduledEndIso).toBe(new Date("2026-10-14T06:00:00+05:30").toISOString());

      const overstay = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "22:15",
        shift: nightShift,
        now: new Date("2026-10-14T06:30:00+05:30"),
      });
      expect(overstay.status).toBe("OVERSTAY");
      expect(overstay.overstayMinutes).toBe(30);

      const critical = calculateSessionOverstay({
        checkInDate: "2026-10-13",
        checkInTime: "22:15",
        shift: nightShift,
        now: new Date("2026-10-14T06:50:00+05:30"),
      });
      expect(critical.status).toBe("CRITICAL_OVERSTAY");
      expect(critical.overstayMinutes).toBe(50);
    });

    it("schedules end on same calendar morning for post-midnight check-ins", () => {
      const critical = calculateSessionOverstay({
        checkInDate: "2026-10-14",
        checkInTime: "01:15 AM",
        shift: { startTime: "22:00", endTime: "06:00" }, // infers midnight crossing
        now: new Date("2026-10-14T06:50:00+05:30"),
      });
      expect(critical.scheduledEndIso).toBe(
        new Date("2026-10-14T06:00:00+05:30").toISOString()
      );
      expect(critical.status).toBe("CRITICAL_OVERSTAY");
      expect(critical.overstayMinutes).toBe(50);
    });

    it("handles month/year boundary rollovers cleanly", () => {
      const nye = calculateSessionOverstay({
        checkInDate: "2026-12-31",
        checkInTime: "22:10",
        shift: nightShift,
        now: new Date("2027-01-01T06:10:00+05:30"),
      });
      expect(nye.scheduledEndIso).toBe(new Date("2027-01-01T06:00:00+05:30").toISOString());
      expect(nye.status).toBe("GRACE_PERIOD");
      expect(nye.overstayMinutes).toBe(10);
    });
  });

  describe("Guards & Summary", () => {
    it("throws on malformed checkInDate", () => {
      expect(() =>
        calculateSessionOverstay({
          checkInDate: "2026-02-30",
          checkInTime: "08:00 AM",
          shift: { startTime: "06:00 AM", endTime: "02:00 PM" },
        })
      ).toThrow();
    });

    it("summarizes overstay counts accurately", () => {
      const summary = summarizeOverstayStatuses([
        { status: "ON_TIME" },
        { status: "GRACE_PERIOD" },
        { status: "OVERSTAY" },
        { status: "CRITICAL_OVERSTAY" },
      ]);
      expect(summary).toEqual({
        totalActive: 4,
        graceCount: 1,
        overstayCount: 2,
        criticalCount: 1,
      });
    });
  });

  describe("sortShiftsChronologically & pickActiveShiftForClock", () => {
    const sampleShifts = [
      {
        id: "shift-full",
        name: "Full Day Pass",
        code: "FULL",
        startTime: "06:00 AM",
        endTime: "11:00 PM",
      },
      {
        id: "shift-eve",
        name: "Evening Shift",
        code: "EVE",
        startTime: "06:00 PM",
        endTime: "11:00 PM",
      },
      {
        id: "shift-aft",
        name: "Afternoon Shift",
        code: "AFT",
        startTime: "02:00 PM",
        endTime: "06:00 PM",
      },
      {
        id: "shift-morn",
        name: "Morning Shift",
        code: "MORN",
        startTime: "06:00 AM",
        endTime: "02:00 PM",
      },
    ];

    it("sorts shifts chronologically with FULL-day last", () => {
      expect(sortShiftsChronologically(sampleShifts).map((s) => s.code)).toEqual([
        "MORN",
        "AFT",
        "EVE",
        "FULL",
      ]);
    });

    it("picks active shift for morning, afternoon, evening, and next-upcoming after hours", () => {
      expect(pickActiveShiftForClock(sampleShifts, 9 * 60)?.code).toBe("MORN");
      expect(pickActiveShiftForClock(sampleShifts, 17 * 60 + 50)?.code).toBe("AFT");
      expect(pickActiveShiftForClock(sampleShifts, 19 * 60)?.code).toBe("EVE");
      // 02:00 AM (closed): falls back to next upcoming shift (MORN at 06:00 AM)
      expect(pickActiveShiftForClock(sampleShifts, 2 * 60)?.code).toBe("MORN");
    });

    it("handles overnight shifts spanning midnight", () => {
      const nightShifts = [
        ...sampleShifts,
        {
          id: "shift-night",
          name: "Night Shift",
          code: "NIGHT",
          startTime: "11:00 PM",
          endTime: "06:00 AM",
          crossesMidnight: true,
        },
      ];
      expect(pickActiveShiftForClock(nightShifts, 23 * 60 + 30)?.code).toBe("NIGHT");
      expect(pickActiveShiftForClock(nightShifts, 3 * 60)?.code).toBe("NIGHT");
    });
  });
});
