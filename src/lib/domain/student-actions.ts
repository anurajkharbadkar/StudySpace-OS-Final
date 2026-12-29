import type { RecordRowTone } from "@/components/ui/RecordRow";
import type { Student } from "@/types";
import { formatRelativeMembershipEnd } from "./formatters";
import { rupeesToPaise } from "../money";

export interface StudentActionPermissions {
  canAdmit: boolean;
  canCollectPayments: boolean;
  canTransferSeat: boolean;
}

export type StudentRowActionKind = "RESUME" | "REMIND" | "START_PLAN" | "RENEW";
export type StudentSheetFocusedKind =
  | "VIEW_DETAILS"
  | "RESUME"
  | "REMIND"
  | "START_PLAN"
  | "RENEW"
  | "WHATSAPP";

export interface StudentRecordDerivedState {
  balancePaise: number;
  hasDues: boolean;
  isArchived: boolean;
  isPaused: boolean;
  needsFirstPlan: boolean;
  needsRenewal: boolean;
  relEnd: ReturnType<typeof formatRelativeMembershipEnd>;
  statusTone: RecordRowTone;
  statusLabel:
    | "Left"
    | "Archived"
    | "Paused"
    | "Pending"
    | "Overdue"
    | "Expired"
    | "Expiring"
    | "No plan"
    | "Active";
  rowAction: { kind: StudentRowActionKind; label: string } | null;
  sheetFocusedAction: { kind: StudentSheetFocusedKind; label: string };
  menuFlags: {
    showCollect: boolean;
    showStartPlan: boolean;
    showRenew: boolean;
    showEdit: boolean;
    showChangeSeat: boolean;
    showPause: boolean;
    showWhatsApp: boolean;
  };
}

/**
 * Derives unified status badge, row inline link, sheet focused CTA, and
 * context-aware menu visibility for a student record.
 * Priority: Archived -> Paused -> Dues (Remind primary, Collect secondary) -> Renew -> Active.
 */
export function deriveStudentRecordState(
  student: Student,
  todayIso: string,
  perms: StudentActionPermissions
): StudentRecordDerivedState {
  const balancePaise =
    student.activeMembership?.balanceDuePaise ??
    rupeesToPaise(student.activeMembership?.balanceDue || 0);
  const hasDues = balancePaise > 0;
  const relEnd = formatRelativeMembershipEnd(
    student.activeMembership?.endDate,
    todayIso
  );

  const hasMembership = Boolean(student.activeMembership);
  const hasExplicitEndDate = Boolean(student.activeMembership?.endDate);
  const isArchived =
    student.status === "INACTIVE" || student.status === "EXITED";
  const isPaused =
    !isArchived &&
    (student.status === "FROZEN" ||
      student.activeMembership?.status === "PAUSED");
  const isPending = !isArchived && !isPaused && student.status === "PENDING";
  const isExpiredPass =
    !isArchived &&
    !isPaused &&
    !isPending &&
    hasMembership &&
    (hasExplicitEndDate
      ? relEnd.isExpired
      : student.status === "EXPIRED" ||
        student.status === "OVERDUE" ||
        student.activeMembership?.status === "EXPIRED");
  const isOverdueOrExpired =
    !isArchived &&
    !isPaused &&
    !isPending &&
    (hasDues || isExpiredPass);
  const isExpiring =
    !isArchived &&
    !isPaused &&
    !isPending &&
    !isExpiredPass &&
    (hasExplicitEndDate
      ? relEnd.isExpiringSoon
      : student.status === "EXPIRING");
  const needsFirstPlan =
    !isArchived && !isPaused && !isPending && !hasMembership;
  const needsRenewal =
    !isArchived &&
    !isPaused &&
    !isPending &&
    hasMembership &&
    (isExpiredPass || isExpiring);

  const statusTone: RecordRowTone =
    isArchived || isPaused || needsFirstPlan
      ? "neutral"
      : isOverdueOrExpired
      ? "bad"
      : isPending || isExpiring
      ? "warn"
      : "ok";

  const statusLabel: StudentRecordDerivedState["statusLabel"] =
    student.status === "EXITED"
      ? "Left"
      : isArchived
      ? "Archived"
      : isPaused
    ? "Paused"
    : isPending
    ? "Pending"
    : needsFirstPlan
    ? "No plan"
    : hasDues
    ? "Overdue"
    : isExpiredPass
    ? "Expired"
    : isExpiring
    ? "Expiring"
    : "Active";

  const rowAction: StudentRecordDerivedState["rowAction"] = isArchived
    ? null
    : isPaused
    ? perms.canAdmit
      ? { kind: "RESUME", label: "Resume" }
      : null
    : hasDues
    ? { kind: "REMIND", label: "Remind" }
    : needsFirstPlan && perms.canAdmit
    ? { kind: "START_PLAN", label: "Start plan" }
    : needsRenewal && perms.canAdmit
    ? { kind: "RENEW", label: "Renew" }
    : null;

  const sheetFocusedAction: StudentRecordDerivedState["sheetFocusedAction"] =
    isArchived
      ? { kind: "VIEW_DETAILS", label: "View student details" }
      : isPaused
      ? perms.canAdmit
        ? { kind: "RESUME", label: "Resume plan" }
        : { kind: "WHATSAPP", label: "Message on WhatsApp" }
      : hasDues
      ? { kind: "REMIND", label: "Send WhatsApp reminder" }
      : needsFirstPlan && perms.canAdmit
      ? { kind: "START_PLAN", label: "Start a plan" }
      : needsRenewal && perms.canAdmit
      ? { kind: "RENEW", label: "Renew plan" }
      : { kind: "WHATSAPP", label: "Message on WhatsApp" };

  return {
    balancePaise,
    hasDues,
    isArchived,
    isPaused,
    needsFirstPlan,
    needsRenewal,
    relEnd,
    statusTone,
    statusLabel,
    rowAction,
    sheetFocusedAction,
    menuFlags: {
      showCollect: !isArchived && hasDues && perms.canCollectPayments,
      showStartPlan:
        !isArchived &&
        needsFirstPlan &&
        perms.canAdmit &&
        sheetFocusedAction.kind !== "START_PLAN",
      showRenew:
        !isArchived &&
        !isPaused &&
        needsRenewal &&
        perms.canAdmit &&
        sheetFocusedAction.kind !== "RENEW",
      showEdit: !isArchived && perms.canAdmit,
      showChangeSeat: !isArchived && hasMembership && perms.canTransferSeat,
      showPause:
        !isArchived &&
        hasMembership &&
        !isPaused &&
        !isOverdueOrExpired &&
        perms.canAdmit,
      showWhatsApp:
        sheetFocusedAction.kind !== "REMIND" &&
        sheetFocusedAction.kind !== "WHATSAPP",
    },
  };
}
