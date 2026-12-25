/**
 * Formats a staff member's primary sign-in identifier for UI display so
 * synthetic `@staff.studyspace.local` placeholders are shown as clean mobile numbers.
 */
export function formatStaffLoginIdentifier(
  email: string,
  phone?: string | null
): { label: "Mobile" | "Email"; value: string } {
  const cleanPhone = (phone || "").replace(/\D/g, "");
  if (cleanPhone.length >= 10) {
    return { label: "Mobile", value: cleanPhone };
  }
  const normalizedEmail = (email || "").trim();
  if (normalizedEmail.toLowerCase().endsWith("@staff.studyspace.local")) {
    const localPart = normalizedEmail.split("@")[0] || "";
    const digits = localPart.replace(/\D/g, "");
    return { label: "Mobile", value: digits || localPart };
  }
  return { label: "Email", value: normalizedEmail };
}
