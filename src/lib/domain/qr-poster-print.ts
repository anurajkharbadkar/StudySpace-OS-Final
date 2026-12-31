function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type QrPrintFormat = "a4-poster" | "desk-standee" | "compact-sticker";

export const QR_PRINT_FORMAT_OPTIONS: Array<{
  value: QrPrintFormat;
  label: string;
}> = [
  { value: "a4-poster", label: "A4 Poster" },
  { value: "desk-standee", label: "Desk Standee (A5)" },
  { value: "compact-sticker", label: "Compact Sticker" },
];

export interface QrPosterItem {
  title: string;
  description: string;
  qrSvg: string;
  footerLabel: string;
  badgeLabel?: string;
  scanHint?: string;
}

function formatSubtitle(libraryName: string, branchName?: string): string {
  return branchName && branchName !== libraryName
    ? `${libraryName} — ${branchName}`
    : libraryName;
}

const FORMAT_CONFIG: Record<
  QrPrintFormat,
  {
    pageSize: string;
    pageMargin: string;
    cardMaxWidth: string;
    cardPadding: string;
    qrSize: string;
    titleSize: string;
    descSize: string;
    cutGuide: boolean;
  }
> = {
  "a4-poster": {
    pageSize: "A4 portrait",
    pageMargin: "14mm",
    cardMaxWidth: "520px",
    cardPadding: "36px 32px 28px",
    qrSize: "240px",
    titleSize: "26px",
    descSize: "14px",
    cutGuide: false,
  },
  "desk-standee": {
    pageSize: "A5 portrait",
    pageMargin: "10mm",
    cardMaxWidth: "400px",
    cardPadding: "24px 22px 20px",
    qrSize: "184px",
    titleSize: "20px",
    descSize: "13px",
    cutGuide: false,
  },
  "compact-sticker": {
    pageSize: "A5 portrait",
    pageMargin: "10mm",
    cardMaxWidth: "300px",
    cardPadding: "18px 16px 16px",
    qrSize: "148px",
    titleSize: "17px",
    descSize: "12px",
    cutGuide: true,
  },
};

/**
 * Opens a print-ready QR poster window in the selected format (A4 Poster, Desk Standee, or Compact Sticker).
 */
export function openQrPosterPrintWindow(
  params: QrPosterItem & {
    libraryName: string;
    branchName?: string;
    format?: QrPrintFormat;
  }
) {
  if (typeof window === "undefined" || !params.qrSvg) return;
  const printWin = window.open("", "_blank", "width=680,height=840");
  if (!printWin) return;

  const format = params.format || "a4-poster";
  const cfg = FORMAT_CONFIG[format];
  const subtitle = formatSubtitle(params.libraryName, params.branchName);
  const scanHint = params.scanHint || "Point your phone camera to scan";

  printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(params.title)} — ${escapeHtml(params.libraryName)}</title>
    <style>
      @page { size: ${cfg.pageSize}; margin: ${cfg.pageMargin}; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body {
        font-family: Inter, system-ui, -apple-system, sans-serif;
        margin: 0;
        padding: 24px;
        color: #111827;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
      }
      .poster {
        width: 100%;
        max-width: ${cfg.cardMaxWidth};
        margin: 0 auto;
        border: ${cfg.cutGuide ? "1.5px dashed #9ca3af" : "1.5px solid #e5e7eb"};
        border-radius: ${cfg.cutGuide ? "12px" : "20px"};
        overflow: hidden;
        background: #ffffff;
        text-align: center;
      }
      .accent-bar {
        height: 8px;
        background: #00796B;
        width: 100%;
      }
      .inner {
        padding: ${cfg.cardPadding};
      }
      .brand-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-bottom: 10px;
      }
      .brand {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #00796B;
      }
      .badge {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        background: #e6f4f1;
        color: #00796B;
      }
      h1 {
        font-size: ${cfg.titleSize};
        font-weight: 800;
        letter-spacing: -0.02em;
        margin: 0 0 8px;
        color: #0f172a;
      }
      p {
        font-size: ${cfg.descSize};
        color: #4b5563;
        margin: 0 auto 20px;
        line-height: 1.45;
        max-width: 38ch;
      }
      .qr-frame {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: ${cfg.qrSize};
        height: ${cfg.qrSize};
        padding: 14px;
        border: 2px solid #0f172a;
        border-radius: 16px;
        background: #ffffff;
      }
      .qr-frame svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      .scan-hint {
        margin: 14px auto 0;
        display: inline-block;
        padding: 5px 12px;
        border-radius: 999px;
        background: #f3f4f6;
        color: #1f2937;
        font-size: 12px;
        font-weight: 600;
      }
      .footer {
        margin-top: 16px;
        padding-top: 12px;
        border-top: 1px solid #e5e7eb;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        color: #4b5563;
        word-break: break-all;
      }
      @media print {
        body { padding: 0; min-height: auto; }
        .poster { break-inside: avoid; }
      }
    </style>
  </head>
  <body>
    <div class="poster">
      <div class="accent-bar"></div>
      <div class="inner">
        <div class="brand-row">
          <span class="brand">${escapeHtml(subtitle)}</span>
          ${params.badgeLabel ? `<span class="badge">${escapeHtml(params.badgeLabel)}</span>` : ""}
        </div>
        <h1>${escapeHtml(params.title)}</h1>
        <p>${escapeHtml(params.description)}</p>
        <div class="qr-frame">${params.qrSvg}</div>
        <div><span class="scan-hint">${escapeHtml(scanHint)}</span></div>
        <div class="footer">${escapeHtml(params.footerLabel)}</div>
      </div>
    </div>
    <script>window.onload = function(){ window.print(); };</script>
  </body>
</html>`);
  printWin.document.close();
}

/**
 * Opens a single-page A4 print sheet containing all active library QRs in a balanced 2-column grid.
 */
export function openAllQrPostersPrintWindow(params: {
  libraryName: string;
  branchName?: string;
  items: QrPosterItem[];
}) {
  const validItems = params.items.filter((item) => Boolean(item.qrSvg));
  if (typeof window === "undefined" || validItems.length === 0) return;

  const printWin = window.open("", "_blank", "width=820,height=960");
  if (!printWin) return;

  const subtitle = formatSubtitle(params.libraryName, params.branchName);
  const cardsHtml = validItems
    .map(
      (item) => `
      <section class="card">
        <div class="card-head">
          <div class="card-title-row">
            <h2>${escapeHtml(item.title)}</h2>
            ${item.badgeLabel ? `<span class="badge">${escapeHtml(item.badgeLabel)}</span>` : ""}
          </div>
          <p>${escapeHtml(item.description)}</p>
        </div>
        <div class="qr-box">${item.qrSvg}</div>
        <div class="card-foot">
          ${item.scanHint ? `<div class="hint">${escapeHtml(item.scanHint)}</div>` : ""}
          <div class="url">${escapeHtml(item.footerLabel)}</div>
        </div>
      </section>`
    )
    .join("");

  printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>All QR Posters — ${escapeHtml(subtitle)}</title>
    <style>
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body {
        font-family: Inter, system-ui, -apple-system, sans-serif;
        margin: 0;
        padding: 16px;
        color: #111827;
        background: #ffffff;
      }
      .sheet {
        max-width: 760px;
        margin: 0 auto;
      }
      .sheet-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 10px;
        margin-bottom: 12px;
        border-bottom: 2px solid #00796B;
      }
      .sheet-brand {
        font-size: 16px;
        font-weight: 800;
        color: #0f172a;
        letter-spacing: -0.01em;
      }
      .sheet-sub {
        font-size: 11px;
        font-weight: 600;
        color: #00796B;
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .card {
        border: 1px dashed #9ca3af;
        border-radius: 12px;
        padding: 14px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        text-align: center;
        background: #ffffff;
        break-inside: avoid;
      }
      .card-head { width: 100%; }
      .card-title-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 4px;
      }
      .card h2 {
        font-size: 14px;
        font-weight: 700;
        margin: 0;
        color: #0f172a;
      }
      .badge {
        display: inline-block;
        padding: 1px 6px;
        border-radius: 999px;
        font-size: 10px;
        font-weight: 600;
        background: #e6f4f1;
        color: #00796B;
      }
      .card p {
        font-size: 11px;
        color: #4b5563;
        margin: 0 0 10px;
        line-height: 1.35;
      }
      .qr-box {
        width: 148px;
        height: 148px;
        padding: 8px;
        border: 1.5px solid #0f172a;
        border-radius: 10px;
        background: #ffffff;
        margin: 0 auto 10px;
      }
      .qr-box svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      .card-foot { width: 100%; }
      .hint {
        font-size: 10.5px;
        font-weight: 600;
        color: #1f2937;
        margin-bottom: 4px;
      }
      .url {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9.5px;
        color: #4b5563;
        word-break: break-all;
      }
      @media print {
        body { padding: 0; }
        .sheet { max-width: none; }
      }
    </style>
  </head>
  <body>
    <div class="sheet">
      <header class="sheet-header">
        <div>
          <div class="sheet-brand">${escapeHtml(subtitle)}</div>
        </div>
        <div class="sheet-sub">Library QR Posters (${validItems.length})</div>
      </header>
      <div class="grid">${cardsHtml}</div>
    </div>
    <script>window.onload = function(){ window.print(); };</script>
  </body>
</html>`);
  printWin.document.close();
}
