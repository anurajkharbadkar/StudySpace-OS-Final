import type { MembershipPlan, Shift } from "@/types";

/**
 * Neutral default shift templates used when provisioning a new library workspace
 * during trial sign-up or tenant creation. Persisted to the database per tenant.
 */
export const STARTER_SHIFTS: Shift[] = [
  { id: "shift-morning", name: "Morning Shift", code: "MORN", startTime: "06:00 AM", endTime: "02:00 PM" },
  { id: "shift-afternoon", name: "Afternoon Shift", code: "AFTN", startTime: "02:00 PM", endTime: "06:00 PM" },
  { id: "shift-evening", name: "Evening Shift", code: "EVEN", startTime: "04:00 PM", endTime: "10:00 PM" },
  { id: "shift-fullday", name: "Full Day Pass", code: "FULL", startTime: "06:00 AM", endTime: "10:00 PM" },
];

export function buildStarterShiftsForPattern(pattern?: string): Shift[] {
  if (pattern === "NO_SHIFTS") {
    return [
      { id: "shift-fullday", name: "Full Day Pass", code: "FULL", startTime: "06:00 AM", endTime: "10:00 PM" },
    ];
  }
  if (pattern === "2_SHIFTS") {
    return [
      { id: "shift-morning", name: "Morning Shift", code: "MORN", startTime: "06:00 AM", endTime: "02:00 PM" },
      { id: "shift-evening", name: "Evening Shift", code: "EVEN", startTime: "02:00 PM", endTime: "10:00 PM" },
      { id: "shift-fullday", name: "Full Day Pass", code: "FULL", startTime: "06:00 AM", endTime: "10:00 PM" },
    ];
  }
  if (pattern === "24X7") {
    return [
      { id: "shift-morning", name: "Day Shift", code: "DAY", startTime: "06:00 AM", endTime: "06:00 PM" },
      {
        id: "shift-night",
        name: "Night Owl Shift",
        code: "NIGHT",
        startTime: "08:00 PM",
        endTime: "06:00 AM",
        crossesMidnight: true,
      },
      {
        id: "shift-fullday",
        name: "24x7 All-Access",
        code: "ALL24",
        startTime: "12:00 AM",
        endTime: "11:59 PM",
      },
    ];
  }
  return STARTER_SHIFTS.map((s) => ({ ...s }));
}

/**
 * Neutral default plan templates used when provisioning a new library workspace.
 * Owners can customize pricing and durations once onboarded.
 */
export const STARTER_PLANS: MembershipPlan[] = [
  { id: "plan-monthly", name: "Monthly Pass", durationDays: 30, basePrice: 1200, basePricePaise: 120000, popular: true },
  { id: "plan-quarterly", name: "Quarterly Pass", durationDays: 90, basePrice: 3200, basePricePaise: 320000, savePercent: 11 },
  { id: "plan-halfyearly", name: "Half-Yearly Pass", durationDays: 180, basePrice: 5800, basePricePaise: 580000, savePercent: 19 },
  { id: "plan-annual", name: "Annual Pro Pass", durationDays: 365, basePrice: 10500, basePricePaise: 1050000, savePercent: 27 },
  { id: "plan-sprint", name: "15-Day Sprint", durationDays: 15, basePrice: 750, basePricePaise: 75000 },
];
