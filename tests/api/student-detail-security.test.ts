import { beforeEach, describe, expect, it } from "vitest";
import { GET, PATCH, DELETE } from "@/app/api/students/[id]/route";
import { POST as WAIVE_DUES } from "@/app/api/students/[id]/waive-dues/route";
import { POST as CONSENT } from "@/app/api/students/[id]/consent/route";
import { getDatabase, saveDatabase } from "@/lib/db";

describe("Student Details API & Security Gates", () => {
  beforeEach(async () => {
    const db = await getDatabase();
    db.students = db.students.map((s) =>
      s.id === "stu-1" && s.activeMembership
        ? {
            ...s,
            status: "ACTIVE",
            activeMembership: {
              ...s.activeMembership,
              balanceDue: 500,
              balanceDuePaise: 50000,
            },
          }
        : s
    );
    await saveDatabase(db);
  });

  it("returns 404 (not 403) when requesting a student ID from another tenant", async () => {
    const res = await GET(
      new Request("http://localhost/api/students/stu-1", {
        headers: {
          "x-tenant-id": "tenant-zenith",
          "x-user-role": "LIBRARY_OWNER",
        },
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(res.status).toBe(404);
  });

  it("masks PII and blocks unmask, waive-dues, and archive for FRONT_DESK_OPERATOR", async () => {
    const getRes = await GET(
      new Request("http://localhost/api/students/stu-1", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.isUnmasked).toBe(false);
    expect(getBody.student.phone).toMatch(/^\*{6}\d{4}$/);
    expect(getBody.auditLogs).toEqual([]);

    const unmaskRes = await GET(
      new Request("http://localhost/api/students/stu-1?unmask=1", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(unmaskRes.status).toBe(403);

    const waiveRes = await WAIVE_DUES(
      new Request("http://localhost/api/students/stu-1/waive-dues", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ reason: "Front desk attempt" }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(waiveRes.status).toBe(403);

    const archiveRes = await DELETE(
      new Request("http://localhost/api/students/stu-1", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "FRONT_DESK_OPERATOR",
        },
        body: JSON.stringify({ reason: "Front desk attempt" }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(archiveRes.status).toBe(403);
  });

  it("allows LIBRARY_OWNER to unmask PII (with audit), waive dues, manage consent, and archive/restore", async () => {
    const unmaskRes = await GET(
      new Request("http://localhost/api/students/stu-1?unmask=1", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(unmaskRes.status).toBe(200);
    const unmaskBody = await unmaskRes.json();
    expect(unmaskBody.isUnmasked).toBe(true);
    expect(
      unmaskBody.auditLogs.some(
        (a: { action: string }) => a.action === "VIEW_STUDENT_PII"
      )
    ).toBe(true);

    const waiveRes = await WAIVE_DUES(
      new Request("http://localhost/api/students/stu-1/waive-dues", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ reason: "Scholarship waiver" }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(waiveRes.status).toBe(200);
    const waiveBody = await waiveRes.json();
    expect(waiveBody.balanceDuePaise).toBe(0);

    const consentRes = await CONSENT(
      new Request("http://localhost/api/students/stu-1/consent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          action: "WITHDRAW",
          purpose: "WHATSAPP_SERVICE",
        }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(consentRes.status).toBe(200);
    const consentBody = await consentRes.json();
    expect(consentBody.consent.withdrawnAt).toBeTruthy();

    const archiveRes = await DELETE(
      new Request("http://localhost/api/students/stu-1", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ reason: "Completed exams" }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(archiveRes.status).toBe(200);
    expect((await archiveRes.json()).student.status).toBe("INACTIVE");

    const restoreRes = await PATCH(
      new Request("http://localhost/api/students/stu-1", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({ restore: true }),
      }),
      { params: Promise.resolve({ id: "stu-1" }) }
    );
    expect(restoreRes.status).toBe(200);
    expect((await restoreRes.json()).student.status).toBe("ACTIVE");
  });
});
