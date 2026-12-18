import { NextResponse } from "next/server";
import { appendAuditLog, saveDatabase } from "@/lib/db";
import { getStudentAppSettings } from "@/lib/domain/tenant-meta";
import { resolveStudentDeviceAdmission } from "@/lib/student-auth";
import type { Student, StudySpaceDatabase } from "@/types";

/**
 * Resolves the best student-facing library desk phone number for error recovery prompts.
 */
export function resolveLibraryDeskPhone(
  db: StudySpaceDatabase,
  tenantId: string,
  branchId?: string
): string {
  const settings = getStudentAppSettings(db, tenantId);
  const branch = (db.branches || []).find(
    (b) => b.tenantId === tenantId && (branchId ? b.id === branchId : b.isDefault)
  );
  const tenant = (db.tenants || []).find((t) => t.id === tenantId);
  return (
    settings.branding?.deskPhone ||
    branch?.phone ||
    tenant?.phone ||
    ""
  ).trim();
}

/**
 * Enforces the hard registered-device cap for student sign-ins, setup links, and OTP resets.
 * Guardian sessions bypass the student hardware limit because guardians sign in on their own phone.
 */
export async function enforceStudentDeviceAdmission(params: {
  db: StudySpaceDatabase;
  student: Student;
  tenantId: string;
  request: Request;
  role?: "STUDENT" | "GUARDIAN";
  flowLabel: string;
}): Promise<
  | { allowed: true; deviceId?: string }
  | { allowed: false; response: NextResponse }
> {
  const { db, student, tenantId, request, role = "STUDENT", flowLabel } = params;

  if (role === "GUARDIAN") {
    return { allowed: true };
  }

  const admission = resolveStudentDeviceAdmission({
    db,
    student,
    tenantId,
    request,
  });

  if (admission.allowed) {
    return { allowed: true, deviceId: admission.deviceId };
  }

  const deskPhone = resolveLibraryDeskPhone(db, tenantId, student.branchId);
  appendAuditLog(db, {
    tenantId,
    actorId: student.id,
    actorName: student.fullName,
    actorRole: "FRONT_DESK_OPERATOR",
    action: "SECURITY_DEVICE_LIMIT_BLOCKED",
    entityType: "STUDENT",
    entityId: student.id,
    details: `Blocked ${flowLabel} for ${student.studentCode} from unrecognized device (${admission.registeredCount}/${admission.limit} slots used)`,
  });
  await saveDatabase(db);

  return {
    allowed: false,
    response: NextResponse.json(
      {
        success: false,
        code: "DEVICE_LIMIT_REACHED",
        deviceLimit: admission.limit,
        registeredCount: admission.registeredCount,
        registeredDevices: admission.registeredLabels,
        deskPhone,
        error:
          admission.error ||
          `Device limit reached (${admission.registeredCount}/${admission.limit}). Ask the library desk to allow another device.`,
      },
      { status: 403 }
    ),
  };
}
