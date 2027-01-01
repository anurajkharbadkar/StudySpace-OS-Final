import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as attendanceGet } from "@/app/api/attendance/route";
import { GET as paymentsGet } from "@/app/api/payments/route";
import { POST as broadcastPost } from "@/app/api/students/broadcast/route";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import {
  resetPrismaRepoBaselineForTest,
  saveDatabaseToPrisma,
  setPrismaClientForTest,
} from "@/lib/db/prisma-repo";
import { optimizeUploadedMediaToDataUrl } from "@/lib/media/image-optimizer";

const OWNER_HEADERS = {
  "Content-Type": "application/json",
  "x-tenant-id": "tenant-apex",
  "x-user-id": "usr-apex-owner",
  "x-user-role": "OWNER",
};

describe("Performance & Stateless Scale Hardening (Aspect 3)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(() => {
    setPrismaClientForTest(null);
    resetPrismaRepoBaselineForTest();
    vi.restoreAllMocks();
  });

  it("paginates GET /api/payments and GET /api/attendance cleanly with totalCount & hasMore", async () => {
    const payRes = await paymentsGet(
      new Request("http://localhost:3000/api/payments?limit=1&offset=0", {
        headers: OWNER_HEADERS,
      })
    );
    expect(payRes.status).toBe(200);
    const payJson = (await payRes.json()) as {
      payments: unknown[];
      pagination: { totalCount: number; limit: number; offset: number; hasMore: boolean };
    };
    expect(payJson.payments.length).toBeLessThanOrEqual(1);
    expect(payJson.pagination.limit).toBe(1);
    expect(payJson.pagination.offset).toBe(0);
    expect(payJson.pagination.hasMore).toBe(payJson.pagination.totalCount > 1);

    const attRes = await attendanceGet(
      new Request("http://localhost:3000/api/attendance?limit=1&offset=0", {
        headers: OWNER_HEADERS,
      })
    );
    expect(attRes.status).toBe(200);
    const attJson = (await attRes.json()) as {
      attendance: unknown[];
      pagination: { totalCount: number; limit: number; offset: number; hasMore: boolean };
    };
    expect(attJson.attendance.length).toBeLessThanOrEqual(1);
    expect(attJson.pagination.limit).toBe(1);
    expect(attJson.pagination.hasMore).toBe(attJson.pagination.totalCount > 1);
  });

  it("preserves PDF uploads unchanged and falls back safely when Canvas decoding is unavailable", async () => {
    const pdfFile = new File(["%PDF-1.4 demo"], "kyc.pdf", { type: "application/pdf" });
    const pdfDataUrl = await optimizeUploadedMediaToDataUrl(pdfFile);
    expect(pdfDataUrl.startsWith("data:application/pdf;base64,")).toBe(true);

    // Canvas fallback test for small PNG in jsdom (never crashes)
    const pngFile = new File(["pngbytes"], "avatar.png", { type: "image/png" });
    const fallbackUrl = await optimizeUploadedMediaToDataUrl(pngFile, { maxDimension: 512 });
    expect(fallbackUrl.startsWith("data:image/png;base64,")).toBe(true);

    // When Canvas decodes a large image and produces a smaller WebP payload, WebP is chosen
    const origImage = globalThis.Image;
    const mockImage = function () {
      const inst: {
        naturalWidth: number;
        naturalHeight: number;
        onload?: () => void;
        src?: string;
      } = {
        naturalWidth: 2400,
        naturalHeight: 1600,
      };
      Object.defineProperty(inst, "src", {
        set() {
          queueMicrotask(() => inst.onload?.());
        },
      });
      return inst;
    };
    vi.stubGlobal("Image", mockImage);
    const drawImageSpy = vi.fn();
    const createElementSpy = vi.spyOn(document, "createElement").mockImplementation(((
      tag: string
    ) => {
      if (tag === "canvas") {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ drawImage: drawImageSpy }),
          toDataURL: (mime: string) =>
            mime === "image/webp" ? "data:image/webp;base64,UklGRh4=" : "data:image/png;base64,AA==",
        } as unknown as HTMLCanvasElement;
      }
      return origImage ? document.createElement(tag) : ({} as HTMLElement);
    }) as typeof document.createElement);

    const bigPng = new File(["x".repeat(400)], "hall.png", { type: "image/png" });
    const optimized = await optimizeUploadedMediaToDataUrl(bigPng, { maxDimension: 1280 });
    expect(optimized).toBe("data:image/webp;base64,UklGRh4=");
    expect(drawImageSpy).toHaveBeenCalled();
    createElementSpy.mockRestore();
  });

  it("acquires a Postgres pg_advisory_xact_lock inside saveDatabaseToPrisma transactions", async () => {
    resetPrismaRepoBaselineForTest();
    const db = await getDatabase();
    const executeRawCalls: string[] = [];

    const mockTx = {
      $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
        executeRawCalls.push(strings.join(""));
        return 1;
      }),
      tenant: { createMany: vi.fn(), upsert: vi.fn() },
      user: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      branch: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      shift: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      plan: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      seat: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      roomLayout: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      tenantCounter: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      leadRequest: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      student: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      membership: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      payment: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      attendance: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      expense: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      dailyClosing: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      locker: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      waitlistEntry: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      consentRecord: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      seatAssignment: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      pauseRecord: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      activeSession: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      auditLog: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
      idempotencyRecord: { createMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
    };

    const mockPrisma = {
      $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<void>) => {
        await cb(mockTx);
      }),
    };
    setPrismaClientForTest(mockPrisma as never);

    await saveDatabaseToPrisma(db);

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(executeRawCalls.some((sql) => sql.includes("pg_advisory_xact_lock"))).toBe(true);
  });

  it("dispatches large member broadcasts cleanly across chunked concurrent batches", async () => {
    const db = await getDatabase();
    const apexTenant = (db.tenants ?? []).find((t) => t.id === "tenant-apex");
    if (apexTenant) apexTenant.subscriptionPlan = "ENTERPRISE";
    const baseStudent = db.students.find((s) => (s.tenantId || "tenant-apex") === "tenant-apex")!;
    // Seed 14 extra students to exercise chunked CONCURRENCY=10 batching
    for (let i = 1; i <= 14; i++) {
      db.students.push({
        ...baseStudent,
        id: `stu-batch-${i}`,
        studentCode: `APX-9${100 + i}`,
        fullName: `Batch Member ${i}`,
        phone: `9899900${String(i).padStart(3, "0")}`,
        status: "ACTIVE",
      });
    }
    await saveDatabase(db);

    const res = await broadcastPost(
      new Request("http://localhost:3000/api/students/broadcast", {
        method: "POST",
        headers: OWNER_HEADERS,
        body: JSON.stringify({
          filter: "ALL",
          title: "Holiday Schedule",
          message: "Library opens at 7 AM tomorrow.",
          channel: "IN_APP",
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: boolean; sentCount: number };
    expect(json.success).toBe(true);
    expect(json.sentCount).toBeGreaterThanOrEqual(14);
  });
});
