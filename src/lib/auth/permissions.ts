import type { CanonicalUserRole, UserRole } from "@/types";

export type PermissionAction =
  | "SEAT_ALLOCATE"
  | "SEAT_LAYOUT_EDIT"
  | "LOCKER_MANAGE"
  | "ADMISSION_CREATE"
  | "STUDENT_PII_UNMASK"
  | "ATTENDANCE_PUNCH"
  | "PAYMENT_COLLECT"
  | "DAILY_CLOSING_BLIND"
  | "DAILY_CASH_TOTAL_VIEW"
  | "EXPENSE_CREATE"
  | "PRICE_OVERRIDE"
  | "DUES_WAIVE"
  | "REFUND_ISSUE"
  | "CSV_EXPORT"
  | "REPORTS_FINANCIAL_VIEW"
  | "STAFF_VIEW"
  | "STAFF_MANAGE"
  | "PLAN_CATALOGUE_MANAGE"
  | "SETTINGS_MODIFY"
  | "AUDIT_VIEW"
  | "TENANT_MANAGE"
  | "LEAD_VIEW"
  | "LEAD_VIEW_ALL"
  | "LEAD_CREATE"
  | "LEAD_EDIT"
  | "LEAD_ASSIGN"
  | "LEAD_CONVERT"
  | "LEAD_DELETE"
  | "LEAD_EXPORT"
  | "LEAD_REPORTS"
  | "LEAD_SETUP"
  | "STUDENT_APP_VIEW"
  | "STUDENT_APP_INVITE"
  | "STUDENT_APP_RESET"
  | "STUDENT_APP_BLOCK"
  | "STUDENT_APP_SETTINGS"
  | "STUDENT_REQUEST_DECIDE"
  | "STUDENT_BROADCAST";

export interface PermissionDefinition {
  action: PermissionAction;
  label: string;
  description: string;
  category: "Operations" | "Finance & Ledger" | "Privacy & Governance";
  sensitive?: boolean;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  {
    action: "SEAT_ALLOCATE",
    label: "Assign & Transfer Seats",
    description: "Assign desks during enrollment and reassign existing seats.",
    category: "Operations",
  },
  {
    action: "SEAT_LAYOUT_EDIT",
    label: "Edit Floor Layout & Maintenance",
    description: "Modify floor grid designer and block desks for maintenance.",
    category: "Operations",
  },
  {
    action: "LOCKER_MANAGE",
    label: "Manage Lockers & Waitlist",
    description: "Assign locker keys, collect key deposits, and process waitlist entries.",
    category: "Operations",
  },
  {
    action: "ADMISSION_CREATE",
    label: "Enroll & Renew Students",
    description: "Onboard walk-in aspirants, pause/resume memberships, and collect renewals.",
    category: "Operations",
  },
  {
    action: "ATTENDANCE_PUNCH",
    label: "Check-In & Check-Out Attendance",
    description: "Scan dynamic QR tokens and punch live attendance at reception.",
    category: "Operations",
  },
  {
    action: "PAYMENT_COLLECT",
    label: "Collect Fees & Issue Receipts",
    description: "Record Cash, UPI, Card, or Bank Transfer payments and reprint receipts.",
    category: "Finance & Ledger",
  },
  {
    action: "DAILY_CLOSING_BLIND",
    label: "Submit Daily Cash Closing",
    description: "Count and submit end-of-day physical drawer denominations.",
    category: "Finance & Ledger",
  },
  {
    action: "DAILY_CASH_TOTAL_VIEW",
    label: "View Expected Cash Before Closing",
    description: "See system-computed expected drawer balance prior to blind count.",
    category: "Finance & Ledger",
    sensitive: true,
  },
  {
    action: "EXPENSE_CREATE",
    label: "Record Facility Expenses",
    description: "Log petty cash bills, electricity, internet, and maintenance expenses.",
    category: "Finance & Ledger",
  },
  {
    action: "PRICE_OVERRIDE",
    label: "Edit Pass Price & Discounts",
    description: "Override catalogue pricing or apply manual discounts at enrollment/renewal.",
    category: "Finance & Ledger",
    sensitive: true,
  },
  {
    action: "DUES_WAIVE",
    label: "Waive Pending Dues",
    description: "Write off or waive unpaid balance dues on a student account.",
    category: "Finance & Ledger",
    sensitive: true,
  },
  {
    action: "REFUND_ISSUE",
    label: "Issue Refunds & Forfeit Deposits",
    description: "Process fee/deposit refunds and vacate active seats.",
    category: "Finance & Ledger",
    sensitive: true,
  },
  {
    action: "REPORTS_FINANCIAL_VIEW",
    label: "View Financial P&L & Cash Reports",
    description: "Access monthly revenue, expense breakdown, and branch reconciliation.",
    category: "Finance & Ledger",
  },
  {
    action: "CSV_EXPORT",
    label: "Export CSV Datasets",
    description: "Download student registries, payment ledgers, and compliance sheets.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STUDENT_PII_UNMASK",
    label: "Unmask Student & Guardian PII",
    description: "Reveal full phone numbers and guardian contacts (writes PII audit log).",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STAFF_VIEW",
    label: "View Staff Roster",
    description: "Inspect team members, assigned branches, and account statuses.",
    category: "Privacy & Governance",
  },
  {
    action: "STAFF_MANAGE",
    label: "Manage Staff & Permissions",
    description: "Invite staff, edit roles/branches, toggle overrides, and revoke sessions.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "PLAN_CATALOGUE_MANAGE",
    label: "Manage Plan Catalogue",
    description: "Create, edit, and price library membership plans and pause rules.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "SETTINGS_MODIFY",
    label: "Modify Facility Settings & Owner PIN",
    description: "Change library branding, plans, shifts, grace rules, and Owner PIN.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "AUDIT_VIEW",
    label: "Inspect Immutable Audit Logs",
    description: "View staff, financial, and PII access audit history.",
    category: "Privacy & Governance",
  },
  {
    action: "TENANT_MANAGE",
    label: "Platform Tenant Administration",
    description: "Provision and suspend library tenants across the SaaS platform.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "LEAD_VIEW",
    label: "View Enquiries",
    description: "Open Enquiries, view assigned and unassigned enquiries, and track due follow-ups.",
    category: "Operations",
  },
  {
    action: "LEAD_CREATE",
    label: "Add & Capture Student Enquiries",
    description: "Quick-add walk-ins, phone enquiries, and share branch enquiry QR links.",
    category: "Operations",
  },
  {
    action: "LEAD_EDIT",
    label: "Update Enquiries, Log Calls & Visits",
    description: "Move stages, schedule follow-ups, log calls/WhatsApp, hold seats, and mark lost.",
    category: "Operations",
  },
  {
    action: "LEAD_ASSIGN",
    label: "Assign & Reassign Enquiries",
    description: "Transfer enquiry ownership across desk operators and managers.",
    category: "Operations",
  },
  {
    action: "LEAD_CONVERT",
    label: "Convert Enquiries to Enrollments",
    description: "Start a prefilled enrollment from an enquiry and close it as Won.",
    category: "Operations",
  },
  {
    action: "LEAD_VIEW_ALL",
    label: "View All Enquiries & Unmasked Phones",
    description: "Inspect every branch enquiry across staff and reveal unowned contact numbers.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "LEAD_DELETE",
    label: "Archive & Delete Enquiries",
    description: "Archive or erase student enquiries and manage enquiry data retention.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "LEAD_EXPORT",
    label: "Export Enquiry Lists",
    description: "Download CSV datasets of branch enquiries and follow-up outcomes.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "LEAD_REPORTS",
    label: "View Enquiry Conversion & Funnel Reports",
    description: "Inspect enquiry volume by source, response speed, conversion rate, and lost reasons.",
    category: "Finance & Ledger",
  },
  {
    action: "LEAD_SETUP",
    label: "Configure Enquiry Pipeline & Playbooks",
    description: "Customize stages, sources, templates, presets, and follow-up playbook toggles.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STUDENT_APP_VIEW",
    label: "View Student App Activity & Devices",
    description: "Inspect student activation state, device sign-in history, and app requests.",
    category: "Operations",
  },
  {
    action: "STUDENT_APP_INVITE",
    label: "Send Student App Activation Links",
    description: "Generate or resend single-use 30-day student portal activation links.",
    category: "Operations",
  },
  {
    action: "STUDENT_APP_RESET",
    label: "Reset Student Sessions & Phone",
    description: "Sign students out of all devices and update login phone after ID check.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STUDENT_APP_BLOCK",
    label: "Block or Enable Student App Access",
    description: "Revoke or restore student portal access and toggle per-student app features.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STUDENT_APP_SETTINGS",
    label: "Configure Student App & Payment Gateway",
    description: "Manage library-wide student app toggles, check-in modes, quiet hours, and gateway keys.",
    category: "Privacy & Governance",
    sensitive: true,
  },
  {
    action: "STUDENT_REQUEST_DECIDE",
    label: "Decide Student App Requests",
    description: "Review, approve, or decline student pause, seat change, shift, and correction requests.",
    category: "Operations",
  },
  {
    action: "STUDENT_BROADCAST",
    label: "Publish Notices & Student Broadcasts",
    description: "Post library notices and send consent-filtered WhatsApp or in-app broadcasts.",
    category: "Operations",
  },
];

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = PERMISSION_CATALOG.map(
  (item) => item.action
);

export const ROLE_DEFAULT_PERMISSIONS: Record<
  CanonicalUserRole,
  ReadonlySet<PermissionAction>
> = {
  PLATFORM_ADMIN: new Set<PermissionAction>(ALL_PERMISSION_ACTIONS),
  LIBRARY_OWNER: new Set<PermissionAction>(
    ALL_PERMISSION_ACTIONS.filter((a) => a !== "TENANT_MANAGE")
  ),
  LIBRARY_MANAGER: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "SEAT_LAYOUT_EDIT",
    "LOCKER_MANAGE",
    "ADMISSION_CREATE",
    "STUDENT_PII_UNMASK",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
    "DAILY_CASH_TOTAL_VIEW",
    "EXPENSE_CREATE",
    "PRICE_OVERRIDE",
    "REFUND_ISSUE",
    "CSV_EXPORT",
    "REPORTS_FINANCIAL_VIEW",
    "STAFF_VIEW",
    "AUDIT_VIEW",
    "LEAD_VIEW",
    "LEAD_VIEW_ALL",
    "LEAD_CREATE",
    "LEAD_EDIT",
    "LEAD_ASSIGN",
    "LEAD_CONVERT",
    "LEAD_EXPORT",
    "LEAD_REPORTS",
    "STUDENT_APP_VIEW",
    "STUDENT_APP_INVITE",
    "STUDENT_APP_RESET",
    "STUDENT_APP_BLOCK",
    "STUDENT_REQUEST_DECIDE",
    "STUDENT_BROADCAST",
  ]),
  FRONT_DESK_OPERATOR: new Set<PermissionAction>([
    "SEAT_ALLOCATE",
    "LOCKER_MANAGE",
    "ADMISSION_CREATE",
    "ATTENDANCE_PUNCH",
    "PAYMENT_COLLECT",
    "DAILY_CLOSING_BLIND",
    "EXPENSE_CREATE",
    "LEAD_VIEW",
    "LEAD_CREATE",
    "LEAD_EDIT",
    "LEAD_CONVERT",
    "STUDENT_APP_VIEW",
    "STUDENT_APP_INVITE",
    "STUDENT_APP_RESET",
    "STUDENT_REQUEST_DECIDE",
  ]),
};

export const CANONICAL_ROLE_META: Record<
  CanonicalUserRole,
  { label: string; shortLabel: string; description: string }
> = {
  PLATFORM_ADMIN: {
    label: "Platform Admin",
    shortLabel: "ADMIN",
    description: "SaaS-wide operator managing tenant provisioning and billing status.",
  },
  LIBRARY_OWNER: {
    label: "Library Owner",
    shortLabel: "OWNER",
    description: "Full operational, financial, staff, Owner PIN, and multi-branch authority.",
  },
  LIBRARY_MANAGER: {
    label: "Library Manager",
    shortLabel: "MANAGER",
    description: "Supervisor handling refunds, expected cash review, exports, and floor ops.",
  },
  FRONT_DESK_OPERATOR: {
    label: "Front-Desk Operator",
    shortLabel: "OPERATOR",
    description: "Reception desk workflows with blind cash closing and default PII masking.",
  },
};

export function toCanonicalRoleSafe(role?: UserRole | string | null): CanonicalUserRole {
  const upper = (role || "").toUpperCase();
  if (upper === "PLATFORM_ADMIN") return "PLATFORM_ADMIN";
  if (upper === "LIBRARY_OWNER" || upper === "OWNER") return "LIBRARY_OWNER";
  if (upper === "LIBRARY_MANAGER") return "LIBRARY_MANAGER";
  return "FRONT_DESK_OPERATOR";
}

export function sanitizePermissionOverrides(
  raw: unknown
): Record<string, boolean> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const validSet = new Set<string>(ALL_PERMISSION_ACTIONS);
  const cleaned: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (validSet.has(k) && typeof v === "boolean") {
      cleaned[k] = v;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function resolveEffectivePermissions(
  role: CanonicalUserRole,
  overrides?: Record<string, boolean> | null
): PermissionAction[] {
  const base = ROLE_DEFAULT_PERMISSIONS[role] ?? ROLE_DEFAULT_PERMISSIONS.FRONT_DESK_OPERATOR;
  const resolved = new Set<PermissionAction>(base);

  if (overrides) {
    for (const action of ALL_PERMISSION_ACTIONS) {
      if (overrides[action] === true) {
        // Non-platform admins cannot be granted TENANT_MANAGE via override
        if (action !== "TENANT_MANAGE" || role === "PLATFORM_ADMIN") {
          resolved.add(action);
        }
      } else if (overrides[action] === false) {
        resolved.delete(action);
      }
    }
  }

  return Array.from(resolved);
}

export function hasPermission(
  role: CanonicalUserRole,
  action: PermissionAction,
  overrides?: Record<string, boolean> | null
): boolean {
  if (overrides && typeof overrides[action] === "boolean") {
    if (action === "TENANT_MANAGE" && role !== "PLATFORM_ADMIN") {
      return false;
    }
    return overrides[action] === true;
  }
  return ROLE_DEFAULT_PERMISSIONS[role]?.has(action) ?? false;
}
