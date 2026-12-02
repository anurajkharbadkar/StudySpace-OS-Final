import type { ConsentRecord } from "@/types";

export const CURRENT_PRIVACY_NOTICE_VERSION = "2026.12-v1";

export function calculateAgeYears(
  dobIso: string,
  referenceDateIso?: string
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso.trim())) return null;
  const [by, bm, bd] = dobIso.trim().split("-").map(Number);
  const ref = referenceDateIso
    ? new Date(`${referenceDateIso}T00:00:00Z`)
    : new Date();
  if (Number.isNaN(ref.getTime())) return null;

  let age = ref.getUTCFullYear() - by;
  const mDiff = ref.getUTCMonth() + 1 - bm;
  if (mDiff < 0 || (mDiff === 0 && ref.getUTCDate() < bd)) {
    age--;
  }
  return age;
}

export function isMinorFromDob(
  dobIso?: string,
  referenceDateIso?: string
): boolean {
  if (!dobIso) return false;
  const age = calculateAgeYears(dobIso, referenceDateIso);
  return age !== null && age < 18;
}

export function validateMinorGuardianConsent(input: {
  dateOfBirth?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianConsentGiven?: boolean;
}): { valid: boolean; isMinor: boolean; error?: string } {
  const isMinor = isMinorFromDob(input.dateOfBirth);
  if (!isMinor) {
    return { valid: true, isMinor: false };
  }

  if (!input.guardianName || input.guardianName.trim().length < 2) {
    return {
      valid: false,
      isMinor: true,
      error:
        "Guardian name is required for students under 18 (DPDP minor protection).",
    };
  }

  const digits = (input.guardianPhone || "").replace(/\D/g, "");
  if (digits.length < 10) {
    return {
      valid: false,
      isMinor: true,
      error:
        "A valid 10-digit guardian mobile number is required for students under 18.",
    };
  }

  if (!input.guardianConsentGiven) {
    return {
      valid: false,
      isMinor: true,
      error:
        "Verifiable guardian consent confirmation is required before admitting a minor.",
    };
  }

  return { valid: true, isMinor: true };
}

export function createConsentRecord(params: {
  tenantId: string;
  studentId: string;
  purpose: ConsentRecord["purpose"];
  noticeVersion?: string;
  givenBy: string;
  isGuardian?: boolean;
  guardianPhone?: string;
}): ConsentRecord {
  return {
    id: `cns-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tenantId: params.tenantId,
    studentId: params.studentId,
    purpose: params.purpose,
    noticeVersion: params.noticeVersion || CURRENT_PRIVACY_NOTICE_VERSION,
    givenBy: params.givenBy,
    isGuardian: Boolean(params.isGuardian),
    guardianPhone: params.guardianPhone,
    givenAt: new Date().toISOString(),
  };
}
