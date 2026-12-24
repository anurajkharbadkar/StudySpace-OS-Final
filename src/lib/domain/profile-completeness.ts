import type { Student } from "@/types";

export interface MissingDetailItem {
  key: "fullName" | "phone" | "examTarget";
  label: string;
}

/**
 * Computes which mandatory intake details are still missing on a student profile
 * (typically created via Quick Walk-In) so staff can prompt the member to
 * complete required fields later. Optional fields (emergency contact, photo,
 * KYC doc, address, DOB) are never flagged here.
 */
export function getMissingStudentDetails(student: Student): MissingDetailItem[] {
  const missing: MissingDetailItem[] = [];

  if (!student.fullName?.trim()) {
    missing.push({ key: "fullName", label: "Full name" });
  }
  if (!student.phone?.trim()) {
    missing.push({ key: "phone", label: "Mobile number" });
  }
  if (!student.examTarget?.trim()) {
    missing.push({ key: "examTarget", label: "Target exam / goal" });
  }

  return missing;
}

/**
 * Flags a student record as needing profile completion only when mandatory
 * intake details (full name, phone, or target exam) are missing — e.g. from a
 * Quick Walk-In admission. Optional fields like emergency contact or photo do
 * not trigger this badge.
 */
export function isStudentProfileNeedsCompletion(student: Student): boolean {
  if (student.status === "INACTIVE" || student.status === "EXITED") return false;
  return getMissingStudentDetails(student).length > 0;
}
