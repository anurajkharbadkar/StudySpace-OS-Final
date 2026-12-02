import { describe, it, expect, beforeEach } from "vitest";
import { getSecurityContext } from "@/lib/auth";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import { POST as postSettings, GET as getSettings } from "@/app/api/settings/route";
import { POST as postStudentImport } from "@/app/api/students/import/route";
import { resetDatabase, getDatabase } from "@/lib/db";

describe("Pilot Readiness: Cookie Auth, Persistent Settings & Bulk CSV Import", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("verifies signed studyspace_session cookie in getSecurityContext and rejects tampered cookies", () => {
    const token = signSessionToken({
      userId: "usr-zenith-1",
      tenantId: "tenant-zenith",
      role: "LIBRARY_OWNER",
      userName: "Zenith Owner",
    });

    const validReq = new Request("http://localhost/api/settings", {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        // Attempt to spoof different tenant/role via headers; cookie must win
        "x-tenant-id": "tenant-apex",
        "x-user-role": "FRONT_DESK_OPERATOR",
      },
    });
    const sec = getSecurityContext(validReq);
    expect(sec.isAuthorized).toBe(true);
    expect(sec.tenantId).toBe("tenant-zenith");
    expect(sec.canonicalRole).toBe("LIBRARY_OWNER");

    const tamperedReq = new Request("http://localhost/api/settings", {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=invalid.token`,
      },
    });
    const badSec = getSecurityContext(tamperedReq);
    expect(badSec.isAuthorized).toBe(false);
  });

  it("enforces RBAC on POST /api/settings and persists tenant changes with AuditLog", async () => {
    const operatorReq = new Request("http://localhost/api/settings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": "tenant-apex",
        "x-user-role": "FRONT_DESK_OPERATOR",
      },
      body: JSON.stringify({ name: "Hacked Name" }),
    });
    const opRes = await postSettings(operatorReq);
    expect(opRes.status).toBe(403);

    const ownerReq = new Request("http://localhost/api/settings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": "tenant-apex",
        "x-user-role": "LIBRARY_OWNER",
      },
      body: JSON.stringify({
        name: "Apex Central Study Room",
        receiptPrefix: "ACR",
        phone: "+91 98220 11223",
      }),
    });
    const ownerRes = await postSettings(ownerReq);
    expect(ownerRes.status).toBe(200);

    const getRes = await getSettings(
      new Request("http://localhost/api/settings", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "LIBRARY_OWNER" },
      })
    );
    const getBody = (await getRes.json()) as {
      tenant: { name: string; receiptPrefix: string };
    };
    expect(getBody.tenant.name).toBe("Apex Central Study Room");
    expect(getBody.tenant.receiptPrefix).toBe("ACR");

    const db = await getDatabase();
    expect(db.auditLogs?.some((a) => a.action === "SETTINGS_UPDATE")).toBe(
      true
    );
  });

  it("validates 500-row CSV preview without mutating DB and commits valid rows atomically", async () => {
    const beforeCount = (await getDatabase()).students.length;

    // Build 500 rows with 2 invalid rows (row 3 bad phone, row 5 missing name)
    const rows = ["fullName,phone,email,examTarget"];
    for (let i = 1; i <= 500; i++) {
      if (i === 2) {
        rows.push(`Bad Phone Student,12345,bad@example.com,UPSC`);
      } else if (i === 4) {
        rows.push(`,9876500004,noname@example.com,MPSC`);
      } else {
        const phone = `9${String(100000000 + i).slice(0, 9)}`;
        rows.push(`Student ${i},${phone},student${i}@example.com,UPSC`);
      }
    }

    const previewReq = new Request("http://localhost/api/students/import", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-tenant-id": "tenant-apex",
        "x-user-role": "LIBRARY_OWNER",
      },
      body: JSON.stringify({ csvText: rows.join("\n"), mode: "preview" }),
    });
    const previewRes = await postStudentImport(previewReq);
    expect(previewRes.status).toBe(200);
    const previewBody = (await previewRes.json()) as {
      totalRows: number;
      validCount: number;
      errorCount: number;
      errors: Array<{ row: number; reason: string }>;
    };
    expect(previewBody.totalRows).toBe(500);
    expect(previewBody.validCount).toBe(498);
    expect(previewBody.errorCount).toBe(2);
    expect(previewBody.errors.map((e) => e.row)).toEqual([3, 5]);
    expect((await getDatabase()).students.length).toBe(beforeCount);

    // Attempting commit with errors must reject and import 0 students
    const badCommitRes = await postStudentImport(
      new Request("http://localhost/api/students/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ csvText: rows.join("\n"), mode: "commit" }),
      })
    );
    expect(badCommitRes.status).toBe(400);
    expect((await getDatabase()).students.length).toBe(beforeCount);

    // Valid CSV commits atomically
    const validCsv = [
      "fullName,phone,email,examTarget",
      "Meera Deshmukh,9822112233,meera@example.com,MPSC",
      "Omkar Kulkarni,+91 98221 12244,omkar@example.com,UPSC",
    ].join("\n");

    const commitRes = await postStudentImport(
      new Request("http://localhost/api/students/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ csvText: validCsv, mode: "commit" }),
      })
    );
    expect(commitRes.status).toBe(201);
    const commitBody = (await commitRes.json()) as { importedCount: number };
    expect(commitBody.importedCount).toBe(2);
    expect((await getDatabase()).students.length).toBe(beforeCount + 2);
  });
});
