import { describe, it, expect, beforeEach } from "vitest";
import { getSecurityContext } from "@/lib/auth";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/session";
import { POST as postSettings, GET as getSettings } from "@/app/api/settings/route";
import { PATCH as patchMe, GET as getMe } from "@/app/api/auth/me/route";
import { GET as getSession } from "@/app/api/auth/session/route";
import { GET as getData } from "@/app/api/data/route";
import { POST as postAdmission } from "@/app/api/admissions/route";
import { PATCH as patchStudent } from "@/app/api/students/[id]/route";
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

  it("normalizes and persists Google Drive banner/logo URLs via /api/settings and avatarUrl via /api/auth/me", async () => {
    const invalidBannerRes = await postSettings(
      new Request("http://localhost/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          bannerUrl: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp",
        }),
      })
    );
    expect(invalidBannerRes.status).toBe(400);

    const saveBrandRes = await postSettings(
      new Request("http://localhost/api/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          bannerUrl: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing",
          logoUrl: "https://drive.google.com/open?id=1ZyXwVuTsRqPoNmLkJi",
        }),
      })
    );
    expect(saveBrandRes.status).toBe(200);
    const savedBrand = (await saveBrandRes.json()) as {
      tenant: { bannerUrl?: string; logoUrl?: string };
    };
    expect(savedBrand.tenant.bannerUrl).toBe(
      "https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w1600"
    );
    expect(savedBrand.tenant.logoUrl).toBe(
      "https://drive.google.com/thumbnail?id=1ZyXwVuTsRqPoNmLkJi&sz=w1600"
    );

    const dataRes = await getData(
      new Request("http://localhost/api/data", {
        headers: {
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
      })
    );
    expect(dataRes.status).toBe(200);
    const dataBody = (await dataRes.json()) as {
      tenantMeta: { bannerUrl?: string; logoUrl?: string };
    };
    expect(dataBody.tenantMeta.bannerUrl).toBe(
      "https://drive.google.com/thumbnail?id=1AbCdEfGhIjKlMnOpQr&sz=w1600"
    );
    expect(dataBody.tenantMeta.logoUrl).toBe(
      "https://drive.google.com/thumbnail?id=1ZyXwVuTsRqPoNmLkJi&sz=w1600"
    );

    const db = await getDatabase();
    const owner = (db.users ?? []).find((u) => u.tenantId === "tenant-apex")!;
    const ownerToken = signSessionToken({
      userId: owner.id,
      tenantId: owner.tenantId,
      role: "LIBRARY_OWNER",
      userName: owner.fullName,
      tokenVersion: owner.tokenVersion ?? 0,
    });

    const badAvatarRes = await patchMe(
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(ownerToken)}`,
        },
        body: JSON.stringify({ avatarUrl: "javascript:alert(1)" }),
      })
    );
    expect(badAvatarRes.status).toBe(400);

    const patchAvatarRes = await patchMe(
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(ownerToken)}`,
        },
        body: JSON.stringify({
          avatarUrl: "https://drive.google.com/file/d/1QwErTyUiOpAsDfGhJk/view",
        }),
      })
    );
    expect(patchAvatarRes.status).toBe(200);
    const patchAvatarBody = (await patchAvatarRes.json()) as {
      user: { avatarUrl?: string | null };
    };
    expect(patchAvatarBody.user.avatarUrl).toBe(
      "https://drive.google.com/thumbnail?id=1QwErTyUiOpAsDfGhJk&sz=w1600"
    );

    const meRes = await getMe(
      new Request("http://localhost/api/auth/me", {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(ownerToken)}`,
        },
      })
    );
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { user: { avatarUrl?: string | null } };
    expect(meBody.user.avatarUrl).toBe(
      "https://drive.google.com/thumbnail?id=1QwErTyUiOpAsDfGhJk&sz=w1600"
    );

    const sessionRes = await getSession(
      new Request("http://localhost/api/auth/session", {
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(ownerToken)}`,
        },
      })
    );
    expect(sessionRes.status).toBe(200);
    const sessionBody = (await sessionRes.json()) as {
      user: { avatarUrl?: string | null };
    };
    expect(sessionBody.user.avatarUrl).toBe(
      "https://drive.google.com/thumbnail?id=1QwErTyUiOpAsDfGhJk&sz=w1600"
    );
  });

  it("accepts Google Drive links for student avatar and ID proof document across admissions and student profile edits", async () => {
    const db = await getDatabase();
    const vacantSeat = db.seats.find(
      (s) => s.tenantId === "tenant-apex" && s.status === "AVAILABLE"
    )!;
    const shift = db.shifts.find((s) => !s.tenantId || s.tenantId === "tenant-apex")!;
    const plan = db.plans.find((p) => !p.tenantId || p.tenantId === "tenant-apex")!;

    const planFee = plan.basePrice;
    const planFeePaise = plan.basePricePaise ?? plan.basePrice * 100;
    const admitRes = await postAdmission(
      new Request("http://localhost/api/admissions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          fullName: "Neha Kulkarni",
          phone: "9811223344",
          email: "neha.drive@example.com",
          emergencyContact: "9811223355",
          kycType: "Aadhaar Card",
          avatarUrl: "https://drive.google.com/file/d/1StUdEnTpHoToIdAbCd/view?usp=sharing",
          kycDocUrl: "https://drive.google.com/open?id=1StUdEnTdOcIdEfGhIj",
          privacyNoticeVersion: "2026-04-v1",
          planId: plan.id,
          shiftId: shift.id,
          seatId: vacantSeat.id,
          startDate: "2026-12-21",
          fee: planFee,
          feePaise: planFeePaise,
          deposit: 0,
          depositPaise: 0,
          paidAmount: planFee,
          paidAmountPaise: planFeePaise,
          paymentMethod: "UPI",
        }),
      })
    );
    expect(admitRes.status).toBe(201);
    const admitBody = (await admitRes.json()) as {
      student: {
        id: string;
        avatarUrl?: string;
        documents?: Array<{ kind: string; dataUrl: string }>;
      };
    };
    expect(admitBody.student.avatarUrl).toBe(
      "https://drive.google.com/thumbnail?id=1StUdEnTpHoToIdAbCd&sz=w1600"
    );
    expect(admitBody.student.documents?.[0]?.kind).toBe("ID_PROOF");
    expect(admitBody.student.documents?.[0]?.dataUrl).toBe(
      "https://drive.google.com/thumbnail?id=1StUdEnTdOcIdEfGhIj&sz=w1600"
    );

    const badPatchRes = await patchStudent(
      new Request(`http://localhost/api/students/${admitBody.student.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          kycDocUrl: "https://drive.google.com/drive/folders/1BadFolderUrl",
        }),
      }),
      { params: Promise.resolve({ id: admitBody.student.id }) }
    );
    expect(badPatchRes.status).toBe(400);

    const patchRes = await patchStudent(
      new Request(`http://localhost/api/students/${admitBody.student.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": "tenant-apex",
          "x-user-role": "LIBRARY_OWNER",
        },
        body: JSON.stringify({
          avatarUrl: "https://drive.google.com/file/d/1UpDaTeDpHoToXyZ123/view",
          kycDocUrl: "https://drive.google.com/file/d/1UpDaTeDdOcXyZ98765/view",
        }),
      }),
      { params: Promise.resolve({ id: admitBody.student.id }) }
    );
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      student: {
        avatarUrl?: string;
        documents?: Array<{ kind: string; dataUrl: string }>;
      };
    };
    expect(patchBody.student.avatarUrl).toBe(
      "https://drive.google.com/thumbnail?id=1UpDaTeDpHoToXyZ123&sz=w1600"
    );
    expect(patchBody.student.documents?.[0]?.dataUrl).toBe(
      "https://drive.google.com/thumbnail?id=1UpDaTeDdOcXyZ98765&sz=w1600"
    );
  });
});
