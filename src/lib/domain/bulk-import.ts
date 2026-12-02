import type { Student } from "@/types";

export interface ParsedImportRow {
  row: number;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  email: string;
  kycDocType: string;
  examTarget?: string;
  notes?: string;
}

export interface ImportValidationError {
  row: number;
  fullName: string;
  phone: string;
  reason: string;
}

export interface BulkImportValidationResult {
  totalRows: number;
  validRows: ParsedImportRow[];
  errors: ImportValidationError[];
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseAndValidateStudentCsv(
  csvText: string,
  existingStudents: Student[]
): BulkImportValidationResult {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: 1,
          fullName: "",
          phone: "",
          reason: "CSV must include a header row and at least one student row.",
        },
      ],
    };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxName = headers.findIndex((h) => h === "fullname" || h === "name");
  const idxPhone = headers.findIndex(
    (h) => h === "phone" || h === "mobile" || h === "contact"
  );
  const idxEmail = headers.findIndex((h) => h === "email");
  const idxKyc = headers.findIndex((h) => h === "kyc" || h === "kycdoctype");
  const idxExam = headers.findIndex((h) => h === "exam" || h === "examtarget");
  const idxNotes = headers.findIndex((h) => h === "notes");

  if (idxName === -1 || idxPhone === -1) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          row: 1,
          fullName: "",
          phone: "",
          reason: "CSV header must contain 'fullName' and 'phone' columns.",
        },
      ],
    };
  }

  const existingPhones = new Set(
    existingStudents.map((s) => normalizeIndianPhone(s.phone))
  );
  const batchPhones = new Set<string>();

  const validRows: ParsedImportRow[] = [];
  const errors: ImportValidationError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNum = i + 1;
    const cols = splitCsvLine(lines[i]);
    const fullName = (cols[idxName] ?? "").trim();
    const rawPhone = (cols[idxPhone] ?? "").trim();
    const email = idxEmail >= 0 ? (cols[idxEmail] ?? "").trim() : "";
    const kycDocType =
      idxKyc >= 0 && cols[idxKyc] ? cols[idxKyc].trim() : "Aadhaar Card";
    const examTarget =
      idxExam >= 0 && cols[idxExam] ? cols[idxExam].trim() : undefined;
    const notes =
      idxNotes >= 0 && cols[idxNotes] ? cols[idxNotes].trim() : undefined;

    const normalizedPhone = normalizeIndianPhone(rawPhone);

    if (!fullName || fullName.length < 2) {
      errors.push({
        row: rowNum,
        fullName,
        phone: rawPhone,
        reason: "Full name is required (minimum 2 characters).",
      });
      continue;
    }

    if (!/^[6-9]\d{9}$/.test(normalizedPhone)) {
      errors.push({
        row: rowNum,
        fullName,
        phone: rawPhone,
        reason: "Invalid 10-digit Indian mobile number.",
      });
      continue;
    }

    if (email && !EMAIL_REGEX.test(email)) {
      errors.push({
        row: rowNum,
        fullName,
        phone: rawPhone,
        reason: "Invalid email address format.",
      });
      continue;
    }

    if (existingPhones.has(normalizedPhone)) {
      errors.push({
        row: rowNum,
        fullName,
        phone: rawPhone,
        reason: "Duplicate mobile number already exists in library register.",
      });
      continue;
    }

    if (batchPhones.has(normalizedPhone)) {
      errors.push({
        row: rowNum,
        fullName,
        phone: rawPhone,
        reason: "Duplicate mobile number repeated inside this CSV file.",
      });
      continue;
    }

    batchPhones.add(normalizedPhone);
    validRows.push({
      row: rowNum,
      fullName,
      phone: `+91 ${normalizedPhone.slice(0, 5)} ${normalizedPhone.slice(5)}`,
      normalizedPhone,
      email,
      kycDocType,
      examTarget,
      notes,
    });
  }

  return {
    totalRows: lines.length - 1,
    validRows,
    errors,
  };
}
