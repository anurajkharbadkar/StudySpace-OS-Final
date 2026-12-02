export type CsvCellValue = string | number | boolean | null | undefined;

export interface CsvFormatOptions {
  neutralizeFormulas?: boolean;
}

/**
 * Neutralizes spreadsheet formula injection payloads (`=`, `+`, `-`, `@`, tab, CR)
 * while preserving plain numeric values (including negative currency such as `-200` or `-200.00`).
 */
export function sanitizeCsvFormula(raw: string, wasNumber: boolean): string {
  if (wasNumber) {
    return raw;
  }

  if (/^[+-]?\d+(\.\d+)?$/.test(raw)) {
    return raw;
  }

  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }

  return raw;
}

/**
 * Escapes a single CSV field according to RFC 4180 (quotes fields containing
 * commas, double quotes, CR, or LF, doubling internal double quotes).
 */
export function escapeCsvField(
  value: CsvCellValue,
  options: CsvFormatOptions = {}
): string {
  if (value === null || value === undefined) {
    return "";
  }

  const wasNumber = typeof value === "number";
  let str = String(value);

  if (options.neutralizeFormulas !== false) {
    str = sanitizeCsvFormula(str, wasNumber);
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function formatCsvRow(
  cells: readonly CsvCellValue[],
  options: CsvFormatOptions = {}
): string {
  return cells.map((cell) => escapeCsvField(cell, options)).join(",");
}

/**
 * Streams an RFC 4180 UTF-8 CSV document with CRLF (`\r\n`) row endings.
 */
export function createCsvStream(
  headers: readonly string[],
  rows: Iterable<readonly CsvCellValue[]> | AsyncIterable<readonly CsvCellValue[]>,
  options: CsvFormatOptions = {}
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(encoder.encode(`${formatCsvRow(headers, options)}\r\n`));

        for await (const row of rows) {
          controller.enqueue(encoder.encode(`${formatCsvRow(row, options)}\r\n`));
        }

        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

/**
 * Creates a streaming `Response` configured for RFC 4180 CSV file download.
 */
export function createCsvResponse(
  filename: string,
  headers: readonly string[],
  rows: Iterable<readonly CsvCellValue[]> | AsyncIterable<readonly CsvCellValue[]>,
  options: CsvFormatOptions = {}
): Response {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_") || "export.csv";

  return new Response(createCsvStream(headers, rows, options), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Cache-Control": "no-store",
    },
  });
}
