import type { RecordRowTone } from "@/components/ui/RecordRow";
import type { Student } from "@/types";
import { formatRelativeMembershipEnd } from "./formatters";
import { rupeesToPaise } from "../money";

export interface StudentActionPermissions {
  canAdmit: boolean;
  canCollectPayments: boolean;
  canTransferSeat: boolean;
}

export type StudentRowActionKind = "RESUME" | "REMIND" | "RENEW";
export type StudentSheetFocusedKind =
  | "VIEW_DETAILS"
  | "RESUME"
  | "REMIND"
  | "RENEW"
  | "WHATSAPP";

export interface StudentRecordDerivedState {
  balancePaise: number;
  hasDues: boolean;
  isArchived: boolean;
  isPaused: boolean;
  needsRenewal: boolean;
  relEnd: ReturnType<typeof formatRelativeMembershipEnd>;
  statusTone: RecordRowTone;
  statusLabel: "Archived" | "Paused" | "Pending" | "Overdue" | "Expiring" | "Active";
  rowAction: { kind: StudentRowActionKind; label: string } | null;
  sheetFocusedAction: { kind: StudentSheetFocusedKind; label: string };
  menuFlags: {
    showCollect: boolean;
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

  const isArchived =
    student.status === "INACTIVE" || student.status === "EXITED";
  const isPaused =
    !isArchived &&
    (student.status === "FROZEN" ||
      student.activeMembership?.status === "PAUSED");
  const isPending = !isArchived && !isPaused && student.status === "PENDING";
  const isOverdueOrExpired =
    !isArchived &&
    !isPaused &&
    !isPending &&
    (student.status === "OVERDUE" ||
      student.status === "EXPIRED" ||
      relEnd.isExpired);
  const isExpiring =
    !isArchived &&
    !isPaused &&
    !isPending &&
    !isOverdueOrExpired &&
    (student.status === "EXPIRING" || relEnd.isExpiringSoon);
  const needsRenewal =
    !isArchived &&
    !isPaused &&
    !isPending &&
    (isOverdueOrExpired || isExpiring || !student.activeMembership);

  const statusTone: RecordRowTone = isArchived || isPaused
    ? "neutral"
    : isOverdueOrExpired
    ? "bad"
    : isPending || isExpiring
    ? "warn"
    : "ok";

  const statusLabel: StudentRecordDerivedState["statusLabel"] = isArchived
    ? "Archived"
    : isPaused
    ? "Paused"
    : isPending
    ? "Pending"
    : isOverdueOrExpired
    ? "Overdue"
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
    : needsRenewal && perms.canAdmit
    ? { kind: "RENEW", label: "Renew" }
    : null;

  const sheetFocusedAction: StudentRecordDerivedState["sheetFocusedAction"] =
    isArchived
      ? { kind: "VIEW_DETAILS", label: "View student details" }
      : isPaused
      ? perms.canAdmit
        ? { kind: "RESUME", label: "Resume membership" }
        : { kind: "WHATSAPP", label: "Message on WhatsApp" }
      : hasDues
      ? { kind: "REMIND", label: "Send WhatsApp reminder" }
      : needsRenewal && perms.canAdmit
      ? { kind: "RENEW", label: "Renew pass" }
      : { kind: "WHATSAPP", label: "Message on WhatsApp" };

  const hasMembership = Boolean(student.activeMembership);

  return {
    balancePaise,
    hasDues,
    isArchived,
    isPaused,
    needsRenewal,
    relEnd,
    statusTone,
    statusLabel,
    rowAction,
    sheetFocusedAction,
    menuFlags: {
      showCollect: !isArchived && hasDues && perms.canCollectPayments,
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
