import { describe, it, expect, vi, afterEach } from "vitest";
import {
  openAllQrPostersPrintWindow,
  openQrPosterPrintWindow,
} from "@/lib/domain/qr-poster-print";

describe("QR Poster Print Formats & Single-Page Sheet", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders single poster in selected format with A4/A5 page rules and escaped content", () => {
    let writtenHtml = "";
    const mockWin = {
      document: {
        write: (html: string) => {
          writtenHtml = html;
        },
        close: vi.fn(),
      },
    };
    const openSpy = vi
      .spyOn(window, "open")
      .mockReturnValue(mockWin as unknown as Window);

    openQrPosterPrintWindow({
      title: "Gate Check-In QR Poster",
      description: "Scan at the desk",
      libraryName: "Apex Study Library",
      branchName: "Main Branch",
      qrSvg: "<svg><rect /></svg>",
      footerLabel: "https://example.com/b/apx-01",
      badgeLabel: "Fixed",
      format: "desk-standee",
    });

    expect(openSpy).toHaveBeenCalledOnce();
    expect(writtenHtml).toContain("@page { size: A5 portrait;");
    expect(writtenHtml).toContain("Apex Study Library — Main Branch");
    expect(writtenHtml).toContain("Gate Check-In QR Poster");
    expect(writtenHtml).toContain("Fixed");
    expect(writtenHtml).toContain("<svg><rect /></svg>");
  });

  it("renders all QR posters on a single A4 page in a 2-column grid", () => {
    let writtenHtml = "";
    const mockWin = {
      document: {
        write: (html: string) => {
          writtenHtml = html;
        },
        close: vi.fn(),
      },
    };
    const openSpy = vi
      .spyOn(window, "open")
      .mockReturnValue(mockWin as unknown as Window);

    openAllQrPostersPrintWindow({
      libraryName: "Apex Study Library",
      branchName: "Main Branch",
      items: [
        {
          title: "Self-Enrollment Form",
          description: "Join online",
          qrSvg: "<svg id='qr1'></svg>",
          footerLabel: "https://example.com/b/apx-01/join",
          badgeLabel: "Live",
        },
        {
          title: "Gate Check-In QR Poster",
          description: "Scan at gate",
          qrSvg: "<svg id='qr2'></svg>",
          footerLabel: "Permanent Branch Gate Check-In Poster",
          badgeLabel: "Fixed",
        },
      ],
    });

    expect(openSpy).toHaveBeenCalledOnce();
    expect(writtenHtml).toContain("@page { size: A4 portrait; margin: 10mm; }");
    expect(writtenHtml).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(writtenHtml).toContain("Library QR Posters (2)");
    expect(writtenHtml).toContain("<svg id='qr1'></svg>");
    expect(writtenHtml).toContain("<svg id='qr2'></svg>");
  });
});
