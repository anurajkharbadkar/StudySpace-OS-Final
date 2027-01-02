import type React from "react";
import {
  Banknote,
  Activity,
  CheckSquare,
  ClipboardCheck,
  Clock,
  CreditCard,
  FileText,
  Globe,
  Grid3X3,
  HelpCircle,
  Inbox,
  LifeBuoy,
  ListChecks,
  Lock,
  Megaphone,
  MessageCircle,
  Plus,
  QrCode,
  Receipt,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { PermissionAction } from "@/lib/auth/permissions";
import type { TenantModulesConfig } from "@/lib/domain/workspace-modules";

export type MoreShortcutTone = "accent" | "ok" | "warn" | "bad" | "neutral";

export interface MoreShortcutDefinition {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone: MoreShortcutTone;
  platformAdminOnly?: boolean;
  isVisible: (ctx: MoreShortcutContext) => boolean;
}

export interface MoreShortcutContext {
  isPlatformAdmin: boolean;
  isOwner: boolean;
  hasPermission: (perm: PermissionAction) => boolean;
  modules?: Partial<TenantModulesConfig>;
}

export const MIN_PINNED_MORE_SHORTCUTS = 1;
export const MAX_PINNED_MORE_SHORTCUTS = 8;

export const DEFAULT_PINNED_SHORTCUT_ORDER: readonly string[] = [
  "new_admission",
  "collect_dues",
  "seat_map",
  "attendance",
  "students",
  "memberships",
  "daily_closing",
  "expenses",
  "admissions",
  "leads",
  "whatsapp",
  "notices",
  "analytics",
  "reports",
  "settings",
];

export const DEFAULT_PLATFORM_ADMIN_SHORTCUTS: readonly string[] = [
  "settings",
];

const modOn = (
  modules: Partial<TenantModulesConfig> | undefined,
  key: keyof TenantModulesConfig
) => modules?.[key] !== false;

export const MORE_SHORTCUT_CATALOG: readonly MoreShortcutDefinition[] = [
  {
    id: "new_admission",
    label: "New Enrollment",
    description: "Register a student and assign a seat or shift",
    href: "/admissions/new",
    icon: Plus,
    tone: "accent",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin && ctx.hasPermission("ADMISSION_CREATE"),
  },
  {
    id: "collect_dues",
    label: "Collect Dues",
    description: "View overdue balances and record fee payments",
    href: "/students?tab=dues",
    icon: CreditCard,
    tone: "warn",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "seat_map",
    label: "Seat Map",
    description: "Open floor grid, seat availability, and holds",
    href: "/seats",
    icon: Grid3X3,
    tone: "accent",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "attendance",
    label: "Gate Check-In",
    description: "Gate check-ins, check-outs, and inside register",
    href: "/attendance",
    icon: CheckSquare,
    tone: "ok",
    isVisible: (ctx) => !ctx.isPlatformAdmin && modOn(ctx.modules, "attendance"),
  },
  {
    id: "students",
    label: "Members",
    description: "Member profiles, passes, renewals, pauses, and dues",
    href: "/students",
    icon: Users,
    tone: "neutral",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "admissions",
    label: "Enrollment Approvals",
    description: "Pending online approvals and walk-in applications",
    href: "/admissions",
    icon: ClipboardCheck,
    tone: "accent",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin && ctx.hasPermission("ADMISSION_CREATE"),
  },
  {
    id: "daily_closing",
    label: "Daily Closing",
    description: "Reconcile drawer cash counts and daily totals",
    href: "/payments/closings",
    icon: Banknote,
    tone: "ok",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "expenses",
    label: "Expenses",
    description: "Record utility bills and daily petty cash spend",
    href: "/expenses",
    icon: Wallet,
    tone: "bad",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "expenses") &&
      (ctx.hasPermission("EXPENSE_CREATE") ||
        ctx.hasPermission("REPORTS_FINANCIAL_VIEW")),
  },
  {
    id: "finance_controls",
    label: "Finance Controls",
    description: "UPI verification, bank deposits, promo codes, and locks",
    href: "/payments/controls",
    icon: SlidersHorizontal,
    tone: "neutral",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "financeControls") &&
      (ctx.hasPermission("DAILY_CASH_TOTAL_VIEW") ||
        ctx.hasPermission("REPORTS_FINANCIAL_VIEW") ||
        ctx.hasPermission("SETTINGS_MODIFY")),
  },
  {
    id: "leads",
    label: "Enquiries",
    description: "Walk-in enquiries and scheduled follow-ups",
    href: "/leads",
    icon: UserPlus,
    tone: "warn",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "leads") &&
      ctx.hasPermission("LEAD_VIEW"),
  },
  {
    id: "waitlist",
    label: "Waitlist",
    description: "Shift waitlist queue and open seat offers",
    href: "/waitlist",
    icon: Clock,
    tone: "neutral",
    isVisible: (ctx) => !ctx.isPlatformAdmin && modOn(ctx.modules, "waitlist"),
  },
  {
    id: "lockers",
    label: "Lockers",
    description: "Floor locker assignments, rents, and keys",
    href: "/lockers",
    icon: Lock,
    tone: "neutral",
    isVisible: (ctx) => !ctx.isPlatformAdmin && modOn(ctx.modules, "lockers"),
  },
  {
    id: "analytics",
    label: "Analytics",
    description: "Occupancy yield, retention cohorts, and enquiry funnel",
    href: "/analytics",
    icon: Activity,
    tone: "accent",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      (ctx.hasPermission("REPORTS_FINANCIAL_VIEW") ||
        ctx.hasPermission("LEAD_REPORTS")),
  },
  {
    id: "reports",
    label: "Reports",
    description: "Statements, dues ageing, attendance lists, and CSV/PDF exports",
    href: "/reports",
    icon: FileText,
    tone: "neutral",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      (ctx.hasPermission("REPORTS_FINANCIAL_VIEW") ||
        ctx.hasPermission("CSV_EXPORT")),
  },
  {
    id: "requests",
    label: "Requests",
    description: "Member pass pauses, seat moves, and updates",
    href: "/requests",
    icon: Inbox,
    tone: "warn",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "studentApp") &&
      (ctx.hasPermission("STUDENT_APP_VIEW") ||
        ctx.hasPermission("SETTINGS_MODIFY") ||
        ctx.hasPermission("STUDENT_APP_SETTINGS")),
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    description: "Reminders, quick-send templates, and delivery history",
    href: "/whatsapp",
    icon: MessageCircle,
    tone: "ok",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "notices",
    label: "Notices",
    description: "Send portal announcements and cohort messages",
    href: "/notices",
    icon: Megaphone,
    tone: "accent",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "notices") &&
      (ctx.hasPermission("STUDENT_APP_VIEW") ||
        ctx.hasPermission("STUDENT_BROADCAST") ||
        ctx.hasPermission("SETTINGS_MODIFY")),
  },
  {
    id: "helpdesk",
    label: "Helpdesk",
    description: "Facility tickets and desk maintenance tracking",
    href: "/helpdesk",
    icon: LifeBuoy,
    tone: "neutral",
    isVisible: (ctx) => !ctx.isPlatformAdmin && modOn(ctx.modules, "helpdesk"),
  },
  {
    id: "public_page",
    label: "Library Website",
    description: "Library website, enquiry form, and QR posters",
    href: "/public-page",
    icon: Globe,
    tone: "neutral",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "publicPage") &&
      ctx.hasPermission("SETTINGS_MODIFY"),
  },
  {
    id: "qr_links",
    label: "QRs & Links",
    description: "All library QR codes, portals, and shareable links",
    href: "/links",
    icon: QrCode,
    tone: "accent",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "need_help",
    label: "Need Help",
    description: "How-to guides, FAQs, and support contact",
    href: "/need-help",
    icon: HelpCircle,
    tone: "neutral",
    isVisible: (ctx) => !ctx.isPlatformAdmin,
  },
  {
    id: "student_app",
    label: "Member App",
    description: "Member portal features, QR scan, and fees",
    href: "/student-app",
    icon: Smartphone,
    tone: "neutral",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin &&
      modOn(ctx.modules, "studentApp") &&
      (ctx.hasPermission("STUDENT_APP_SETTINGS") ||
        ctx.hasPermission("SETTINGS_MODIFY")),
  },
  {
    id: "subscription",
    label: "Subscription",
    description: "Active plan, seat quotas, add-ons, and billing",
    href: "/subscription",
    icon: Sparkles,
    tone: "warn",
    isVisible: (ctx) =>
      !ctx.isPlatformAdmin && ctx.hasPermission("SETTINGS_MODIFY"),
  },
  {
    id: "setup_wizard",
    label: "Setup Wizard",
    description: "Guided branch, seats, shifts, UPI, and QR setup",
    href: "/setup",
    icon: ListChecks,
    tone: "ok",
    isVisible: (ctx) => !ctx.isPlatformAdmin && ctx.isOwner,
  },
  {
    id: "settings",
    label: "Settings",
    description: "Branches, shifts, plans, staff, and appearance",
    href: "/settings",
    icon: Settings,
    tone: "neutral",
    isVisible: () => true,
  },
];

export const VALID_MORE_SHORTCUT_IDS = new Set<string>(
  MORE_SHORTCUT_CATALOG.map((item) => item.id)
);

export const PLATFORM_ADMIN_ONLY_SHORTCUT_IDS = new Set<string>(["platform_hq"]);

export function getAvailableMoreShortcuts(
  ctx: MoreShortcutContext
): MoreShortcutDefinition[] {
  return MORE_SHORTCUT_CATALOG.filter((item) => item.isVisible(ctx));
}

export function getDefaultPinnedShortcutIds(
  availableShortcuts: readonly MoreShortcutDefinition[],
  isPlatformAdmin = false
): string[] {
  const byId = new Set(availableShortcuts.map((s) => s.id));
  const preferred = isPlatformAdmin
    ? DEFAULT_PLATFORM_ADMIN_SHORTCUTS
    : DEFAULT_PINNED_SHORTCUT_ORDER;
  const picked = preferred.filter((id) => byId.has(id));
  if (picked.length > 0) {
    return picked.slice(0, MAX_PINNED_MORE_SHORTCUTS);
  }
  return availableShortcuts
    .slice(0, MAX_PINNED_MORE_SHORTCUTS)
    .map((s) => s.id);
}

export function resolvePinnedMoreShortcuts(params: {
  savedIds: readonly string[] | null | undefined;
  availableShortcuts: readonly MoreShortcutDefinition[];
  isPlatformAdmin?: boolean;
}): MoreShortcutDefinition[] {
  const { savedIds, availableShortcuts, isPlatformAdmin = false } = params;
  const byId = new Map(availableShortcuts.map((item) => [item.id, item]));

  if (!Array.isArray(savedIds)) {
    const defaultIds = getDefaultPinnedShortcutIds(
      availableShortcuts,
      isPlatformAdmin
    );
    return defaultIds
      .map((id) => byId.get(id))
      .filter((item): item is MoreShortcutDefinition => Boolean(item));
  }

  const resolved: MoreShortcutDefinition[] = [];
  const seen = new Set<string>();
  for (const id of savedIds) {
    if (seen.has(id)) continue;
    const item = byId.get(id);
    if (!item) continue;
    seen.add(id);
    resolved.push(item);
    if (resolved.length >= MAX_PINNED_MORE_SHORTCUTS) break;
  }

  if (resolved.length === 0) {
    const defaultIds = getDefaultPinnedShortcutIds(
      availableShortcuts,
      isPlatformAdmin
    );
    return defaultIds
      .map((id) => byId.get(id))
      .filter((item): item is MoreShortcutDefinition => Boolean(item));
  }

  return resolved;
}

export function getMoreShortcutsStorageKey(
  tenantId: string | null | undefined,
  userId: string | null | undefined
): string {
  return `studyspace.moreShortcuts.v1:${tenantId || "default"}:${userId || "anon"}`;
}
