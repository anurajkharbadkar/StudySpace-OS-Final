/**
 * Client- & server-safe registry of toggleable StudySpace OS modules and features.
 * Allows each library owner to keep optional modules (such as Shifts, Attendance,
 * Waitlist, Lockers, Leads, Expenses, Helpdesk, Notices, Public Page, Student App)
 * cleanly turned off unless needed.
 */

export type ToggleableModuleKey =
  | "shifts"
  | "attendance"
  | "leads"
  | "waitlist"
  | "lockers"
  | "expenses"
  | "financeControls"
  | "helpdesk"
  | "notices"
  | "publicPage"
  | "studentApp";

export type TenantModulesConfig = Record<ToggleableModuleKey, boolean>;

export type WorkspaceModuleCategory = "core_flex" | "operations" | "portals";

export interface WorkspaceModuleDefinition {
  key: ToggleableModuleKey;
  label: string;
  description: string;
  category: WorkspaceModuleCategory;
  routes: string[];
}

export const DEFAULT_TENANT_MODULES: TenantModulesConfig = {
  shifts: true,
  attendance: true,
  leads: true,
  waitlist: true,
  lockers: true,
  expenses: true,
  financeControls: true,
  helpdesk: true,
  notices: true,
  publicPage: true,
  studentApp: true,
};

/**
 * Starter module defaults suggested for newly created libraries in onboarding:
 * Expenses is On by default; Shifts, Attendance, Leads, Finance Controls, and secondary modules start Off.
 */
export const NEW_WORKSPACE_STARTER_MODULES: TenantModulesConfig = {
  shifts: false,
  attendance: false,
  leads: false,
  waitlist: false,
  lockers: false,
  expenses: true,
  financeControls: false,
  helpdesk: false,
  notices: true,
  publicPage: true,
  studentApp: true,
};

export const WORKSPACE_MODULE_CATALOG: WorkspaceModuleDefinition[] = [
  {
    key: "shifts",
    label: "Shift-based seating",
    description:
      "Divide seats across morning, afternoon, evening, or night shifts. Turn off for all-day seating.",
    category: "core_flex",
    routes: [],
  },
  {
    key: "attendance",
    label: "Attendance & Gate QR",
    description:
      "Daily check-ins, check-outs, Gate QR scanner terminal, overstay tracking, and member scan logs.",
    category: "core_flex",
    routes: ["/attendance"],
  },
  {
    key: "leads",
    label: "Leads & Enquiries",
    description:
      "Track walk-in enquiries, follow-up reminders, seat holds, and admissions pipeline.",
    category: "operations",
    routes: ["/leads"],
  },
  {
    key: "waitlist",
    label: "Seat Waitlist",
    description:
      "Manage waiting queues and send one-click WhatsApp seat offers when desks open.",
    category: "operations",
    routes: ["/waitlist"],
  },
  {
    key: "lockers",
    label: "Storage Lockers",
    description:
      "Track locker inventory, key handovers, and recurring monthly locker rentals.",
    category: "operations",
    routes: ["/lockers"],
  },
  {
    key: "expenses",
    label: "Expenses & Petty Cash",
    description:
      "Log electricity, rent, internet, and maintenance bills for branch P&L reporting.",
    category: "operations",
    routes: ["/expenses"],
  },
  {
    key: "financeControls",
    label: "Finance Controls",
    description:
      "Manage bank settlements, cash handovers, promo coupons, and ledger period locks.",
    category: "operations",
    routes: ["/payments/controls"],
  },
  {
    key: "helpdesk",
    label: "Helpdesk Tickets",
    description:
      "Manage student facility requests, Wi-Fi issues, and desk maintenance tickets.",
    category: "operations",
    routes: ["/helpdesk"],
  },
  {
    key: "notices",
    label: "Notices & Broadcasts",
    description:
      "Post library announcements and send WhatsApp fee or holiday broadcasts.",
    category: "operations",
    routes: ["/notices"],
  },
  {
    key: "publicPage",
    label: "Library Website",
    description:
      "Share your library website, live seat availability, and self-admission form.",
    category: "portals",
    routes: ["/public-page"],
  },
  {
    key: "studentApp",
    label: "Student App & Requests",
    description:
      "Give students their digital ID card, receipts, and pause/seat request portal.",
    category: "portals",
    routes: ["/student-app", "/requests"],
  },
];

export const VALID_MODULE_KEYS: ReadonlySet<ToggleableModuleKey> = new Set(
  WORKSPACE_MODULE_CATALOG.map((m) => m.key)
);

/**
 * Normalizes a partial module map against canonical defaults and optional `shiftsEnabled`.
 */
export function resolveTenantModulesConfig(
  rawModules?: Partial<Record<string, boolean>> | null,
  shiftsEnabledFallback?: boolean
): TenantModulesConfig {
  const merged: TenantModulesConfig = { ...DEFAULT_TENANT_MODULES };
  if (rawModules && typeof rawModules === "object") {
    for (const def of WORKSPACE_MODULE_CATALOG) {
      if (typeof rawModules[def.key] === "boolean") {
        merged[def.key] = Boolean(rawModules[def.key]);
      }
    }
  }
  if (
    typeof shiftsEnabledFallback === "boolean" &&
    typeof rawModules?.shifts !== "boolean"
  ) {
    merged.shifts = shiftsEnabledFallback;
  }
  return merged;
}

/**
 * Maps an app pathname to a disabled module definition when the user visits a turned-off module.
 */
export function resolveDisabledModuleForPath(
  pathname: string | null | undefined,
  modules?: Partial<TenantModulesConfig> | null
): WorkspaceModuleDefinition | null {
  if (!pathname || !modules) return null;
  for (const mod of WORKSPACE_MODULE_CATALOG) {
    if (modules[mod.key] !== false) continue;
    if (
      mod.routes.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
      )
    ) {
      return mod;
    }
  }
  return null;
}
