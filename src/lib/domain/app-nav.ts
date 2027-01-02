import type React from "react";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Grid3X3,
  CheckSquare,
  CreditCard,
  ShieldCheck,
  Receipt,
  Wallet,
  Settings,
  LifeBuoy,
  Inbox,
  Megaphone,
  ClipboardCheck,
  Lock,
  Clock,
  MessageCircle,
  SlidersHorizontal,
  Banknote,
  Sparkles,
  Globe,
  HelpCircle,
  QrCode,
  Smartphone,
  Blocks,
  Activity,
  FileText,
} from "lucide-react";
import type { PermissionAction } from "@/lib/auth/permissions";
import type {
  TenantModulesConfig,
  ToggleableModuleKey,
} from "@/lib/domain/workspace-modules";

export type AppNavGroup =
  | "operations"
  | "communication"
  | "finance"
  | "workspace"
  | "account"
  | "platform";

export interface AppNavItem {
  name: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  group: AppNavGroup;
  visible?: boolean;
  dotVariant?: "teal" | "amber" | "red";
  dotLabel?: string;
}

export const APP_NAV_GROUP_LABELS: Record<AppNavGroup, string> = {
  operations: "Daily Operations",
  communication: "Communication",
  finance: "Finance & Reports",
  workspace: "Portals & Support",
  account: "Account & Settings",
  platform: "Platform Administration",
};

export function getHighestNavAttentionDot(
  items: ReadonlyArray<AppNavItem>
): "red" | "amber" | undefined {
  if (items.some((item) => item.dotVariant === "red")) return "red";
  if (items.some((item) => item.dotVariant === "amber")) return "amber";
  return undefined;
}

export function getAppNavItems(params: {
  isPlatformAdmin: boolean;
  locale: string;
  labels: {
    home: string;
    members: string;
    seats: string;
    attendance: string;
    money: string;
    reports: string;
    settings: string;
  };
  hasPermission: (perm: PermissionAction) => boolean;
  modules?: Partial<TenantModulesConfig>;
  expiringMembershipsCount: number;
  studentsNeedsActionCount?: number;
  leadsDueCount: number;
  currentlyInsideCount: number;
  duesOutstandingCount: number;
  pendingAdmissionsCount?: number;
  waitingWaitlistCount?: number;
  overstaysCount?: number;
  pendingRequestsCount?: number;
  openHelpdeskCount?: number;
}): AppNavItem[] {
  const {
    isPlatformAdmin,
    locale,
    labels,
    hasPermission,
    modules,
    expiringMembershipsCount,
    studentsNeedsActionCount = 0,
    leadsDueCount,
    currentlyInsideCount,
    duesOutstandingCount,
    pendingAdmissionsCount = 0,
    waitingWaitlistCount = 0,
    overstaysCount = 0,
    pendingRequestsCount = 0,
    openHelpdeskCount = 0,
  } = params;
  const modOn = (key: keyof TenantModulesConfig) => modules?.[key] !== false;

  if (isPlatformAdmin) {
    return [
      {
        name: "Settings",
        description: "Platform configuration and account preferences",
        href: "/settings",
        icon: Settings,
        group: "platform",
        visible: true,
      },
    ];
  }

  const all: AppNavItem[] = [
    {
      name: locale === "en" ? "Dashboard" : labels.home,
      description: "Live occupancy, shift summary, and focus tasks",
      href: "/dashboard",
      icon: LayoutDashboard,
      group: "operations",
      visible: true,
    },
    {
      name: locale === "en" ? "Seat Map" : labels.seats,
      description: "Floor grid, seat allocation, and maintenance holds",
      href: "/seats",
      icon: Grid3X3,
      group: "operations",
      visible: true,
    },
    {
      name: locale === "en" ? "Gate Check-In" : labels.attendance,
      description: "Gate check-ins, check-outs, QR terminal, and overstays",
      href: "/attendance",
      icon: CheckSquare,
      group: "operations",
      visible: modOn("attendance"),
      dotVariant:
        overstaysCount > 0
          ? "red"
          : currentlyInsideCount > 0
          ? "teal"
          : undefined,
      dotLabel:
        overstaysCount > 0
          ? `${overstaysCount} overstay${overstaysCount === 1 ? "" : "s"}`
          : currentlyInsideCount > 0
          ? `${currentlyInsideCount} currently inside`
          : undefined,
    },
    {
      name: locale === "en" ? "Members" : labels.members,
      description: "Member profiles, passes, dues, renewals, and seat details",
      href: "/students",
      icon: Users,
      group: "operations",
      visible: true,
      dotVariant:
        studentsNeedsActionCount > 0
          ? "red"
          : expiringMembershipsCount > 0
          ? "amber"
          : undefined,
      dotLabel:
        studentsNeedsActionCount > 0
          ? `${studentsNeedsActionCount} need action`
          : expiringMembershipsCount > 0
          ? `${expiringMembershipsCount} expiring`
          : undefined,
    },
    {
      name: "Enrollment Approvals",
      description: "Pending online approvals, UPI holds, and walk-in desk",
      href: "/admissions",
      icon: ClipboardCheck,
      group: "operations",
      visible: hasPermission("ADMISSION_CREATE"),
      dotVariant: pendingAdmissionsCount > 0 ? "amber" : undefined,
      dotLabel:
        pendingAdmissionsCount > 0
          ? `${pendingAdmissionsCount} pending`
          : undefined,
    },
    {
      name: "Enquiries",
      description: "Walk-in enquiries, follow-up tasks, and conversions",
      href: "/leads",
      icon: UserPlus,
      group: "operations",
      visible: modOn("leads") && hasPermission("LEAD_VIEW"),
      dotVariant: leadsDueCount > 0 ? "amber" : undefined,
      dotLabel:
        leadsDueCount > 0 ? `${leadsDueCount} follow-ups due` : undefined,
    },
    {
      name: "Waitlist",
      description: "Shift waitlist queue and WhatsApp seat offers",
      href: "/waitlist",
      icon: Clock,
      group: "operations",
      visible: modOn("waitlist"),
      dotVariant: waitingWaitlistCount > 0 ? "amber" : undefined,
      dotLabel:
        waitingWaitlistCount > 0 ? `${waitingWaitlistCount} waiting` : undefined,
    },
    {
      name: "Lockers",
      description: "Floor-wise storage lockers, rents, and key handovers",
      href: "/lockers",
      icon: Lock,
      group: "operations",
      visible: modOn("lockers"),
    },
    {
      name: locale === "en" ? "Payments" : labels.money,
      description: "Fee collections, receipts, and refunds",
      href: "/payments",
      icon: CreditCard,
      group: "finance",
      visible: true,
      dotVariant: duesOutstandingCount > 0 ? "red" : undefined,
      dotLabel:
        duesOutstandingCount > 0
          ? `${duesOutstandingCount} pending dues`
          : undefined,
    },
    {
      name: "Daily Closing",
      description: "End-of-day drawer cash counts, differences, and closing history",
      href: "/payments/closings",
      icon: Banknote,
      group: "finance",
      visible: true,
    },
    {
      name: "Finance Controls",
      description: "UPI UTR verify, bank settlements, handovers, coupons & lock",
      href: "/payments/controls",
      icon: SlidersHorizontal,
      group: "finance",
      visible:
        modOn("financeControls") &&
        (hasPermission("DAILY_CASH_TOTAL_VIEW") ||
          hasPermission("REPORTS_FINANCIAL_VIEW") ||
          hasPermission("SETTINGS_MODIFY")),
    },
    {
      name: "Expenses",
      description: "Operating expenses, utility bills, and petty cash entries",
      href: "/expenses",
      icon: Wallet,
      group: "finance",
      visible:
        modOn("expenses") &&
        (hasPermission("EXPENSE_CREATE") ||
          hasPermission("REPORTS_FINANCIAL_VIEW")),
    },
    {
      name: "Analytics",
      description: "Space utilization, retention cohorts, churn risk, and enquiry funnel",
      href: "/analytics",
      icon: Activity,
      group: "finance",
      visible:
        hasPermission("REPORTS_FINANCIAL_VIEW") || hasPermission("LEAD_REPORTS"),
    },
    {
      name: "Reports",
      description: "Downloadable statements, dues ageing, attendance, and accountant packs",
      href: "/reports",
      icon: FileText,
      group: "finance",
      visible:
        hasPermission("REPORTS_FINANCIAL_VIEW") || hasPermission("CSV_EXPORT"),
    },
    {
      name: "WhatsApp",
      description: "Reminders, quick-send templates, automations, and delivery logs",
      href: "/whatsapp",
      icon: MessageCircle,
      group: "communication",
      visible: true,
    },
    {
      name: "Notices & Broadcasts",
      description: "Member portal notices and WhatsApp announcements",
      href: "/notices",
      icon: Megaphone,
      group: "communication",
      visible:
        modOn("notices") &&
        (hasPermission("STUDENT_APP_VIEW") ||
          hasPermission("STUDENT_BROADCAST") ||
          hasPermission("SETTINGS_MODIFY")),
    },
    {
      name: "Member Requests",
      description: "Pause, seat change, shift, and account deletion requests",
      href: "/requests",
      icon: Inbox,
      group: "workspace",
      visible:
        modOn("studentApp") &&
        (hasPermission("STUDENT_APP_VIEW") ||
          hasPermission("SETTINGS_MODIFY") ||
          hasPermission("STUDENT_APP_SETTINGS")),
      dotVariant: pendingRequestsCount > 0 ? "amber" : undefined,
      dotLabel:
        pendingRequestsCount > 0 ? `${pendingRequestsCount} pending` : undefined,
    },
    {
      name: "Helpdesk",
      description: "Facility tickets, Wi-Fi and desk maintenance issues",
      href: "/helpdesk",
      icon: LifeBuoy,
      group: "workspace",
      visible: modOn("helpdesk"),
      dotVariant: openHelpdeskCount > 0 ? "amber" : undefined,
      dotLabel:
        openHelpdeskCount > 0 ? `${openHelpdeskCount} open` : undefined,
    },
    {
      name: "Library Website",
      description: "Library website, self-join form, photos, safety & QR posters",
      href: "/public-page",
      icon: Globe,
      group: "workspace",
      visible: modOn("publicPage") && hasPermission("SETTINGS_MODIFY"),
    },
    {
      name: "QRs & Links",
      description: "All library QR posters, self-join, enquiry, and portal links",
      href: "/links",
      icon: QrCode,
      group: "workspace",
      visible: true,
    },
    {
      name: "Member App",
      description: "Member portal, QR check-in, in-app features & payments",
      href: "/student-app",
      icon: Smartphone,
      group: "workspace",
      visible:
        modOn("studentApp") &&
        (hasPermission("STUDENT_APP_SETTINGS") ||
          hasPermission("SETTINGS_MODIFY")),
    },
    {
      name: "Need Help",
      description: "How-to guides, common questions, and support contact",
      href: "/need-help",
      icon: HelpCircle,
      group: "workspace",
      visible: !isPlatformAdmin,
    },
    {
      name: "Subscription",
      description: "Plan tier, seat & branch quotas, add-ons, and GST invoices",
      href: "/subscription",
      icon: Sparkles,
      group: "account",
      visible: hasPermission("SETTINGS_MODIFY"),
    },
    {
      name: locale === "en" ? "Settings" : labels.settings,
      description: "Branches, shifts, plans, and staff access",
      href: "/settings",
      icon: Settings,
      group: "account",
      visible: true,
    },
  ];

  return all.filter((item) => item.visible !== false);
}

export interface DisabledModuleNavItem {
  key: ToggleableModuleKey;
  name: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const DISABLED_MODULE_NAV_CATALOG: readonly DisabledModuleNavItem[] = [
  {
    key: "shifts",
    name: "Shift-based seating",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Clock,
  },
  {
    key: "attendance",
    name: "Gate Check-In",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: CheckSquare,
  },
  {
    key: "leads",
    name: "Enquiries",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: UserPlus,
  },
  {
    key: "waitlist",
    name: "Waitlist",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Clock,
  },
  {
    key: "lockers",
    name: "Lockers",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Lock,
  },
  {
    key: "financeControls",
    name: "Finance Controls",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: SlidersHorizontal,
  },
  {
    key: "expenses",
    name: "Expenses",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Wallet,
  },
  {
    key: "notices",
    name: "Notices & Broadcasts",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Megaphone,
  },
  {
    key: "helpdesk",
    name: "Helpdesk",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: LifeBuoy,
  },
  {
    key: "publicPage",
    name: "Library Website",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Globe,
  },
  {
    key: "studentApp",
    name: "Member App",
    description: "Currently off — enable in Modules & Features",
    href: "/settings?section=modules",
    icon: Smartphone,
  },
];

export function getDisabledModuleNavItems(params: {
  isPlatformAdmin: boolean;
  hasPermission: (perm: PermissionAction) => boolean;
  modules?: Partial<TenantModulesConfig>;
}): DisabledModuleNavItem[] {
  const { isPlatformAdmin, hasPermission, modules } = params;
  if (isPlatformAdmin || !hasPermission("SETTINGS_MODIFY") || !modules) {
    return [];
  }
  return DISABLED_MODULE_NAV_CATALOG.filter(
    (item) => modules[item.key] === false
  );
}

export const OFF_MODULES_GROUP_ICON = Blocks;
