import React from 'react';
import { expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { getDatabase, resetDatabase, saveDatabase } from '@/lib/db';
import type {
  ActiveSession,
  AttendanceRecord,
  AuditLog,
  PaymentMethod,
  PaymentTransaction,
  Shift,
  Student,
  StudySpaceDatabase,
  UserRole,
} from '@/types';

// ============================================================================
// Sprint 2 Opaque-Box Contract Types (derived from PROJECT.md & MASTER_PLAN.md)
// ============================================================================

export type OverstayStatus = 'ON_TIME' | 'GRACE_PERIOD' | 'OVERSTAY' | 'CRITICAL_OVERSTAY';

export interface OverstayCalculationParams {
  checkInDate: string;
  checkInTime: string;
  shift: Pick<Shift, 'startTime' | 'endTime'> & { crossesMidnight?: boolean };
  now?: Date;
}

export interface OverstayCalculationResult {
  status: OverstayStatus;
  overstayMinutes: number;
  scheduledEndIso: string;
  elapsedMinutes: number;
  isOverstaying: boolean;
}

export interface OverstayModule {
  calculateSessionOverstay: (params: OverstayCalculationParams) => OverstayCalculationResult;
}

export interface QrTokenIssueResult {
  token: string;
  tenantId: string;
  windowIndex: number;
  expiresInSeconds: number;
  windowSeconds: number;
}

export interface QrTokenVerifyResult {
  valid: boolean;
  reason?: 'MALFORMED' | 'TENANT_MISMATCH' | 'EXPIRED' | 'FUTURE_WINDOW' | 'INVALID_SIGNATURE';
  windowUsed?: number;
}

export interface QrTokenModule {
  QR_WINDOW_SECONDS: number;
  generateQrToken: (tenantId: string, nowMs?: number, secret?: string) => QrTokenIssueResult;
  verifyQrToken: (
    token: string,
    expectedTenantId: string,
    nowMs?: number,
    secret?: string
  ) => QrTokenVerifyResult;
}

export interface CashDenominations {
  d500: number;
  d200: number;
  d100: number;
  d50: number;
  d20: number;
  d10: number;
}

export interface SystemCashBreakdown {
  cashAdmissionsPaise: number;
  cashDuesPaise: number;
  cashRefundsPaise: number;
  systemCashPaise: number;
}

export interface DailyClosingEngineModule {
  calculateDenominationsTotalPaise: (denominations: CashDenominations) => number;
  computeSystemCashBreakdownPaise: (
    payments: PaymentTransaction[],
    tenantId: string,
    date: string
  ) => SystemCashBreakdown;
}

export type CsvCellValue = string | number | boolean | null | undefined;

export interface CsvModule {
  createCsvStream: (
    headers: string[],
    rows: Iterable<CsvCellValue[]>
  ) => ReadableStream<Uint8Array>;
}

export interface ReceiptWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName: string;
  receiptNo: string;
  seatCode: string;
  floor?: number | string;
  shiftName: string;
  shiftWindow?: string;
  amountPaise: number;
  balanceDuePaise: number;
  validUntil: string;
  wifiSsid?: string;
  wifiPassword?: string;
}

export interface DuesReminderWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName: string;
  shiftName: string;
  expiryDate: string;
  daysRemaining?: number;
  seatCode: string;
  balanceDuePaise: number;
  upiId?: string;
}

export interface OverstayAlertWhatsAppParams {
  phone: string;
  studentName: string;
  libraryName: string;
  shiftName: string;
  scheduledEndTime: string;
  seatCode: string;
  overstayMinutes: number;
}

export interface WhatsAppModule {
  normalizeWhatsAppPhone: (phone: string) => string | null;
  buildReceiptWhatsAppLink: (params: ReceiptWhatsAppParams) => string | null;
  buildDuesReminderWhatsAppLink: (params: DuesReminderWhatsAppParams) => string | null;
  buildOverstayAlertWhatsAppLink: (params: OverstayAlertWhatsAppParams) => string | null;
}

export type RouteHandler = (request: Request) => Promise<Response>;

export interface RouteModule {
  GET?: RouteHandler;
  POST?: RouteHandler;
}

export interface QrTerminalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export interface QrTerminalModalModule {
  QrTerminalModal?: React.ComponentType<QrTerminalModalProps>;
  default?: React.ComponentType<QrTerminalModalProps>;
}

// ============================================================================
// Runtime Contract Module Loaders (compile-safe during parallel M1-M3B)
// ============================================================================

async function loadContractModule<T>(specifier: string, description: string): Promise<T> {
  try {
    return await vi.importActual<T>(specifier);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Missing Sprint 2 module "${specifier}" (${description}): ${reason}`);
  }
}

export function loadOverstayEngine(): Promise<OverstayModule> {
  return loadContractModule<OverstayModule>('@/lib/domain/overstay', 'Epic 2.1 Overstay Engine');
}

export function loadQrTokenEngine(): Promise<QrTokenModule> {
  return loadContractModule<QrTokenModule>('@/lib/domain/qr-token', 'Epic 2.2 QR Token Engine');
}

export function loadDailyClosingEngine(): Promise<DailyClosingEngineModule> {
  return loadContractModule<DailyClosingEngineModule>(
    '@/lib/domain/daily-closing',
    'Epic 2.3 Daily Closing Engine'
  );
}

export function loadCsvUtility(): Promise<CsvModule> {
  return loadContractModule<CsvModule>('@/lib/csv', 'Epic 2.4 CSV Utility');
}

export function loadWhatsAppUtility(): Promise<WhatsAppModule> {
  return loadContractModule<WhatsAppModule>('@/lib/whatsapp', 'Epic 2.5 WhatsApp Utility');
}

export function loadAttendanceRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/attendance/route',
    'Epic 2.1 GET /api/attendance'
  );
}

export function loadQrTokenRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/attendance/qr-token/route',
    'Epic 2.2 GET /api/attendance/qr-token'
  );
}

export function loadQrScanRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/attendance/qr-scan/route',
    'Epic 2.2 POST /api/attendance/qr-scan'
  );
}

export function loadDailyClosingRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/daily-closing/route',
    'Epic 2.3 GET/POST /api/daily-closing'
  );
}

export function loadPaymentsExportRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/reports/payments/export/route',
    'Epic 2.4 GET /api/reports/payments/export'
  );
}

export function loadAttendanceExportRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/reports/attendance/export/route',
    'Epic 2.4 GET /api/reports/attendance/export'
  );
}

export function loadStudentsExportRoute(): Promise<RouteModule> {
  return loadContractModule<RouteModule>(
    '@/app/api/reports/students/export/route',
    'Epic 2.4 GET /api/reports/students/export'
  );
}

export async function loadQrTerminalModal(): Promise<React.ComponentType<QrTerminalModalProps>> {
  const mod = await loadContractModule<QrTerminalModalModule>(
    '@/components/attendance/QrTerminalModal',
    'Epic 2.2 Front-Desk QR Terminal Modal'
  );
  const Component = mod.QrTerminalModal ?? mod.default;
  if (!Component) {
    throw new Error('QrTerminalModal export not found in @/components/attendance/QrTerminalModal');
  }
  return Component;
}

// ============================================================================
// E2E Fetch Bridge for jsdom UI Tests -> Real Next.js Route Handlers
// ============================================================================

export function installSprint2FetchBridge(): () => void {
  const previousFetch = global.fetch;

  global.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const urlPath = rawUrl.startsWith('http://localhost:3000')
      ? rawUrl.replace('http://localhost:3000', '')
      : rawUrl;
    const basePath = urlPath.split('?')[0];
    const method = (init?.method || 'GET').toUpperCase();

    if (basePath.startsWith('/api/')) {
      const fullUrl = `http://localhost:3000${urlPath}`;
      const request = new Request(fullUrl, init);

      if (basePath === '/api/attendance' && method === 'GET') {
        const mod = await loadContractModule<RouteModule>(
          '@/app/api/attendance/route',
          'GET /api/attendance'
        );
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/attendance/qr-token' && method === 'GET') {
        const mod = await loadQrTokenRoute();
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/attendance/qr-scan' && method === 'POST') {
        const mod = await loadQrScanRoute();
        if (mod.POST) return mod.POST(request);
      }
      if (basePath === '/api/daily-closing') {
        const mod = await loadDailyClosingRoute();
        if (method === 'GET' && mod.GET) return mod.GET(request);
        if (method === 'POST' && mod.POST) return mod.POST(request);
      }
      if (basePath === '/api/reports/payments/export' && method === 'GET') {
        const mod = await loadPaymentsExportRoute();
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/reports/attendance/export' && method === 'GET') {
        const mod = await loadAttendanceExportRoute();
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/reports/students/export' && method === 'GET') {
        const mod = await loadStudentsExportRoute();
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/reports' && method === 'GET') {
        const mod = await loadContractModule<RouteModule>(
          '@/app/api/reports/route',
          'GET /api/reports'
        );
        if (mod.GET) return mod.GET(request);
      }
      if (basePath === '/api/expenses') {
        const mod = await loadContractModule<RouteModule>(
          '@/app/api/expenses/route',
          '/api/expenses'
        );
        if (method === 'GET' && mod.GET) return mod.GET(request);
        if (method === 'POST' && mod.POST) return mod.POST(request);
      }
    }

    return previousFetch(input, init);
  };

  return () => {
    global.fetch = previousFetch;
  };
}

// ============================================================================
// HTTP, Stream, CSV & Enterprise Compliance Utilities
// ============================================================================

export function buildHeaders(options?: {
  tenantId?: string;
  role?: string;
  userId?: string;
  userName?: string;
  idempotencyKey?: string;
  contentType?: string;
}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (options?.contentType !== undefined) {
    headers['Content-Type'] = options.contentType;
  } else {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.tenantId) headers['x-tenant-id'] = options.tenantId;
  if (options?.role) headers['x-user-role'] = options.role;
  if (options?.userId) headers['x-user-id'] = options.userId;
  if (options?.userName) headers['x-user-name'] = options.userName;
  if (options?.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  return headers;
}

export async function readStreamText(response: Response): Promise<string> {
  if (!response.body) {
    throw new Error('Expected Response.body to be a ReadableStream, got null');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let output = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    output += decoder.decode(chunk.value, { stream: true });
  }
  output += decoder.decode();
  return output;
}

export async function readReadableStream(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let output = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    output += decoder.decode(chunk.value, { stream: true });
  }
  output += decoder.decode();
  return output;
}

export function parseRfc4180Csv(csvText: string): string[][] {
  const normalized = csvText.endsWith('\r\n') ? csvText.slice(0, -2) : csvText;
  if (normalized.length === 0) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField);
  rows.push(currentRow);
  return rows;
}

// Strict Enterprise Standards §2.1: Zero emojis & zero decorative unicode glyphs
const FORBIDDEN_EMOJI_OR_GLYPH_REGEX =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}•·✓⚠️✕→↔]/u;

export function findForbiddenEmojiOrGlyph(text: string): string | null {
  const match = FORBIDDEN_EMOJI_OR_GLYPH_REGEX.exec(text);
  return match ? match[0] : null;
}

export function assertZeroEmojisAndGlyphs(text: string, label: string): void {
  const found = findForbiddenEmojiOrGlyph(text);
  if (found !== null) {
    throw new Error(
      `Enterprise Standard violation in ${label}: found forbidden emoji/glyph "${found}" (codePoint U+${found.codePointAt(0)?.toString(16).toUpperCase()}) in "${text.slice(0, 120)}"`
    );
  }
}

export function decodeWhatsAppText(url: string): string {
  const parsed = new URL(url);
  const rawText = parsed.searchParams.get('text');
  if (rawText === null) {
    throw new Error(`WhatsApp URL missing "text" query parameter: ${url}`);
  }
  return rawText;
}

// ============================================================================
// Database Seeding & React Rendering Helpers
// ============================================================================

export function todayIsoDateIst(): string {
  const now = new Date();
  const istOffsetMs = 330 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffsetMs);
  return istDate.toISOString().slice(0, 10);
}

export function offsetIstDate(daysDelta: number): string {
  const now = new Date();
  const istOffsetMs = 330 * 60 * 1000;
  const target = new Date(now.getTime() + istOffsetMs + daysDelta * 86_400_000);
  return target.toISOString().slice(0, 10);
}

export function formatTime12hFromDate(date: Date): string {
  const hours24 = date.getHours();
  const mins = date.getMinutes();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')} ${period}`;
}

export async function resetAndGetDb(): Promise<StudySpaceDatabase> {
  await resetDatabase();
  return getDatabase();
}

export interface SeedStudentOptions {
  id: string;
  tenantId?: string;
  studentCode: string;
  fullName: string;
  phone: string;
  status?: Student['status'];
  membershipStatus?: 'ACTIVE' | 'EXPIRING' | 'OVERDUE' | 'PAUSED';
  shiftId?: string;
  shiftName?: string;
  seatId?: string;
  seatCode?: string;
  startDate?: string;
  endDate?: string;
  feePaise?: number;
  paidAmountPaise?: number;
  balanceDuePaise?: number;
  depositPaise?: number;
}

export function createSeedStudent(opts: SeedStudentOptions): Student {
  const feePaise = opts.feePaise ?? 120000;
  const paidAmountPaise = opts.paidAmountPaise ?? feePaise;
  const balanceDuePaise = opts.balanceDuePaise ?? Math.max(0, feePaise - paidAmountPaise);
  const depositPaise = opts.depositPaise ?? 0;

  return {
    id: opts.id,
    tenantId: opts.tenantId ?? 'tenant-apex',
    studentCode: opts.studentCode,
    fullName: opts.fullName,
    phone: opts.phone,
    email: `${opts.id}@example.com`,
    status: opts.status ?? 'ACTIVE',
    joinDate: opts.startDate ?? offsetIstDate(-10),
    deposit: Math.round(depositPaise / 100),
    depositPaise,
    kycDocType: 'Aadhaar Card (XXXX-8899)',
    emergencyContact: '+91 98111 00099 (Guardian)',
    activeMembership: {
      id: `mem-${opts.id}`,
      planId: 'plan-monthly',
      planName: 'Monthly Pass',
      shiftId: opts.shiftId ?? 'shift-morning',
      shiftName: opts.shiftName ?? 'Morning Shift',
      seatId: opts.seatId ?? 'seat-30',
      seatCode: opts.seatCode ?? 'S-030',
      startDate: opts.startDate ?? offsetIstDate(-10),
      endDate: opts.endDate ?? offsetIstDate(20),
      fee: Math.round(feePaise / 100),
      feePaise,
      paidAmount: Math.round(paidAmountPaise / 100),
      paidAmountPaise,
      balanceDue: Math.round(balanceDuePaise / 100),
      balanceDuePaise,
      status: opts.membershipStatus ?? 'ACTIVE',
      studentId: opts.id,
      studentName: opts.fullName,
    },
  };
}

export async function seedDatabaseState(mutator: (db: StudySpaceDatabase) => void): Promise<StudySpaceDatabase> {
  const db = await getDatabase();
  mutator(db);
  await saveDatabase(db);
  return getDatabase();
}

export function createPaymentRecord(params: {
  id: string;
  tenantId?: string;
  receiptNo: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  amountPaise: number;
  balanceRemainingPaise?: number;
  method: PaymentMethod;
  date: string;
  planName?: string;
  seatCode?: string;
  notes?: string;
  transactionType?: 'ADMISSION' | 'DUES' | 'RENEWAL' | 'REFUND';
  originalPaymentId?: string;
}): PaymentTransaction & {
  transactionType?: 'ADMISSION' | 'DUES' | 'RENEWAL' | 'REFUND';
  originalPaymentId?: string;
} {
  const balanceRemainingPaise = params.balanceRemainingPaise ?? 0;
  return {
    id: params.id,
    tenantId: params.tenantId ?? 'tenant-apex',
    receiptNo: params.receiptNo,
    studentId: params.studentId,
    studentName: params.studentName,
    studentPhone: params.studentPhone,
    amount: Math.round(params.amountPaise / 100),
    amountPaise: params.amountPaise,
    balanceRemaining: Math.round(balanceRemainingPaise / 100),
    balanceRemainingPaise,
    method: params.method,
    date: params.date,
    planName: params.planName ?? 'Monthly Pass',
    seatCode: params.seatCode ?? 'S-030',
    notes: params.notes,
    transactionType: params.transactionType,
    originalPaymentId: params.originalPaymentId,
  };
}

export function findAuditLogs(
  db: StudySpaceDatabase,
  predicate: (log: AuditLog) => boolean
): AuditLog[] {
  return (db.auditLogs || []).filter(predicate);
}

export interface ExtendedAuditLog extends AuditLog {
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  reason?: string;
}

export function createActiveSession(params: {
  studentId: string;
  studentName: string;
  seatCode: string;
  shiftName: string;
  checkInTime: string;
  date: string;
  tenantId?: string;
  shiftId?: string;
}): ActiveSession & { tenantId?: string; shiftId?: string } {
  return {
    studentId: params.studentId,
    studentName: params.studentName,
    seatCode: params.seatCode,
    shiftName: params.shiftName,
    checkInTime: params.checkInTime,
    date: params.date,
    tenantId: params.tenantId ?? 'tenant-apex',
    shiftId: params.shiftId,
  };
}

export function createAttendanceRecord(params: {
  id: string;
  tenantId?: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  seatCode: string;
  shiftId: string;
  shiftName: string;
  type: 'CHECK_IN' | 'CHECK_OUT';
  timestamp: string;
  date: string;
}): AttendanceRecord {
  return {
    id: params.id,
    tenantId: params.tenantId ?? 'tenant-apex',
    studentId: params.studentId,
    studentName: params.studentName,
    studentPhone: params.studentPhone,
    seatCode: params.seatCode,
    shiftId: params.shiftId,
    shiftName: params.shiftName,
    type: params.type,
    timestamp: params.timestamp,
    date: params.date,
  };
}

// Helper component to set initial tenant/role inside StudySpaceProvider for UI tests
function SecurityContextConfigurator({
  tenantId,
  role,
}: {
  tenantId?: string;
  role?: UserRole;
}): React.ReactElement | null {
  const { setCurrentTenantId, setCurrentRole } = useStudySpace();
  React.useEffect(() => {
    if (tenantId) setCurrentTenantId(tenantId);
    if (role) setCurrentRole(role);
  }, [tenantId, role, setCurrentTenantId, setCurrentRole]);
  return null;
}

export async function renderWithStudySpaceProvider(
  ui: React.ReactElement,
  options?: { tenantId?: string; role?: UserRole }
): Promise<ReturnType<typeof render>> {
  const view = render(
    React.createElement(
      StudySpaceProvider,
      null,
      options?.tenantId || options?.role
        ? React.createElement(SecurityContextConfigurator, {
            tenantId: options.tenantId,
            role: options.role,
          })
        : null,
      ui
    )
  );

  // Allow initial /api/data hydration microtasks to settle
  await waitFor(() => {
    expect(view.container).toBeTruthy();
  });

  return view;
}
