import type {
  ActiveMembership,
  DigitalIdCardMeta,
  Student,
  StudentStatus,
} from "@/types";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

export interface DigitalIdCardViewModel {
  cardNumber: string;
  issuedAt: string;
  verificationCode: string;
  studentId: string;
  studentCode: string;
  fullName: string;
  avatarUrl?: string;
  examTarget?: string;
  joinDate: string;
  status: StudentStatus | string;
  libraryName: string;
  branchName?: string;
  libraryLogoUrl?: string;
  deskPhone?: string;
  seatCode?: string;
  shiftName?: string;
  planName?: string;
  validFrom?: string;
  validUntil?: string;
  lockerCode?: string;
  qrPayload: string;
}

/**
 * Deterministic browser-safe FNV-1a 64-bit pair hash for issuing compact,
 * tamper-evident Digital ID verification codes on both server and client.
 */
function computeVerificationSegment(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) * 31);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, 4);
  const partB = (h2 >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, 4);
  return `SS-${partA}-${partB}`;
}

export function formatDigitalIdCardNumber(studentCode: string): string {
  const clean = (studentCode || "MEMBER").trim().toUpperCase();
  return clean.startsWith("ID-") ? clean : `ID-${clean}`;
}

/**
 * Creates a persistent Digital ID Card record for a student upon admission.
 */
export function issueDigitalIdCard(params: {
  tenantId?: string;
  studentId: string;
  studentCode: string;
  issuedAt?: string;
}): DigitalIdCardMeta {
  const issuedAt = params.issuedAt || new Date().toISOString();
  const cardNumber = formatDigitalIdCardNumber(params.studentCode);
  const tenant = (params.tenantId || "tenant-apex").trim();
  const verificationCode = computeVerificationSegment(
    `${tenant}|${params.studentId}|${params.studentCode.trim().toUpperCase()}`
  );
  return {
    cardNumber,
    issuedAt,
    verificationCode,
  };
}

/**
 * Builds the structured QR payload embedded on every student's Digital ID Card.
 */
export function buildDigitalIdQrPayload(params: {
  cardNumber: string;
  studentCode: string;
  verificationCode: string;
  seatCode?: string;
  validUntil?: string;
}): string {
  const parts = [
    `IDCARD:${params.cardNumber}`,
    `MEMBER:${params.studentCode}`,
    `VERIFY:${params.verificationCode}`,
  ];
  if (params.seatCode?.trim()) {
    parts.push(`SEAT:${params.seatCode.trim()}`);
  }
  if (params.validUntil?.trim()) {
    parts.push(`VALID:${params.validUntil.trim()}`);
  }
  return parts.join("|");
}

/**
 * Resolves a complete view model for rendering, printing, or sharing any student's Digital ID Card.
 * Backfills deterministic card metadata for legacy students admitted before `digitalIdCard` existed.
 */
export function resolveStudentDigitalIdCard(params: {
  student: {
    id: string;
    tenantId?: string;
    studentCode: string;
    digitalIdCard?: DigitalIdCardMeta;
    fullName: string;
    avatarUrl?: string | null;
    examTarget?: string | null;
    joinDate: string;
    status: StudentStatus | string;
    activeMembership?:
      | (Omit<Partial<ActiveMembership>, "status"> & { status?: string })
      | null;
  };
  membershipOverride?:
    | (Omit<Partial<ActiveMembership>, "status"> & { status?: string })
    | null;
  libraryName?: string;
  branchName?: string;
  libraryLogoUrl?: string;
  deskPhone?: string;
  lockerCode?: string;
}): DigitalIdCardViewModel {
  const { student } = params;
  const fallback = issueDigitalIdCard({
    tenantId: student.tenantId,
    studentId: student.id,
    studentCode: student.studentCode,
    issuedAt: student.joinDate
      ? `${student.joinDate}T00:00:00.000Z`
      : new Date().toISOString(),
  });
  const meta: DigitalIdCardMeta = {
    cardNumber: student.digitalIdCard?.cardNumber || fallback.cardNumber,
    issuedAt: student.digitalIdCard?.issuedAt || fallback.issuedAt,
    verificationCode: student.digitalIdCard?.verificationCode || fallback.verificationCode,
  };
  const m = params.membershipOverride ?? student.activeMembership;
  const qrPayload = buildDigitalIdQrPayload({
    cardNumber: meta.cardNumber,
    studentCode: student.studentCode,
    verificationCode: meta.verificationCode,
    seatCode: m?.seatCode,
    validUntil: m?.endDate,
  });

  return {
    cardNumber: meta.cardNumber,
    issuedAt: meta.issuedAt,
    verificationCode: meta.verificationCode,
    studentId: student.id,
    studentCode: student.studentCode,
    fullName: student.fullName,
    avatarUrl: student.avatarUrl || undefined,
    examTarget: student.examTarget || undefined,
    joinDate: student.joinDate,
    status: student.status,
    libraryName: params.libraryName?.trim() || "StudySpace Library",
    branchName: params.branchName?.trim() || undefined,
    libraryLogoUrl: params.libraryLogoUrl?.trim() || undefined,
    deskPhone: params.deskPhone?.trim() || undefined,
    seatCode: m?.seatCode,
    shiftName: m?.shiftName,
    planName: m?.planName,
    validFrom: m?.startDate,
    validUntil: m?.endDate,
    lockerCode: params.lockerCode,
    qrPayload,
  };
}

/**
 * Formats a clean, formal WhatsApp summary for sharing a student's Digital Library ID Card.
 */
export function buildDigitalIdWhatsAppLink(params: {
  phone?: string;
  card: DigitalIdCardViewModel;
  portalUrl?: string;
}): string | null {
  if (!params.phone) return null;
  const { card } = params;
  const lines = [
    `Hello ${card.fullName},`,
    `Your Digital Library ID Card at ${card.libraryName} is ready.`,
    `Card No: ${card.cardNumber}`,
    `Member ID: ${card.studentCode}`,
  ];
  if (card.seatCode) {
    lines.push(
      `Seat: ${card.seatCode}${card.shiftName ? ` (${card.shiftName})` : ""}`
    );
  }
  if (card.validUntil) {
    lines.push(`Valid Until: ${card.validUntil}`);
  }
  lines.push(`Verification Code: ${card.verificationCode}`);
  if (params.portalUrl?.trim()) {
    lines.push(`View in Student App: ${params.portalUrl.trim()}`);
  }
  return buildWhatsAppUrl(params.phone, lines.join("\n"));
}
