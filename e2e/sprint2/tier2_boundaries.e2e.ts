import React from 'react';
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { getDatabase, resetDatabase } from '@/lib/db';
import AttendanceTerminalPage from '@/app/attendance/page';
import PaymentsPage from '@/app/payments/page';
import StudentsDirectoryPage from '@/app/students/page';
import { ReceiptModal } from '@/components/ui/ReceiptModal';
import {
  assertZeroEmojisAndGlyphs,
  buildHeaders,
  createActiveSession,
  createAttendanceRecord,
  createPaymentRecord,
  createSeedStudent,
  decodeWhatsAppText,
  installSprint2FetchBridge,
  loadAttendanceExportRoute,
  loadCsvUtility,
  loadDailyClosingEngine,
  loadDailyClosingRoute,
  loadOverstayEngine,
  loadPaymentsExportRoute,
  loadQrScanRoute,
  loadQrTerminalModal,
  loadQrTokenEngine,
  loadQrTokenRoute,
  loadStudentsExportRoute,
  loadWhatsAppUtility,
  offsetIstDate,
  parseRfc4180Csv,
  readReadableStream,
  readStreamText,
  renderWithStudySpaceProvider,
  seedDatabaseState,
  todayIsoDateIst,
} from './helpers';

describe('Tier 2: Sprint 2 Boundaries, Corner Cases & Negative Tests (F1-F10)', () => {
  let restoreFetch: (() => void) | null = null;

  beforeEach(async () => {
    localStorage.clear();
    await resetDatabase();
    restoreFetch = installSprint2FetchBridge();
  });

  afterEach(() => {
    cleanup();
    if (restoreFetch) {
      restoreFetch();
      restoreFetch = null;
    }
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  // =========================================================================
  // F1 Boundaries: Overstay Exact Minutes & Post-Midnight & Invalid Inputs
  // =========================================================================
  describe('F1 Boundaries: Shift Overstay Engine', () => {
    it('F1.B1 exact 0 minutes delta classifies as ON_TIME', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const res = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00 AM',
        shift: { startTime: '06:00 AM', endTime: '02:00 PM' },
        now: new Date('2026-10-13T14:00:00+05:30'),
      });
      expect(res.status).toBe('ON_TIME');
      expect(res.overstayMinutes).toBe(0);
      expect(res.isOverstaying).toBe(false);
    });

    it('F1.B2 exact 1 minute delta classifies as GRACE_PERIOD', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const res = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00 AM',
        shift: { startTime: '06:00 AM', endTime: '02:00 PM' },
        now: new Date('2026-10-13T14:01:00+05:30'),
      });
      expect(res.status).toBe('GRACE_PERIOD');
      expect(res.overstayMinutes).toBe(1);
      expect(res.isOverstaying).toBe(false);
    });

    it('F1.B3 exact boundary 15m -> GRACE_PERIOD, 16m -> OVERSTAY', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const at15 = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00',
        shift: { startTime: '06:00', endTime: '14:00' },
        now: new Date('2026-10-13T14:15:00+05:30'),
      });
      expect(at15.status).toBe('GRACE_PERIOD');
      expect(at15.isOverstaying).toBe(false);

      const at16 = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00',
        shift: { startTime: '06:00', endTime: '14:00' },
        now: new Date('2026-10-13T14:16:00+05:30'),
      });
      expect(at16.status).toBe('OVERSTAY');
      expect(at16.isOverstaying).toBe(true);
    });

    it('F1.B4 exact boundary 45m -> OVERSTAY, 46m -> CRITICAL_OVERSTAY', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const at45 = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00',
        shift: { startTime: '06:00', endTime: '14:00' },
        now: new Date('2026-10-13T14:45:00+05:30'),
      });
      expect(at45.status).toBe('OVERSTAY');
      expect(at45.isOverstaying).toBe(true);

      const at46 = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:00',
        shift: { startTime: '06:00', endTime: '14:00' },
        now: new Date('2026-10-13T14:46:00+05:30'),
      });
      expect(at46.status).toBe('CRITICAL_OVERSTAY');
      expect(at46.isOverstaying).toBe(true);
    });

    it('F1.B5 post-midnight check-in at 01:15 AM on Night Owl schedules end on same calendar day', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const res = calculateSessionOverstay({
        checkInDate: '2026-10-14',
        checkInTime: '01:15 AM',
        shift: { startTime: '22:00', endTime: '06:00', crossesMidnight: true },
        now: new Date('2026-10-14T06:50:00+05:30'),
      });
      expect(res.status).toBe('CRITICAL_OVERSTAY');
      expect(res.overstayMinutes).toBe(50);
    });

    it('F1.B6 malformed timestamp or invalid shift time fails safely without NaN', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      expect(() =>
        calculateSessionOverstay({
          checkInDate: 'invalid-date',
          checkInTime: '99:99',
          shift: { startTime: 'bad', endTime: 'time' },
          now: new Date('2026-10-13T14:00:00+05:30'),
        })
      ).toThrow();
    });
  });

  // =========================================================================
  // F2 Boundaries: Attendance Terminal UI
  // =========================================================================
  describe('F2 Boundaries: Attendance Terminal UI', () => {
    it('F2.B1 zero active sessions renders empty state cleanly', async () => {
      await seedDatabaseState((db) => {
        db.activeSessions = [];
        db.attendance = [];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      await waitFor(() => {
        expect(screen.getByText(/No students currently/i)).toBeTruthy();
      });
    });

    it('F2.B2 zero overstaying students shows Overstaying (0) and empty CTA when toggled', async () => {
      const futureDate = offsetIstDate(2);
      await seedDatabaseState((db) => {
        db.attendance = [
          createAttendanceRecord({
            id: 'att-f2b2',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '+91 98765 43210',
            seatCode: 'S-012',
            shiftId: 'shift-morning',
            shiftName: 'Morning Shift',
            type: 'CHECK_IN',
            timestamp: '08:00 AM',
            date: futureDate,
          }),
        ];
        db.activeSessions = [
          createActiveSession({
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            seatCode: 'S-012',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '08:00 AM',
            date: futureDate,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));
      const chip = await waitFor(() =>
        screen.getByRole('button', { name: /Overstaying\s*\(0\)/i })
      );
      fireEvent.click(chip);

      await waitFor(() => {
        expect(screen.queryByText(/Arjun Kumar/i)).toBeNull();
      });
    });

    it('F2.B3 single-character search does not open match card prematurely', async () => {
      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));
      const input = await waitFor(() =>
        screen.getByPlaceholderText(/Search student by name/i)
      );
      fireEvent.change(input, { target: { value: 'A' } });

      expect(screen.queryByRole('button', { name: /^CHECK IN$/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /^CHECK OUT NOW$/i })).toBeNull();
    });

    it('F2.B4 seat S-040 stays on Floor 1 while S-041 maps strictly to Floor 2', async () => {
      const futureDate = offsetIstDate(2);
      await seedDatabaseState((db) => {
        db.students.push(
          createSeedStudent({
            id: 'stu-s40',
            studentCode: 'APX-1940',
            fullName: 'SeatForty Member',
            phone: '+91 98000 00040',
            seatId: 'seat-40',
            seatCode: 'S-040',
          }),
          createSeedStudent({
            id: 'stu-s41',
            studentCode: 'APX-1941',
            fullName: 'SeatFortyOne Member',
            phone: '+91 98000 00041',
            seatId: 'seat-41',
            seatCode: 'S-041',
          })
        );
        db.activeSessions = [
          createActiveSession({
            studentId: 'stu-s40',
            studentName: 'SeatForty Member',
            seatCode: 'S-040',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '08:00 AM',
            date: futureDate,
          }),
          createActiveSession({
            studentId: 'stu-s41',
            studentName: 'SeatFortyOne Member',
            seatCode: 'S-041',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '08:00 AM',
            date: futureDate,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      const f1Btn = await waitFor(() => screen.getByRole('button', { name: /^Floor 1$/i }));
      fireEvent.click(f1Btn);
      await waitFor(() => {
        expect(screen.getByText(/SeatForty Member/i)).toBeTruthy();
        expect(screen.queryByText(/SeatFortyOne Member/i)).toBeNull();
      });

      const f2Btn = screen.getByRole('button', { name: /^Floor 2$/i });
      fireEvent.click(f2Btn);
      await waitFor(() => {
        expect(screen.getByText(/SeatFortyOne Member/i)).toBeTruthy();
        expect(screen.queryByText(/SeatForty Member/i)).toBeNull();
      });
    });

    it('F2.B5 handles attendance API failure gracefully without crashing UI', async () => {
      const prevFetch = global.fetch;
      global.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/attendance') && (!init?.method || init.method === 'GET')) {
          return Promise.resolve(
            new Response(JSON.stringify({ success: false, error: 'Attendance service offline' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            })
          );
        }
        return prevFetch(input, init);
      }) as typeof fetch;

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));
      await waitFor(() => {
        expect(document.body.textContent).toMatch(/Attendance Terminal/i);
      });
    });
  });

  // =========================================================================
  // F3 Boundaries: QR Token & QR Scan Validation
  // =========================================================================
  describe('F3 Boundaries: QR Token & Scan Validation', () => {
    it('F3.B1 rejects expired QR token from window W - 2', async () => {
      const { generateQrToken, verifyQrToken } = await loadQrTokenEngine();
      const baseMs = 1_760_000_005_000;
      const issued = generateQrToken('tenant-apex', baseMs);
      const res = verifyQrToken(issued.token, 'tenant-apex', baseMs + 30_000);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('EXPIRED');
    });

    it('F3.B2 rejects future QR token from window W + 1', async () => {
      const { generateQrToken, verifyQrToken } = await loadQrTokenEngine();
      const baseMs = 1_760_000_030_000;
      const futureIssued = generateQrToken('tenant-apex', baseMs + 15_000);
      const res = verifyQrToken(futureIssued.token, 'tenant-apex', baseMs);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('FUTURE_WINDOW');
    });

    it('F3.B3 rejects tampered or truncated HMAC signature safely without throwing', async () => {
      const { generateQrToken, verifyQrToken } = await loadQrTokenEngine();
      const nowMs = 1_760_000_005_000;
      const issued = generateQrToken('tenant-apex', nowMs);
      const parts = issued.token.split(':');
      const flippedChar = parts[2][0] === 'a' ? 'b' : 'a';
      const tampered = `${parts[0]}:${parts[1]}:${flippedChar}${parts[2].slice(1)}`;

      const res1 = verifyQrToken(tampered, 'tenant-apex', nowMs);
      expect(res1.valid).toBe(false);
      expect(res1.reason).toBe('INVALID_SIGNATURE');

      const truncated = `${parts[0]}:${parts[1]}:deadbeef`;
      const res2 = verifyQrToken(truncated, 'tenant-apex', nowMs);
      expect(res2.valid).toBe(false);
    });

    it('F3.B4 rejects malformed token strings with MALFORMED / 400 Bad Request', async () => {
      const { verifyQrToken } = await loadQrTokenEngine();
      const { POST } = await loadQrScanRoute();

      for (const bad of ['', 'abc', 'tenant-apex:notanumber:abcdef']) {
        const verified = verifyQrToken(bad, 'tenant-apex');
        expect(verified.valid).toBe(false);

        const res = await POST!(
          new Request('http://localhost:3000/api/attendance/qr-scan', {
            method: 'POST',
            headers: buildHeaders({ tenantId: 'tenant-apex' }),
            body: JSON.stringify({ token: bad, studentId: 'stu-1' }),
          })
        );
        expect(res.status).toBe(400);
      }
    });

    it('F3.B5 rejects duplicate CHECK_IN via QR scan with 409 Conflict', async () => {
      const { GET } = await loadQrTokenRoute();
      const { POST } = await loadQrScanRoute();

      const tokenRes = await GET!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      // stu-1 is already checked in on initial seed
      const res = await POST!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
          body: JSON.stringify({ token, studentId: 'stu-1', action: 'CHECK_IN' }),
        })
      );
      expect(res.status).toBe(409);
    });

    it('F3.B6 rejects PAUSED, INACTIVE, and expired memberships with 400 Bad Request', async () => {
      const { GET } = await loadQrTokenRoute();
      const { POST } = await loadQrScanRoute();

      await seedDatabaseState((db) => {
        const paused = createSeedStudent({
          id: 'stu-paused',
          studentCode: 'APX-8001',
          fullName: 'Paused Student',
          phone: '+91 98000 80001',
          membershipStatus: 'PAUSED',
          endDate: offsetIstDate(10),
        });
        const expired = createSeedStudent({
          id: 'stu-expired',
          studentCode: 'APX-8002',
          fullName: 'Expired Student',
          phone: '+91 98000 80002',
          status: 'OVERDUE',
          membershipStatus: 'ACTIVE',
          endDate: offsetIstDate(-3),
        });
        const inactive = createSeedStudent({
          id: 'stu-inactive',
          studentCode: 'APX-8003',
          fullName: 'Inactive Student',
          phone: '+91 98000 80003',
          status: 'INACTIVE',
          membershipStatus: 'ACTIVE',
          endDate: offsetIstDate(10),
        });
        db.students.push(paused, expired, inactive);
      });

      const tokenRes = await GET!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      for (const sid of ['stu-paused', 'stu-expired', 'stu-inactive']) {
        const res = await POST!(
          new Request('http://localhost:3000/api/attendance/qr-scan', {
            method: 'POST',
            headers: buildHeaders({ tenantId: 'tenant-apex' }),
            body: JSON.stringify({ token, studentId: sid, action: 'CHECK_IN' }),
          })
        );
        expect(res.status).toBe(400);
      }
    });
  });

  // =========================================================================
  // F4 Boundaries: QrTerminalModal
  // =========================================================================
  describe('F4 Boundaries: QrTerminalModal', () => {
    it('F4.B1 renders nothing when isOpen is false', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      const { container } = await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: false, onClose: vi.fn() })
      );
      expect(container.querySelector('[role="dialog"], svg')).toBeNull();
    });

    it('F4.B2 token fetch error displays retryable inline error state', async () => {
      const prevFetch = global.fetch;
      global.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/attendance/qr-token')) {
          return Promise.resolve(
            new Response(JSON.stringify({ success: false, error: 'Token engine unavailable' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            })
          );
        }
        return prevFetch(input, init);
      }) as typeof fetch;

      const QrTerminalModal = await loadQrTerminalModal();
      await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
      );

      await waitFor(() => {
        expect(screen.getByText(/unavailable|error|failed/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: /Retry/i })).toBeTruthy();
      });
    });

    it('F4.B3 empty student input on manual scan triggers validation error without API mutation', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
      );

      const submitBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Verify|Punch|Submit Scan/i })
      );
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/student|required|enter/i)).toBeTruthy();
      });
    });

    it('F4.B4 server 409 error on manual scan keeps modal open with non-destructive error message', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
      );

      const input = await waitFor(() =>
        screen.getByPlaceholderText(/Student ID or Code|APX-/i)
      );
      fireEvent.change(input, { target: { value: 'APX-1012' } }); // Arjun Kumar already checked in
      fireEvent.click(screen.getByRole('button', { name: /Verify|Punch|Submit Scan/i }));

      await waitFor(() => {
        expect(screen.getByText(/already checked in/i)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
      });
    });

    it('F4.B5 countdown stays bounded in 1..15 seconds and contains no NaN', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      const { container } = await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
      );

      await waitFor(() => {
        expect(container.textContent).not.toContain('NaN');
        expect(container.textContent).toMatch(/\b([1-9]|1[0-5])s\b/);
      });
    });
  });

  // =========================================================================
  // F5 Boundaries: Daily Cash Closing API & Domain Math
  // =========================================================================
  describe('F5 Boundaries: Daily Cash Closing API', () => {
    it('F5.B1 rejects negative or fractional denomination counts with 400 Bad Request', async () => {
      const { calculateDenominationsTotalPaise } = await loadDailyClosingEngine();
      const { POST } = await loadDailyClosingRoute();

      expect(() =>
        calculateDenominationsTotalPaise({ d500: -1, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 })
      ).toThrow();
      expect(() =>
        calculateDenominationsTotalPaise({ d500: 1.5, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 })
      ).toThrow();

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: todayIsoDateIst(),
            denominations: { d500: -1, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(res.status).toBe(400);
    });

    it('F5.B2 rejects non-zero variance when reason is empty or 9 chars (400)', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-f5b2',
            receiptNo: 'APX-2026-710',
            studentId: 'stu-1',
            studentName: 'Arjun',
            studentPhone: '9876543210',
            amountPaise: 50000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
          }),
        ];
      });

      for (const badReason of ['', '   short   ', '123456789']) {
        const res = await POST!(
          new Request('http://localhost:3000/api/daily-closing', {
            method: 'POST',
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
            body: JSON.stringify({
              date: targetDate,
              denominations: { d500: 0, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 }, // 400 vs 500
              reason: badReason,
            }),
          })
        );
        expect(res.status).toBe(400);
      }
    });

    it('F5.B3 accepts non-zero variance with exact 10-char trimmed reason (201)', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-f5b3',
            receiptNo: 'APX-2026-711',
            studentId: 'stu-1',
            studentName: 'Arjun',
            studentPhone: '9876543210',
            amountPaise: 50000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
          }),
        ];
      });

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 0, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 },
            reason: '  Coin short  ', // exact 10 trimmed chars
          }),
        })
      );
      expect(res.status).toBe(201);
    });

    it('F5.B4 rejects duplicate closing for same (tenantId, date) with 409 Conflict', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      const first = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(first.status).toBe(201);

      const second = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(second.status).toBe(409);
    });

    it('F5.B5 reconciles empty cash day (0 paise) with all-zero denominations', async () => {
      const { POST } = await loadDailyClosingRoute();
      const emptyDate = '2026-11-25';

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: emptyDate,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(res.status).toBe(201);
      const json = (await res.json()) as {
        closing: { systemCashPaise: number; variancePaise: number; status: string };
      };
      expect(json.closing.systemCashPaise).toBe(0);
      expect(json.closing.variancePaise).toBe(0);
      expect(json.closing.status).toBe('RECONCILED');
    });

    it('F5.B6 handles net negative cash day when cash refunds exceed cash inflows', async () => {
      const { computeSystemCashBreakdownPaise } = await loadDailyClosingEngine();
      const targetDate = '2026-10-22';
      const payments = [
        createPaymentRecord({
          id: 'p-neg-1',
          receiptNo: 'APX-2026-951',
          studentId: 'stu-1',
          studentName: 'Arjun',
          studentPhone: '9876543210',
          amountPaise: 50000,
          method: 'CASH',
          date: `${targetDate} 10:00 AM`,
          transactionType: 'ADMISSION',
        }),
        createPaymentRecord({
          id: 'p-neg-2',
          receiptNo: 'APX-2026-952',
          studentId: 'stu-2',
          studentName: 'Priya',
          studentPhone: '9876511223',
          amountPaise: -80000,
          method: 'CASH',
          date: `${targetDate} 03:00 PM`,
          transactionType: 'REFUND',
        }),
      ];

      const breakdown = computeSystemCashBreakdownPaise(payments, 'tenant-apex', targetDate);
      expect(breakdown.systemCashPaise).toBe(-30000);
    });
  });

  // =========================================================================
  // F6 Boundaries: Payments & Daily Closing UI
  // =========================================================================
  describe('F6 Boundaries: Payments & Daily Closing UI', () => {
    it('F6.B1 blocks submission with inline error and preserves denominations when variance reason < 10 chars', async () => {
      const targetDate = todayIsoDateIst();
      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-f6b1',
            receiptNo: 'APX-2026-811',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 100000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      fireEvent.click(
        await waitFor(() => screen.getByRole('button', { name: /Perform Daily Cash Closing/i }))
      );

      const d500 = (await waitFor(() => screen.getByLabelText(/500/i))) as HTMLInputElement;
      fireEvent.change(d500, { target: { value: '1' } }); // 500 vs 1000

      const reasonBox = await waitFor(() =>
        screen.getByPlaceholderText(/variance|difference|reason|explanation/i)
      );
      fireEvent.change(reasonBox, { target: { value: 'short' } });
      fireEvent.click(screen.getByRole('button', { name: /Lock & Reconcile|Submit Closing/i }));

      await waitFor(() => {
        expect(screen.getByText(/10 characters|reason/i)).toBeTruthy();
        expect(d500.value).toBe('1');
      });
    });

    it('F6.B2 preserves entered denomination counts on server 409 error', async () => {
      const targetDate = todayIsoDateIst();
      await seedDatabaseState((db) => {
        db.dailyClosings.push({
          id: 'dc-already',
          tenantId: 'tenant-apex',
          date: targetDate,
          systemCash: 0,
          systemCashPaise: 0,
          countedCash: 0,
          countedCashPaise: 0,
          variance: 0,
          variancePaise: 0,
          closedBy: 'Owner',
          timestamp: `${targetDate} 09:00 PM`,
          status: 'RECONCILED',
        });
      });

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      fireEvent.click(
        await waitFor(() => screen.getByRole('button', { name: /Perform Daily Cash Closing/i }))
      );

      const d100 = (await waitFor(() => screen.getByLabelText(/100/i))) as HTMLInputElement;
      fireEvent.change(d100, { target: { value: '3' } });

      const reasonBox = await waitFor(() =>
        screen.getByPlaceholderText(/variance|difference|reason|explanation/i)
      );
      fireEvent.change(reasonBox, { target: { value: 'Attempt duplicate closing test reason' } });
      fireEvent.click(screen.getByRole('button', { name: /Lock & Reconcile|Submit Closing/i }));

      await waitFor(() => {
        expect(screen.getByText(/already|conflict|closed/i)).toBeTruthy();
        expect(d100.value).toBe('3');
      });
    });

    it('F6.B3 negative denomination input in UI is prevented or clamped to >= 0', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      fireEvent.click(
        await waitFor(() => screen.getByRole('button', { name: /Perform Daily Cash Closing/i }))
      );

      const d200 = (await waitFor(() => screen.getByLabelText(/200/i))) as HTMLInputElement;
      fireEvent.change(d200, { target: { value: '-5' } });
      expect(Number(d200.value)).toBeGreaterThanOrEqual(0);
    });

    it('F6.B4 empty search in Payments Ledger shows actionable Reset Filter CTA', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      const search = await waitFor(() =>
        screen.getByPlaceholderText(/Search by receipt number/i)
      );
      fireEvent.change(search, { target: { value: 'ZZZ_MISSING_RECEIPT' } });

      const resetBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Clear|Reset/i })
      );
      fireEvent.click(resetBtn);

      await waitFor(() => {
        expect(screen.getByText(/APX-2026-081/i)).toBeTruthy();
      });
    });

    it('F6.B5 blind closing mode hides expected System Cash in UI for RECEPTIONIST', async () => {
      const targetDate = todayIsoDateIst();
      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-blind-ui',
            receiptNo: 'APX-2026-812',
            studentId: 'stu-1',
            studentName: 'Arjun',
            studentPhone: '9876543210',
            amountPaise: 70000,
            method: 'CASH',
            date: `${targetDate} 10:00 AM`,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage), {
        tenantId: 'tenant-apex',
        role: 'RECEPTIONIST',
      });

      fireEvent.click(
        await waitFor(() => screen.getByRole('button', { name: /Perform Daily Cash Closing/i }))
      );

      await waitFor(() => {
        expect(screen.getByText(/Blind Closing/i)).toBeTruthy();
      });
    });
  });

  // =========================================================================
  // F7 Boundaries: Streaming CSV Exports
  // =========================================================================
  describe('F7 Boundaries: Streaming CSV Exports', () => {
    it('F7.B1 escapes commas, quotes, CRLF newlines, and neutralizes formula injection prefixes', async () => {
      const { createCsvStream } = await loadCsvUtility();
      const stream = createCsvStream(
        ['Name', 'Formula', 'Negative'],
        [['"O\'Brien, Pat"', '=CMD("calc")', -250]]
      );
      const raw = await readReadableStream(stream);
      const rows = parseRfc4180Csv(raw);
      expect(rows[1][0]).toBe('"O\'Brien, Pat"');
      // Formula prefix '=' must not execute as raw formula in Excel
      expect(rows[1][1].startsWith('=')).toBe(false);
      // Negative numbers remain valid numeric strings
      expect(rows[1][2]).toBe('-250');
    });

    it('F7.B2 streams valid headers-only CSV when filter matches 0 rows', async () => {
      const { GET } = await loadPaymentsExportRoute();
      const res = await GET!(
        new Request(
          'http://localhost:3000/api/reports/payments/export?startDate=2099-01-01&endDate=2099-01-02',
          { headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }) }
        )
      );
      expect(res.status).toBe(200);
      const rows = parseRfc4180Csv(await readStreamText(res));
      expect(rows).toHaveLength(1);
    });

    it('F7.B3 rejects inverted date range (startDate > endDate) with 400 Bad Request', async () => {
      const { GET: exportPayments } = await loadPaymentsExportRoute();
      const { GET: exportAttendance } = await loadAttendanceExportRoute();

      const r1 = await exportPayments!(
        new Request(
          'http://localhost:3000/api/reports/payments/export?startDate=2026-10-31&endDate=2026-10-01',
          { headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }) }
        )
      );
      expect(r1.status).toBe(400);

      const r2 = await exportAttendance!(
        new Request(
          'http://localhost:3000/api/reports/attendance/export?startDate=2026-10-31&endDate=2026-10-01',
          { headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }) }
        )
      );
      expect(r2.status).toBe(400);
    });

    it('F7.B4 rejects invalid calendar dates (2026-99-99, 2026-02-30) with 400 Bad Request', async () => {
      const { GET } = await loadPaymentsExportRoute();
      for (const bad of ['2026-99-99', '2026-02-30', 'not-a-date']) {
        const res = await GET!(
          new Request(`http://localhost:3000/api/reports/payments/export?startDate=${bad}`, {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        );
        expect(res.status).toBe(400);
      }
    });

    it('F7.B5 rejects invalid status or method query parameters with 400 Bad Request', async () => {
      const { GET: exportStudents } = await loadStudentsExportRoute();
      const { GET: exportPayments } = await loadPaymentsExportRoute();

      const r1 = await exportStudents!(
        new Request('http://localhost:3000/api/reports/students/export?status=BOGUS', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      expect(r1.status).toBe(400);

      const r2 = await exportPayments!(
        new Request('http://localhost:3000/api/reports/payments/export?method=CRYPTO', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      expect(r2.status).toBe(400);
    });
  });

  // =========================================================================
  // F8 Boundaries: WhatsApp Phone & Encoding Edge Cases
  // =========================================================================
  describe('F8 Boundaries: WhatsApp Deep-Link Edge Cases', () => {
    it('F8.B1 invalid or short phone numbers return null safely', async () => {
      const { normalizeWhatsAppPhone, buildReceiptWhatsAppLink } = await loadWhatsAppUtility();
      for (const badPhone of ['', '123', '98765', 'abcdef']) {
        expect(normalizeWhatsAppPhone(badPhone)).toBeNull();
        expect(
          buildReceiptWhatsAppLink({
            phone: badPhone,
            studentName: 'Test',
            libraryName: 'Apex',
            receiptNo: 'APX-1',
            seatCode: 'S-001',
            shiftName: 'Morning',
            amountPaise: 10000,
            balanceDuePaise: 0,
            validUntil: '2026-12-01',
          })
        ).toBeNull();
      }
    });

    it('F8.B2 normalizes hyphenated, spaced, and zero-prefixed phone formats identically', async () => {
      const { normalizeWhatsAppPhone } = await loadWhatsAppUtility();
      expect(normalizeWhatsAppPhone('+91-98765-43210')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('91 98765 43210')).toBe('919876543210');
    });

    it('F8.B3 URL-encodes special characters (&, %, +, #) without breaking query params', async () => {
      const { buildDuesReminderWhatsAppLink } = await loadWhatsAppUtility();
      const studentName = 'R&D 100% + Test #1';
      const url = buildDuesReminderWhatsAppLink({
        phone: '9876543210',
        studentName,
        libraryName: 'Apex & Zenith Hub',
        shiftName: 'Morning',
        expiryDate: '2026-10-30',
        seatCode: 'S-001',
        balanceDuePaise: 50000,
      });
      expect(url).not.toBeNull();
      const decoded = decodeWhatsAppText(url!);
      expect(decoded).toContain(studentName);
      expect(decoded).toContain('Apex & Zenith Hub');
    });

    it('F8.B4 strips or rejects emojis even with extreme currency values (10000000 paise)', async () => {
      const { buildReceiptWhatsAppLink } = await loadWhatsAppUtility();
      const url = buildReceiptWhatsAppLink({
        phone: '9876543210',
        studentName: 'Kiran Rao',
        libraryName: 'Apex Study Library',
        receiptNo: 'APX-2026-1000',
        seatCode: 'S-001',
        shiftName: 'Annual',
        amountPaise: 10000000,
        balanceDuePaise: 0,
        validUntil: '2027-10-01',
      });
      const text = decodeWhatsAppText(url!);
      expect(text).toContain('1,00,000');
      assertZeroEmojisAndGlyphs(text, 'Extreme paise receipt WhatsApp');
    });

    it('F8.B5 optional Wi-Fi fields omitted never leak "undefined" into message body', async () => {
      const { buildReceiptWhatsAppLink } = await loadWhatsAppUtility();
      const url = buildReceiptWhatsAppLink({
        phone: '9876543210',
        studentName: 'Meera Nair',
        libraryName: 'Apex Study Library',
        receiptNo: 'APX-2026-500',
        seatCode: 'S-010',
        shiftName: 'Morning Shift',
        amountPaise: 120000,
        balanceDuePaise: 0,
        validUntil: '2026-12-01',
      });
      const text = decodeWhatsAppText(url!);
      expect(text.toLowerCase()).not.toContain('undefined');
      expect(text.toLowerCase()).not.toContain('null');
    });
  });

  // =========================================================================
  // F9 Boundaries: RBAC Fail-Closed & Cross-Tenant Negative Cases
  // =========================================================================
  describe('F9 Boundaries: Security & RBAC Negative Tests', () => {
    it('F9.B1 unknown x-user-role fails closed with 403 Forbidden across Sprint 2 routes', async () => {
      const { GET: getToken } = await loadQrTokenRoute();
      const { POST: postScan } = await loadQrScanRoute();
      const { GET: getClosing } = await loadDailyClosingRoute();
      const { GET: exportPayments } = await loadPaymentsExportRoute();

      const badHeaders = buildHeaders({ tenantId: 'tenant-apex', role: 'HACKER_ADMIN' });

      expect((await getToken!(new Request('http://localhost/api/attendance/qr-token', { headers: badHeaders }))).status).toBe(403);
      expect((await postScan!(new Request('http://localhost/api/attendance/qr-scan', { method: 'POST', headers: badHeaders, body: '{}' }))).status).toBe(403);
      expect((await getClosing!(new Request('http://localhost/api/daily-closing', { headers: badHeaders }))).status).toBe(403);
      expect((await exportPayments!(new Request('http://localhost/api/reports/payments/export', { headers: badHeaders }))).status).toBe(403);
    });

    it('F9.B2 cross-tenant QR token returns 403 Forbidden and writes zero DB mutations', async () => {
      const { GET: getToken } = await loadQrTokenRoute();
      const { POST: postScan } = await loadQrScanRoute();

      const zenithTokenRes = await getToken!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-zenith', role: 'OWNER' }),
        })
      );
      const { token } = (await zenithTokenRes.json()) as { token: string };

      const dbBefore = await getDatabase();
      const countBefore = dbBefore.attendance.length;

      const res = await postScan!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_IN' }),
        })
      );
      expect(res.status).toBe(403);

      const dbAfter = await getDatabase();
      expect(dbAfter.attendance.length).toBe(countBefore);
    });

    it('F9.B3 cross-tenant studentId on QR scan returns 403 Forbidden', async () => {
      const { GET: getToken } = await loadQrTokenRoute();
      const { POST: postScan } = await loadQrScanRoute();

      await seedDatabaseState((db) => {
        db.students.push(
          createSeedStudent({
            id: 'stu-zenith-cross',
            tenantId: 'tenant-zenith',
            studentCode: 'ZNT-7777',
            fullName: 'Zenith Target',
            phone: '+91 99999 77777',
          })
        );
      });

      const tokenRes = await getToken!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      const res = await postScan!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({ token, studentId: 'stu-zenith-cross', action: 'CHECK_IN' }),
        })
      );
      expect(res.status).toBe(403);
    });

    it('F9.B4 non-existent student on QR scan returns 404 Not Found', async () => {
      const { GET: getToken } = await loadQrTokenRoute();
      const { POST: postScan } = await loadQrScanRoute();

      const tokenRes = await getToken!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      const res = await postScan!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({ token, studentId: 'stu-does-not-exist' }),
        })
      );
      expect(res.status).toBe(404);
    });

    it('F9.B5 Idempotency-Key scoped by tenantId prevents cross-tenant key collision', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();
      const sharedKey = 'shared-idem-key-123';

      const resApex = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-apex',
            role: 'OWNER',
            idempotencyKey: sharedKey,
          }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(resApex.status).toBe(201);

      const resZenith = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-zenith',
            role: 'OWNER',
            idempotencyKey: sharedKey,
          }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 1, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
            reason: 'Zenith independent drawer count',
          }),
        })
      );
      expect(resZenith.status).toBe(201);
      const jApex = (await resApex.json()) as { closing: { tenantId?: string; countedCashPaise: number } };
      const jZenith = (await resZenith.json()) as { closing: { tenantId?: string; countedCashPaise: number } };
      expect(jZenith.closing.tenantId).toBe('tenant-zenith');
      expect(jZenith.closing.countedCashPaise).toBe(50000);
      expect(jApex.closing.countedCashPaise).toBe(0);
    });
  });

  // =========================================================================
  // F10 Boundaries: Enterprise UI/UX Hygiene Edge Cases
  // =========================================================================
  describe('F10 Boundaries: UI/UX Hygiene Edge Cases', () => {
    it('F10.B1 empty database across pages renders clean empty states with zero emojis', async () => {
      await seedDatabaseState((db) => {
        db.students = [];
        db.payments = [];
        db.attendance = [];
        db.activeSessions = [];
        db.dailyClosings = [];
      });

      for (const el of [
        React.createElement(AttendanceTerminalPage),
        React.createElement(PaymentsPage),
        React.createElement(StudentsDirectoryPage),
      ]) {
        const { container } = await renderWithStudySpaceProvider(el);
        await waitFor(() => {
          expect(container.textContent?.length).toBeGreaterThan(10);
        });
        assertZeroEmojisAndGlyphs(container.textContent || '', 'Empty DB Page');
        cleanup();
      }
    });

    it('F10.B2 Drawer close button uses exact aria-label="Close" (not "Close drawer")', async () => {
      await renderWithStudySpaceProvider(React.createElement(StudentsDirectoryPage));
      const viewBtn = await waitFor(() =>
        screen.getAllByRole('button', { name: /View 360/i })[0]
      );
      fireEvent.click(viewBtn);

      await waitFor(() => {
        const exactClose = screen.getByRole('button', { name: 'Close' });
        expect(exactClose.getAttribute('aria-label')).toBe('Close');
      });
    });

    it('F10.B3 initial /api/data hydration 500 error renders Retry banner without crashing', async () => {
      const prevFetch = global.fetch;
      global.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/data')) {
          return Promise.resolve(
            new Response(JSON.stringify({ success: false, error: 'DB unavailable' }), {
              status: 500,
              headers: { 'Content-Type': 'application/json' },
            })
          );
        }
        return prevFetch(input, init);
      }) as typeof fetch;

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Retry/i })).toBeTruthy();
      });
    });

    it('F10.B4 ReceiptModal with zero balance and negative refund renders clean formatted paise', async () => {
      const receipt = createPaymentRecord({
        id: 'pay-neg-ui',
        receiptNo: 'APX-2026-995',
        studentId: 'stu-1',
        studentName: 'Arjun Kumar',
        studentPhone: '+91 98765 43210',
        amountPaise: -20000,
        balanceRemainingPaise: 0,
        method: 'CASH',
        date: '2026-10-13',
      });

      const { container } = await renderWithStudySpaceProvider(
        React.createElement(ReceiptModal, { receipt, onClose: vi.fn() })
      );
      expect(container.textContent).toContain('200.00');
      assertZeroEmojisAndGlyphs(container.textContent || '', 'Refund ReceiptModal');
    });

    it('F10.B5 pressing Escape key closes Students 360 Drawer cleanly', async () => {
      await renderWithStudySpaceProvider(React.createElement(StudentsDirectoryPage));
      const viewBtn = await waitFor(() =>
        screen.getAllByRole('button', { name: /View 360/i })[0]
      );
      fireEvent.click(viewBtn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
      });

      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
      });
    });
  });
});
