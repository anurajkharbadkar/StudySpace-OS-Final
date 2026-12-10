import { describe, expect, it, beforeEach } from "vitest";
import { buildXlsxBytes } from "@/lib/domain/xlsx-export";
import { TRANSLATIONS, renderTemplate } from "@/lib/i18n/translations";
import { getDatabase, resetDatabase, saveDatabase } from "@/lib/db";
import { GET as reportsGetHandler } from "@/app/api/reports/route";
import { POST as remindersPostHandler } from "@/app/api/reminders/route";

describe("Phase 2: Reports, Monthly P&L, .xlsx Export & Multilingual Opt-Out Reminders", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("RPT-03: builds valid OpenXML .xlsx ZIP binary bytes without external dependencies", () => {
    const bytes = buildXlsxBytes("Payments", [
      ["ReceiptNo", "Amount"],
      ["APX-001", 1500],
    ]);
    // Standard ZIP local file header magic bytes PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    expect(bytes.length).toBeGreaterThan(200);
  });

  it("RPT-02 / ACC-06: /api/reports filters by date range & computes monthlyPnL", async () => {
    const res = await reportsGetHandler(
      new Request("http://localhost:3000/api/reports?from=2026-01-01&to=2026-12-31", {
        headers: { "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      filters: { from: string | null; to: string | null };
      monthlyPnL: Array<{ month: string; collectionsPaise: number; expensesPaise: number; netOperatingPaise: number }>;
    };
    expect(json.success).toBe(true);
    expect(json.filters.from).toBe("2026-01-01");
    expect(Array.isArray(json.monthlyPnL)).toBe(true);
  });

  it("COM-04: /api/reminders skips students who withdrew WhatsApp consent", async () => {
    const db = await getDatabase();
    db.consentRecords = [
      ...(db.consentRecords || []),
      {
        id: "con-optout-1",
        tenantId: "tenant-apex",
        studentId: "stu-optout",
        purpose: "WHATSAPP_SERVICE",
        noticeVersion: "v1.0",
        givenBy: "Student",
        isGuardian: false,
        givenAt: "2026-01-01T00:00:00Z",
        withdrawnAt: "2026-12-01T00:00:00Z",
      },
    ];
    await saveDatabase(db);

    const res = await remindersPostHandler(
      new Request("http://localhost:3000/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-tenant-id": "tenant-apex", "x-user-role": "OWNER" },
        body: JSON.stringify({
          entries: [
            { studentId: "stu-optout", studentName: "Opted Out Student", kind: "DUES", locale: "mr" },
            { studentId: "stu-ok", studentName: "Active Student", kind: "DUES", locale: "hi" },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      count: number;
      skippedOptOutCount: number;
      skippedStudentIds: string[];
    };
    expect(json.success).toBe(true);
    expect(json.count).toBe(1);
    expect(json.skippedOptOutCount).toBe(1);
    expect(json.skippedStudentIds).toContain("stu-optout");
  });

  it("COM-01 / NFR-10: renders EN, MR, and HI templates completely", () => {
    for (const loc of ["en", "mr", "hi"] as const) {
      const dict = TRANSLATIONS[loc];
      expect(dict.whatsapp.overstayAlert.length).toBeGreaterThan(10);
      expect(dict.whatsapp.pauseConfirmed.length).toBeGreaterThan(10);
      expect(dict.whatsapp.receiptShare.length).toBeGreaterThan(10);
      const rendered = renderTemplate(dict.whatsapp.dueReminder, {
        name: "Aarav",
        amount: "₹1,200",
        seat: "S-01",
      });
      expect(rendered).toContain("Aarav");
      expect(rendered).toContain("S-01");
    }
  });
});
