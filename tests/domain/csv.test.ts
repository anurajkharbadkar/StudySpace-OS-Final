import { describe, it, expect } from "vitest";
import {
  escapeCsvField,
  formatCsvRow,
  createCsvStream,
  createCsvResponse,
} from "@/lib/csv";

describe("RFC 4180 Streaming CSV Utility (src/lib/csv.ts)", () => {
  it("escapes commas, internal double quotes, newlines, and null/undefined per RFC 4180", () => {
    expect(escapeCsvField("Apex, Delhi")).toBe('"Apex, Delhi"');
    expect(escapeCsvField('Rahul "Jr"')).toBe('"Rahul ""Jr"""');
    expect(escapeCsvField("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvField("Line 1\r\nLine 2")).toBe('"Line 1\r\nLine 2"');
    expect(escapeCsvField(null)).toBe("");
    expect(escapeCsvField(undefined)).toBe("");
    expect(escapeCsvField(true)).toBe("true");
  });

  it("preserves negative numbers while neutralizing CSV formula injection payloads", () => {
    expect(escapeCsvField(-200)).toBe("-200");
    expect(escapeCsvField("-200.00")).toBe("-200.00");
    expect(escapeCsvField("-50.00")).toBe("-50.00");
    expect(escapeCsvField("+100")).toBe("+100");

    expect(escapeCsvField("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvField("=cmd|'/C calc'!A0")).toBe("'=cmd|'/C calc'!A0");
    expect(escapeCsvField("+SUM(1,2)")).toBe("\"'+SUM(1,2)\"");
    expect(escapeCsvField("-1+1")).toBe("'-1+1");
    expect(escapeCsvField("@SUM(1,1)")).toBe("\"'@SUM(1,1)\"");
    expect(escapeCsvField("\t=1+1")).toBe("'\t=1+1");
  });

  it("streams UTF-8 CSV with CRLF line endings for empty and multi-row iterables", async () => {
    const emptyRes = new Response(createCsvStream(["ReceiptNo", "Amount"], []));
    expect(await emptyRes.text()).toBe("ReceiptNo,Amount\r\n");

    function* generateRows() {
      yield ["APX-2026-001", "आदित्य", "₹1,200.00", -200];
      yield ["APX-2026-002", 'Priya "A"', "Notes, paid\nfull", 1500];
    }

    const res = createCsvResponse(
      "studyspace-payments-2026-10-13.csv",
      ["ReceiptNo", "StudentName", "Notes", "Amount"],
      generateRows()
    );

    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="studyspace-payments-2026-10-13.csv"'
    );
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const text = await res.text();
    expect(text).toBe(
      [
        "ReceiptNo,StudentName,Notes,Amount",
        'APX-2026-001,आदित्य,"₹1,200.00",-200',
        'APX-2026-002,"Priya ""A""","Notes, paid\nfull",1500',
        "",
      ].join("\r\n")
    );
  });

  it("formats rows cleanly", () => {
    expect(formatCsvRow(["a", "b,c", 42])).toBe('a,"b,c",42');
  });
});
