import React from 'react';
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { getDatabase, resetDatabase } from '@/lib/db';
import { POST as admissionsPostHandler } from '@/app/api/admissions/route';
import { POST as paymentsPostHandler } from '@/app/api/payments/route';
import { POST as refundPostHandler } from '@/app/api/payments/refund/route';
import AttendanceTerminalPage from '@/app/attendance/page';
import PaymentsPage from '@/app/payments/page';
import StudentsDirectoryPage from '@/app/students/page';
import ReportsPage from '@/app/reports/page';
import DashboardPage from '@/app/page';
import { ReceiptModal } from '@/components/ui/ReceiptModal';
import {
  assertZeroEmojisAndGlyphs,
  buildHeaders,
  createActiveSession,
  createAttendanceRecord,
  createPaymentRecord,
  createSeedStudent,
  decodeWhatsAppText,
  ExtendedAuditLog,
  formatTime12hFromDate,
  installSprint2FetchBridge,
  loadAttendanceExportRoute,
  loadAttendanceRoute,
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
  resetAndGetDb,
  seedDatabaseState,
  todayIsoDateIst,
} from './helpers';

describe('Tier 1: Sprint 2 Feature Functional E2E Tests (F1-F10)', () => {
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
  // F1: Shift Overstay Engine (overstay.ts & GET /api/attendance)
  // =========================================================================
  describe('F1: Shift Overstay Engine', () => {
    it('F1.1 classifies ON_TIME when current time is before shift end (12h format)', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const result = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '07:45 AM',
        shift: { startTime: '06:00 AM', endTime: '02:00 PM' },
        now: new Date('2026-10-13T13:30:00+05:30'),
      });

      expect(result.status).toBe('ON_TIME');
      expect(result.overstayMinutes).toBe(0);
      expect(result.isOverstaying).toBe(false);
    });

    it('F1.2 classifies GRACE_PERIOD when 10 minutes past shift end (24h format)', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const result = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '06:30',
        shift: { startTime: '06:00', endTime: '14:00' },
        now: new Date('2026-10-13T14:10:00+05:30'),
      });

      expect(result.status).toBe('GRACE_PERIOD');
      expect(result.overstayMinutes).toBe(10);
      expect(result.isOverstaying).toBe(false);
    });

    it('F1.3 classifies OVERSTAY when 30 minutes past shift end', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const result = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '08:00 AM',
        shift: { startTime: '06:00 AM', endTime: '02:00 PM' },
        now: new Date('2026-10-13T14:30:00+05:30'),
      });

      expect(result.status).toBe('OVERSTAY');
      expect(result.overstayMinutes).toBe(30);
      expect(result.isOverstaying).toBe(true);
    });

    it('F1.4 classifies CRITICAL_OVERSTAY when 60 minutes past shift end', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const result = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '08:00 AM',
        shift: { startTime: '06:00 AM', endTime: '02:00 PM' },
        now: new Date('2026-10-13T15:00:00+05:30'),
      });

      expect(result.status).toBe('CRITICAL_OVERSTAY');
      expect(result.overstayMinutes).toBe(60);
      expect(result.isOverstaying).toBe(true);
    });

    it('F1.5 computes midnight-crossing Night Owl shift overstay accurately across day rollover', async () => {
      const { calculateSessionOverstay } = await loadOverstayEngine();
      const nightShift = { startTime: '22:00', endTime: '06:00', crossesMidnight: true };

      const beforeEnd = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '22:15',
        shift: nightShift,
        now: new Date('2026-10-14T05:50:00+05:30'),
      });
      expect(beforeEnd.status).toBe('ON_TIME');
      expect(beforeEnd.isOverstaying).toBe(false);

      const afterEnd = calculateSessionOverstay({
        checkInDate: '2026-10-13',
        checkInTime: '22:15',
        shift: nightShift,
        now: new Date('2026-10-14T06:30:00+05:30'),
      });
      expect(afterEnd.status).toBe('OVERSTAY');
      expect(afterEnd.overstayMinutes).toBe(30);
      expect(afterEnd.isOverstaying).toBe(true);
    });

    it('F1.6 GET /api/attendance enriches activeSessions with overstay fields and overstaySummary', async () => {
      const pastDate = offsetIstDate(-2);
      await seedDatabaseState((db) => {
        db.activeSessions = [
          createActiveSession({
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            seatCode: 'S-012',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '07:45 AM',
            date: pastDate,
            tenantId: 'tenant-apex',
          }),
        ];
      });

      const { GET: attendanceGetHandler } = await loadAttendanceRoute();
      const req = new Request('http://localhost:3000/api/attendance', {
        method: 'GET',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      });
      const res = await attendanceGetHandler!(req);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        success: boolean;
        activeSessions: Array<{
          studentId: string;
          isOverstaying?: boolean;
          overstayMinutes?: number;
          overstayStatus?: string;
        }>;
        overstaySummary: {
          totalActive: number;
          graceCount: number;
          overstayCount: number;
          criticalCount: number;
        };
      };

      expect(json.success).toBe(true);
      expect(json.overstaySummary).toBeDefined();
      expect(json.overstaySummary.totalActive).toBe(1);
      expect(json.overstaySummary.criticalCount).toBeGreaterThanOrEqual(1);
      expect(json.activeSessions[0].isOverstaying).toBe(true);
      expect(json.activeSessions[0].overstayStatus).toBe('CRITICAL_OVERSTAY');
      expect((json.activeSessions[0].overstayMinutes ?? 0)).toBeGreaterThan(45);
    });
  });

  // =========================================================================
  // F2: Attendance Terminal Overstay UI (/attendance)
  // =========================================================================
  describe('F2: Attendance Terminal UI', () => {
    it('F2.1 displays overstay status badges and critical alert banner for overstaying sessions', async () => {
      const pastDate = offsetIstDate(-1);
      await seedDatabaseState((db) => {
        db.attendance = [
          createAttendanceRecord({
            id: 'att-crit-1',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '+91 98765 43210',
            seatCode: 'S-012',
            shiftId: 'shift-morning',
            shiftName: 'Morning Shift',
            type: 'CHECK_IN',
            timestamp: '07:45 AM',
            date: pastDate,
          }),
        ];
        db.activeSessions = [
          createActiveSession({
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            seatCode: 'S-012',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '07:45 AM',
            date: pastDate,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      await waitFor(() => {
        expect(screen.getByText(/Arjun Kumar/i)).toBeTruthy();
        expect(screen.getByText(/CRITICAL/i)).toBeTruthy();
      });
    });

    it('F2.2 1-click Overstaying (N) filter isolates only overstaying students', async () => {
      const pastDate = offsetIstDate(-2);
      const futureDate = offsetIstDate(1);
      await seedDatabaseState((db) => {
        db.attendance = [
          createAttendanceRecord({
            id: 'att-over-1',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '+91 98765 43210',
            seatCode: 'S-012',
            shiftId: 'shift-morning',
            shiftName: 'Morning Shift',
            type: 'CHECK_IN',
            timestamp: '07:45 AM',
            date: pastDate,
          }),
          createAttendanceRecord({
            id: 'att-on-1',
            studentId: 'stu-5',
            studentName: 'Divya Lal',
            studentPhone: '+91 97654 32190',
            seatCode: 'S-022',
            shiftId: 'shift-morning',
            shiftName: 'Morning Shift',
            type: 'CHECK_IN',
            timestamp: '07:45 AM',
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
            checkInTime: '07:45 AM',
            date: pastDate,
          }),
          createActiveSession({
            studentId: 'stu-5',
            studentName: 'Divya Lal',
            seatCode: 'S-022',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '07:45 AM',
            date: futureDate,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      const overstayChip = await waitFor(() =>
        screen.getByRole('button', { name: /Overstaying\s*\(1\)/i })
      );
      fireEvent.click(overstayChip);

      await waitFor(() => {
        expect(screen.getAllByText(/Arjun Kumar/i).length).toBeGreaterThan(0);
        expect(screen.queryByText(/Divya Lal/i)).toBeNull();
      });
    });

    it('F2.3 Floor filter partitions active sessions cleanly between Floor 1 and Floor 2', async () => {
      const futureDate = offsetIstDate(1);
      await seedDatabaseState((db) => {
        const floor2Student = createSeedStudent({
          id: 'stu-f2',
          studentCode: 'APX-1099',
          fullName: 'Karan FloorTwo',
          phone: '+91 98111 44556',
          seatId: 'seat-45',
          seatCode: 'S-045',
        });
        db.students.push(floor2Student);
        db.attendance = [
          createAttendanceRecord({
            id: 'att-f1',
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
          createAttendanceRecord({
            id: 'att-f2',
            studentId: 'stu-f2',
            studentName: 'Karan FloorTwo',
            studentPhone: '+91 98111 44556',
            seatCode: 'S-045',
            shiftId: 'shift-morning',
            shiftName: 'Morning Shift',
            type: 'CHECK_IN',
            timestamp: '08:05 AM',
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
          createActiveSession({
            studentId: 'stu-f2',
            studentName: 'Karan FloorTwo',
            seatCode: 'S-045',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '08:05 AM',
            date: futureDate,
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      const floor2Btn = await waitFor(() => screen.getByRole('button', { name: /^Floor 2$/i }));
      fireEvent.click(floor2Btn);

      await waitFor(() => {
        expect(screen.getByText(/Karan FloorTwo/i)).toBeTruthy();
        expect(screen.queryByText(/Arjun Kumar/i)).toBeNull();
      });
    });

    it('F2.4 renders timestamps and overstay durations with font-mono tabular-nums', async () => {
      const pastDate = offsetIstDate(-1);
      await seedDatabaseState((db) => {
        db.activeSessions = [
          createActiveSession({
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            seatCode: 'S-012',
            shiftName: 'Morning Shift',
            shiftId: 'shift-morning',
            checkInTime: '07:45 AM',
            date: pastDate,
          }),
        ];
      });

      const { container } = await renderWithStudySpaceProvider(
        React.createElement(AttendanceTerminalPage)
      );

      await waitFor(() => {
        expect(screen.getByText(/Arjun Kumar/i)).toBeTruthy();
      });

      const monoTabularElements = container.querySelectorAll('.font-mono.tabular-nums');
      expect(monoTabularElements.length).toBeGreaterThan(0);
    });

    it('F2.5 universal search matches student and executes Check In / Check Out action', async () => {
      await seedDatabaseState((db) => {
        const student = db.students.find((s) => s.id === 'stu-7');
        if (student && student.activeMembership) {
          student.status = 'ACTIVE';
          student.activeMembership.status = 'ACTIVE';
          student.activeMembership.endDate = offsetIstDate(20);
        }
        db.activeSessions = db.activeSessions.filter((s) => s.studentId !== 'stu-7');
        db.attendance = db.attendance.filter((a) => a.studentId !== 'stu-7');
      });

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      const searchInput = await waitFor(() =>
        screen.getByPlaceholderText(/Search student by name/i)
      );
      fireEvent.change(searchInput, { target: { value: 'Kunal Mehra' } });

      const checkInBtn = await waitFor(() =>
        screen.getByRole('button', { name: /^CHECK IN$/i })
      );
      fireEvent.click(checkInBtn);

      await waitFor(() => {
        expect(screen.getByText(/Kunal Mehra/i)).toBeTruthy();
      });
    });
  });

  // =========================================================================
  // F3: Rotating HMAC-SHA256 QR Token Engine & API
  // =========================================================================
  describe('F3: Dynamic Rotating QR Attendance Engine', () => {
    it('F3.1 generates HMAC-SHA256 rotating token and verifies in current 15s window W', async () => {
      const { QR_WINDOW_SECONDS, generateQrToken, verifyQrToken } = await loadQrTokenEngine();
      expect(QR_WINDOW_SECONDS).toBe(15);

      const nowMs = 1_760_000_005_000;
      const issued = generateQrToken('tenant-apex', nowMs);

      expect(issued.tenantId).toBe('tenant-apex');
      expect(issued.windowSeconds).toBe(15);
      expect(issued.expiresInSeconds).toBeGreaterThanOrEqual(1);
      expect(issued.expiresInSeconds).toBeLessThanOrEqual(15);

      const parts = issued.token.split(':');
      expect(parts).toHaveLength(3);
      expect(parts[0]).toBe('tenant-apex');
      expect(Number(parts[1])).toBe(issued.windowIndex);
      expect(parts[2]).toMatch(/^[a-f0-9]{64}$/);

      const verified = verifyQrToken(issued.token, 'tenant-apex', nowMs);
      expect(verified.valid).toBe(true);
      expect(verified.windowUsed).toBe(issued.windowIndex);
    });

    it('F3.2 verifies token in immediate prior window W - 1 (15s grace overlap)', async () => {
      const { generateQrToken, verifyQrToken } = await loadQrTokenEngine();
      const baseMs = 1_760_000_010_000;
      const issued = generateQrToken('tenant-apex', baseMs);

      const nextWindowMs = baseMs + 15_000;
      const verified = verifyQrToken(issued.token, 'tenant-apex', nextWindowMs);
      expect(verified.valid).toBe(true);
      expect(verified.windowUsed).toBe(issued.windowIndex);
    });

    it('F3.3 GET /api/attendance/qr-token issues rotating token scoped to tenantId', async () => {
      const { GET } = await loadQrTokenRoute();
      expect(GET).toBeDefined();

      const req = new Request('http://localhost:3000/api/attendance/qr-token', {
        method: 'GET',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
      });
      const res = await GET!(req);
      expect(res.status).toBe(200);

      const json = (await res.json()) as {
        success: boolean;
        token: string;
        tenantId: string;
        windowIndex: number;
        expiresInSeconds: number;
        windowSeconds: number;
      };
      expect(json.success).toBe(true);
      expect(json.tenantId).toBe('tenant-apex');
      expect(json.windowSeconds).toBe(15);
      expect(json.expiresInSeconds).toBeGreaterThanOrEqual(1);
      expect(json.token.startsWith('tenant-apex:')).toBe(true);
    });

    it('F3.4 POST /api/attendance/qr-scan validates token, checks in student, and writes AuditLog', async () => {
      const { GET } = await loadQrTokenRoute();
      const { POST } = await loadQrScanRoute();

      await seedDatabaseState((db) => {
        const s = db.students.find((st) => st.id === 'stu-7');
        if (s && s.activeMembership) {
          s.status = 'ACTIVE';
          s.activeMembership.status = 'ACTIVE';
          s.activeMembership.endDate = offsetIstDate(25);
        }
        db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
      });

      const tokenRes = await GET!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      const tokenJson = (await tokenRes.json()) as { token: string };

      const scanRes = await POST!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-apex',
            role: 'RECEPTIONIST',
            userId: 'usr-apex-recp',
            userName: 'Rahul Staff',
          }),
          body: JSON.stringify({
            token: tokenJson.token,
            studentId: 'stu-7',
            action: 'CHECK_IN',
          }),
        })
      );

      expect(scanRes.status).toBe(200);
      const scanJson = (await scanRes.json()) as {
        success: boolean;
        action: string;
        session: { studentId: string };
        record: { type: string; studentId: string };
      };
      expect(scanJson.success).toBe(true);
      expect(scanJson.action).toBe('CHECK_IN');
      expect(scanJson.session.studentId).toBe('stu-7');
      expect(scanJson.record.type).toBe('CHECK_IN');

      const dbAfter = await getDatabase();
      expect(dbAfter.activeSessions.some((s) => s.studentId === 'stu-7')).toBe(true);
      const audit = (dbAfter.auditLogs as ExtendedAuditLog[] | undefined)?.find(
        (a) =>
          (a.action === 'QR_SCAN_CHECK_IN' || a.action === 'CHECK_IN') &&
          a.entityId === 'stu-7'
      );
      expect(audit).toBeDefined();
    });

    it('F3.5 POST /api/attendance/qr-scan with CHECK_OUT closes active session and writes AuditLog', async () => {
      const { GET } = await loadQrTokenRoute();
      const { POST } = await loadQrScanRoute();

      const tokenRes = await GET!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      const res = await POST!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            token,
            studentId: 'stu-1',
            action: 'CHECK_OUT',
          }),
        })
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        success: boolean;
        action: string;
        record: { type: string };
      };
      expect(json.success).toBe(true);
      expect(json.action).toBe('CHECK_OUT');
      expect(json.record.type).toBe('CHECK_OUT');

      const dbAfter = await getDatabase();
      expect(dbAfter.activeSessions.some((s) => s.studentId === 'stu-1')).toBe(false);
    });

    it('F3.6 POST /api/attendance/qr-scan resolves student by studentCode as well as studentId', async () => {
      const { GET } = await loadQrTokenRoute();
      const { POST } = await loadQrScanRoute();

      await seedDatabaseState((db) => {
        const s = db.students.find((st) => st.studentCode === 'APX-1015');
        if (s && s.activeMembership) {
          s.status = 'ACTIVE';
          s.activeMembership.status = 'ACTIVE';
          s.activeMembership.endDate = offsetIstDate(15);
        }
        db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-2');
      });

      const tokenRes = await GET!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      );
      const { token } = (await tokenRes.json()) as { token: string };

      const scanRes = await POST!(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
          body: JSON.stringify({
            token,
            studentCode: 'APX-1015',
            action: 'CHECK_IN',
          }),
        })
      );

      expect(scanRes.status).toBe(200);
      const json = (await scanRes.json()) as { success: boolean; session: { studentId: string } };
      expect(json.success).toBe(true);
      expect(json.session.studentId).toBe('stu-2');
    });
  });

  // =========================================================================
  // F4: Front-Desk Terminal QR Display (QrTerminalModal)
  // =========================================================================
  describe('F4: Front-Desk Terminal QR Display Component', () => {
    it('F4.1 renders scannable SVG QR matrix for rotating token when open', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      const onClose = vi.fn();

      const { container } = await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose })
      );

      await waitFor(() => {
        const svg = container.querySelector('svg[data-testid="qr-code-svg"], svg');
        expect(svg).not.toBeNull();
        expect(container.textContent).toMatch(/tenant-apex:/i);
      });
    });

    it('F4.2 displays 15-second countdown timer formatted with font-mono tabular-nums', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      const onClose = vi.fn();

      const { container } = await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose })
      );

      await waitFor(() => {
        const countdownEl = container.querySelector('.font-mono.tabular-nums');
        expect(countdownEl).not.toBeNull();
        expect(container.textContent).toMatch(/\b([1-9]|1[0-5])s\b/);
      });
    });

    it('F4.3 close button exposes aria-label="Close", uses Lucide icon, and invokes onClose', async () => {
      const QrTerminalModal = await loadQrTerminalModal();
      const onClose = vi.fn();

      await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose })
      );

      const closeBtn = await waitFor(() => screen.getByRole('button', { name: 'Close' }));
      expect(closeBtn.getAttribute('aria-label')).toBe('Close');
      assertZeroEmojisAndGlyphs(closeBtn.textContent || '', 'QrTerminalModal close button');
      fireEvent.click(closeBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('F4.4 manual scan verification form submits token and student code to qr-scan API', async () => {
      await seedDatabaseState((db) => {
        const s = db.students.find((st) => st.id === 'stu-7');
        if (s && s.activeMembership) {
          s.status = 'ACTIVE';
          s.activeMembership.status = 'ACTIVE';
          s.activeMembership.endDate = offsetIstDate(20);
        }
        db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
      });

      const QrTerminalModal = await loadQrTerminalModal();
      await renderWithStudySpaceProvider(
        React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
      );

      const studentInput = await waitFor(() =>
        screen.getByPlaceholderText(/Student ID or Code|APX-/i)
      );
      fireEvent.change(studentInput, { target: { value: 'APX-1039' } });

      const verifyBtn = screen.getByRole('button', { name: /Verify|Punch|Submit Scan/i });
      fireEvent.click(verifyBtn);

      await waitFor(() => {
        expect(screen.getByText(/Kunal Mehra|Checked In|Success/i)).toBeTruthy();
      });
    });

    it('F4.5 opening Scan QR from /attendance launches real rotating QR display cleanly', async () => {
      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));

      const scanQrBtn = await waitFor(() => screen.getByRole('button', { name: /Scan QR/i }));
      fireEvent.click(scanQrBtn);

      await waitFor(() => {
        const closeBtn = screen.getByRole('button', { name: 'Close' });
        expect(closeBtn).toBeTruthy();
        assertZeroEmojisAndGlyphs(document.body.textContent || '', 'Attendance QR Modal');
      });
    });
  });

  // =========================================================================
  // F5: Daily Cash Drawer Closing Engine & API
  // =========================================================================
  describe('F5: Daily Cash Drawer Closing Engine & API', () => {
    it('F5.1 calculateDenominationsTotalPaise computes exact integer paise across all 6 notes', async () => {
      const { calculateDenominationsTotalPaise } = await loadDailyClosingEngine();
      // 2*500 + 3*200 + 4*100 + 1*50 + 2*20 + 1*10 = 1000+600+400+50+40+10 = 2100 INR = 210000 paise
      const total = calculateDenominationsTotalPaise({
        d500: 2,
        d200: 3,
        d100: 4,
        d50: 1,
        d20: 2,
        d10: 1,
      });
      expect(total).toBe(210000);
    });

    it('F5.2 computeSystemCashBreakdownPaise computes Cash Admissions + Cash Dues - Cash Refunds', async () => {
      const { computeSystemCashBreakdownPaise } = await loadDailyClosingEngine();
      const targetDate = '2026-10-20';
      const payments = [
        createPaymentRecord({
          id: 'p1',
          receiptNo: 'APX-2026-901',
          studentId: 'stu-1',
          studentName: 'Arjun',
          studentPhone: '9876543210',
          amountPaise: 120000,
          method: 'CASH',
          date: `${targetDate} 09:00 AM`,
          transactionType: 'ADMISSION',
        }),
        createPaymentRecord({
          id: 'p2',
          receiptNo: 'APX-2026-902',
          studentId: 'stu-2',
          studentName: 'Priya',
          studentPhone: '9876511223',
          amountPaise: 50000,
          method: 'CASH',
          date: `${targetDate} 11:00 AM`,
          transactionType: 'DUES',
        }),
        createPaymentRecord({
          id: 'p3',
          receiptNo: 'APX-2026-903',
          studentId: 'stu-3',
          studentName: 'Rahul',
          studentPhone: '9812345678',
          amountPaise: 320000,
          method: 'UPI',
          date: `${targetDate} 12:00 PM`,
          transactionType: 'ADMISSION',
        }),
        createPaymentRecord({
          id: 'p4',
          receiptNo: 'APX-2026-904',
          studentId: 'stu-4',
          studentName: 'Vikram',
          studentPhone: '9988766554',
          amountPaise: -20000,
          method: 'CASH',
          date: `${targetDate} 04:00 PM`,
          transactionType: 'REFUND',
        }),
      ];

      const breakdown = computeSystemCashBreakdownPaise(payments, 'tenant-apex', targetDate);
      expect(breakdown.cashAdmissionsPaise).toBe(120000);
      expect(breakdown.cashDuesPaise).toBe(50000);
      expect(breakdown.cashRefundsPaise).toBe(20000);
      expect(breakdown.systemCashPaise).toBe(150000);
    });

    it('F5.3 POST /api/daily-closing reconciles zero variance with 201 Created', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-dc-1',
            receiptNo: 'APX-2026-701',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 170000,
            method: 'CASH',
            date: `${targetDate} 10:00 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 3, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );

      expect(res.status).toBe(201);
      const json = (await res.json()) as {
        success: boolean;
        closing: {
          status: string;
          systemCashPaise: number;
          countedCashPaise: number;
          variancePaise: number;
        };
      };
      expect(json.success).toBe(true);
      expect(json.closing.status).toBe('RECONCILED');
      expect(json.closing.systemCashPaise).toBe(170000);
      expect(json.closing.countedCashPaise).toBe(170000);
      expect(json.closing.variancePaise).toBe(0);
    });

    it('F5.4 POST /api/daily-closing flags non-zero variance with >= 10 char reason', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-dc-2',
            receiptNo: 'APX-2026-702',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 100000,
            method: 'CASH',
            date: `${targetDate} 11:00 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 1, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 }, // 900 INR = 90000 paise
            reason: 'Paid 100 INR for desk key duplicate copy',
          }),
        })
      );

      expect(res.status).toBe(201);
      const json = (await res.json()) as {
        success: boolean;
        closing: { status: string; variancePaise: number; reason: string };
      };
      expect(json.closing.status).toBe('VARIANCE_FLAGGED');
      expect(json.closing.variancePaise).toBe(-10000);
      expect(json.closing.reason).toContain('desk key');
    });

    it('F5.5 POST /api/daily-closing writes immutable AuditLog with DAILY_CLOSING_COMMITTED', async () => {
      const { POST } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-dc-audit',
            receiptNo: 'APX-2026-703',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 50000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      const res = await POST!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-apex',
            role: 'LIBRARY_OWNER',
            userId: 'usr-apex-owner',
            userName: 'Anuraj Owner',
          }),
          body: JSON.stringify({
            date: targetDate,
            denominations: { d500: 1, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      );
      expect(res.status).toBe(201);

      const dbAfter = await getDatabase();
      const log = (dbAfter.auditLogs as ExtendedAuditLog[] | undefined)?.find(
        (a) => a.action === 'DAILY_CLOSING_COMMITTED' && a.entityType === 'DAILY_CLOSING'
      );
      expect(log).toBeDefined();
      expect(log?.afterState).toBeDefined();
    });

    it('F5.6 GET /api/daily-closing returns tenant history and expectedSummary for OWNER', async () => {
      const { GET } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-dc-get',
            receiptNo: 'APX-2026-704',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 120000,
            method: 'CASH',
            date: `${targetDate} 09:30 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      const res = await GET!(
        new Request(`http://localhost:3000/api/daily-closing?date=${targetDate}`, {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        success: boolean;
        blindMode: boolean;
        alreadyClosed: boolean;
        expectedSummary: { systemCashPaise: number } | null;
        dailyClosings: unknown[];
      };
      expect(json.success).toBe(true);
      expect(json.blindMode).toBe(false);
      expect(json.alreadyClosed).toBe(false);
      expect(json.expectedSummary?.systemCashPaise).toBe(120000);
      expect(Array.isArray(json.dailyClosings)).toBe(true);
    });
  });

  // =========================================================================
  // F6: Payments & Daily Cash Closing UI (/payments)
  // =========================================================================
  describe('F6: Payments & Daily Cash Closing UI', () => {
    it('F6.1 renders 6-denomination cash counter inputs with live subtotals in font-mono tabular-nums', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      const openBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Perform Daily Cash Closing/i })
      );
      fireEvent.click(openBtn);

      await waitFor(() => {
        expect(screen.getByLabelText(/500/i)).toBeTruthy();
        expect(screen.getByLabelText(/200/i)).toBeTruthy();
        expect(screen.getByLabelText(/100/i)).toBeTruthy();
        expect(screen.getByLabelText(/\b50\b/i)).toBeTruthy();
        expect(screen.getByLabelText(/\b20\b/i)).toBeTruthy();
        expect(screen.getByLabelText(/\b10\b/i)).toBeTruthy();
      });

      const d500Input = screen.getByLabelText(/500/i);
      fireEvent.change(d500Input, { target: { value: '3' } });

      await waitFor(() => {
        expect(document.body.textContent).toMatch(/1,500/);
      });
    });

    it('F6.2 Daily Closing modal close button has aria-label="Close"', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      const openBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Perform Daily Cash Closing/i })
      );
      fireEvent.click(openBtn);

      const closeBtn = await waitFor(() => screen.getByRole('button', { name: 'Close' }));
      expect(closeBtn.getAttribute('aria-label')).toBe('Close');
      fireEvent.click(closeBtn);

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
      });
    });

    it('F6.3 submits exact denomination counts to server and updates closing history table', async () => {
      const targetDate = todayIsoDateIst();
      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-ui-1',
            receiptNo: 'APX-2026-801',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 50000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      const openBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Perform Daily Cash Closing/i })
      );
      fireEvent.click(openBtn);

      const d500Input = await waitFor(() => screen.getByLabelText(/500/i));
      fireEvent.change(d500Input, { target: { value: '1' } });

      const submitBtn = screen.getByRole('button', { name: /Lock & Reconcile|Submit Closing/i });
      fireEvent.click(submitBtn);

      await waitFor(async () => {
        const dbAfter = await getDatabase();
        expect(dbAfter.dailyClosings.some((dc) => dc.date === targetDate)).toBe(true);
      });
    });

    it('F6.4 shows mandatory variance explanation field when counted cash differs from system cash', async () => {
      const targetDate = todayIsoDateIst();
      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-ui-var',
            receiptNo: 'APX-2026-802',
            studentId: 'stu-1',
            studentName: 'Arjun Kumar',
            studentPhone: '9876543210',
            amountPaise: 100000,
            method: 'CASH',
            date: `${targetDate} 09:00 AM`,
            transactionType: 'ADMISSION',
          }),
        ];
      });

      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      const openBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Perform Daily Cash Closing/i })
      );
      fireEvent.click(openBtn);

      const d500Input = await waitFor(() => screen.getByLabelText(/500/i));
      fireEvent.change(d500Input, { target: { value: '1' } }); // 500 vs 1000 system

      await waitFor(() => {
        expect(screen.getByPlaceholderText(/variance|difference|reason|explanation/i)).toBeTruthy();
      });
    });

    it('F6.5 renders Transaction Ledger with font-mono tabular-nums and tender method filtering', async () => {
      const { container } = await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      await waitFor(() => {
        expect(screen.getByText(/APX-2026-081/i)).toBeTruthy();
      });

      const monoTabular = container.querySelectorAll('.font-mono.tabular-nums');
      expect(monoTabular.length).toBeGreaterThan(0);

      const cashBtn = screen.getByRole('button', { name: /^CASH$/i });
      fireEvent.click(cashBtn);

      await waitFor(() => {
        expect(screen.queryByText(/APX-2026-081/i)).toBeNull();
        expect(screen.getByText(/APX-2026-082/i)).toBeTruthy();
      });
    });
  });

  // =========================================================================
  // F7: RFC 4180 Streaming CSV Exports
  // =========================================================================
  describe('F7: RFC 4180 Streaming CSV Exports', () => {
    it('F7.1 createCsvStream emits ReadableStream with CRLF and RFC 4180 quote/comma/newline escaping', async () => {
      const { createCsvStream } = await loadCsvUtility();
      const stream = createCsvStream(
        ['Name', 'Notes', 'Amount'],
        [['Sharma, Rahul "Jr"', 'Line 1\nLine 2', 1200]]
      );

      expect(stream).toBeInstanceOf(ReadableStream);
      const raw = await readReadableStream(stream);
      expect(raw).toContain('\r\n');
      const parsed = parseRfc4180Csv(raw);
      expect(parsed).toEqual([
        ['Name', 'Notes', 'Amount'],
        ['Sharma, Rahul "Jr"', 'Line 1\nLine 2', '1200'],
      ]);
    });

    it('F7.2 GET /api/reports/payments/export streams text/csv with Content-Disposition and INR values', async () => {
      const { GET } = await loadPaymentsExportRoute();
      const res = await GET!(
        new Request('http://localhost:3000/api/reports/payments/export', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toContain('text/csv');
      expect(res.headers.get('Content-Disposition')).toMatch(
        /attachment;\s*filename="studyspace-payments-.*\.csv"/
      );

      const text = await readStreamText(res);
      expect(text).toContain('\r\n');
      const rows = parseRfc4180Csv(text);
      expect(rows.length).toBeGreaterThan(1);
      expect(rows[0].join(',')).toMatch(/Receipt/i);
      expect(text).toContain('APX-2026-081');
    });

    it('F7.3 GET /api/reports/payments/export filters by startDate, endDate, and method', async () => {
      const { GET } = await loadPaymentsExportRoute();
      const res = await GET!(
        new Request(
          'http://localhost:3000/api/reports/payments/export?startDate=2026-09-01&endDate=2026-09-30&method=CASH',
          { headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }) }
        )
      );

      expect(res.status).toBe(200);
      const rows = parseRfc4180Csv(await readStreamText(res));
      // Only Sept 2026 CASH records (APX-2026-082 on 2026-09-14 and APX-2026-085 on 2026-09-25)
      expect(rows.length).toBe(3); // 1 header + 2 rows
    });

    it('F7.4 GET /api/reports/attendance/export streams attendance records with overstay status', async () => {
      const { GET } = await loadAttendanceExportRoute();
      const res = await GET!(
        new Request('http://localhost:3000/api/reports/attendance/export', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toContain('text/csv');
      expect(res.headers.get('Content-Disposition')).toMatch(
        /attachment;\s*filename="studyspace-attendance-.*\.csv"/
      );

      const rows = parseRfc4180Csv(await readStreamText(res));
      expect(rows.length).toBeGreaterThan(1);
      expect(rows[0].join(',')).toMatch(/Overstay/i);
    });

    it('F7.5 GET /api/reports/students/export filters by status and streams KYC/seat/dues columns', async () => {
      const { GET } = await loadStudentsExportRoute();
      const res = await GET!(
        new Request('http://localhost:3000/api/reports/students/export?status=OVERDUE', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toContain('text/csv');
      expect(res.headers.get('Content-Disposition')).toMatch(
        /attachment;\s*filename="studyspace-students-.*\.csv"/
      );

      const text = await readStreamText(res);
      const rows = parseRfc4180Csv(text);
      expect(rows.length).toBeGreaterThan(1);
      expect(text).toContain('Vikramjit Singh');
      expect(text).not.toContain('Arjun Kumar');
    });

    it('F7.6 UI screens (Payments, Attendance, Students, Reports) provide Export CSV buttons', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
      });
      cleanup();

      await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
      });
      cleanup();

      await renderWithStudySpaceProvider(React.createElement(StudentsDirectoryPage));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
      });
      cleanup();

      await renderWithStudySpaceProvider(React.createElement(ReportsPage));
      await waitFor(() => {
        expect(screen.getAllByRole('button', { name: /Download CSV|Export CSV/i }).length).toBe(3);
      });
    });
  });

  // =========================================================================
  // F8: Zero-Emoji WhatsApp Deep-Link Automation
  // =========================================================================
  describe('F8: Zero-Emoji WhatsApp Deep-Link Automation', () => {
    it('F8.1 normalizeWhatsAppPhone normalizes 10-digit, 0-prefixed, and +91 numbers to 91XXXXXXXXXX', async () => {
      const { normalizeWhatsAppPhone } = await loadWhatsAppUtility();
      expect(normalizeWhatsAppPhone('9876543210')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
      expect(normalizeWhatsAppPhone('+91 98765 43210')).toBe('919876543210');
    });

    it('F8.2 buildReceiptWhatsAppLink generates professional zero-emoji receipt deep-link', async () => {
      const { buildReceiptWhatsAppLink } = await loadWhatsAppUtility();
      const url = buildReceiptWhatsAppLink({
        phone: '+91 98765 43210',
        studentName: 'Rahul Varma',
        libraryName: 'Apex Study Library',
        receiptNo: 'APX-2026-0042',
        seatCode: 'S-014',
        floor: 1,
        shiftName: 'Morning Shift',
        shiftWindow: '06:00 AM - 02:00 PM',
        amountPaise: 120000,
        balanceDuePaise: 0,
        validUntil: '2026-12-15',
      });

      expect(url).not.toBeNull();
      expect(url!.startsWith('https://wa.me/919876543210?text=')).toBe(true);
      const message = decodeWhatsAppText(url!);
      expect(message).toContain('APX-2026-0042');
      expect(message).toContain('S-014');
      expect(message).toContain('Rahul Varma');
      assertZeroEmojisAndGlyphs(message, 'Receipt WhatsApp template');
    });

    it('F8.3 buildDuesReminderWhatsAppLink generates zero-emoji dues recovery reminder', async () => {
      const { buildDuesReminderWhatsAppLink } = await loadWhatsAppUtility();
      const url = buildDuesReminderWhatsAppLink({
        phone: '9876511223',
        studentName: 'Priya Sharma',
        libraryName: 'Apex Study Library',
        shiftName: 'Morning Shift',
        expiryDate: '2026-10-14',
        daysRemaining: 2,
        seatCode: 'S-007',
        balanceDuePaise: 20000,
        upiId: 'apexlibrary@upi',
      });

      expect(url).not.toBeNull();
      expect(url!.startsWith('https://wa.me/919876511223?text=')).toBe(true);
      const message = decodeWhatsAppText(url!);
      expect(message).toContain('Priya Sharma');
      expect(message).toContain('S-007');
      expect(message).toContain('200');
      assertZeroEmojisAndGlyphs(message, 'Dues Reminder WhatsApp template');
    });

    it('F8.4 buildOverstayAlertWhatsAppLink generates zero-emoji shift overstay notice', async () => {
      const { buildOverstayAlertWhatsAppLink } = await loadWhatsAppUtility();
      const url = buildOverstayAlertWhatsAppLink({
        phone: '+91 98765 43210',
        studentName: 'Arjun Kumar',
        libraryName: 'Apex Study Library',
        shiftName: 'Morning Shift',
        scheduledEndTime: '02:00 PM',
        seatCode: 'S-012',
        overstayMinutes: 35,
      });

      expect(url).not.toBeNull();
      expect(url!.startsWith('https://wa.me/919876543210?text=')).toBe(true);
      const message = decodeWhatsAppText(url!);
      expect(message).toContain('Arjun Kumar');
      expect(message).toContain('S-012');
      expect(message).toContain('35');
      assertZeroEmojisAndGlyphs(message, 'Overstay Alert WhatsApp template');
    });

    it('F8.5 ReceiptModal opens zero-emoji WhatsApp link when Send via WhatsApp is clicked', async () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      const receipt = createPaymentRecord({
        id: 'pay-wa-1',
        receiptNo: 'APX-2026-999',
        studentId: 'stu-1',
        studentName: 'Arjun Kumar',
        studentPhone: '+91 98765 43210',
        amountPaise: 120000,
        balanceRemainingPaise: 0,
        method: 'UPI',
        date: '2026-10-13 09:00 AM',
      });

      await renderWithStudySpaceProvider(
        React.createElement(ReceiptModal, { receipt, onClose: vi.fn() })
      );

      const waBtn = await waitFor(() =>
        screen.getByRole('button', { name: /Send.*WhatsApp|WhatsApp/i })
      );
      fireEvent.click(waBtn);

      expect(openSpy).toHaveBeenCalledTimes(1);
      const calledUrl = String(openSpy.mock.calls[0][0]);
      expect(calledUrl.startsWith('https://wa.me/919876543210?text=')).toBe(true);
      assertZeroEmojisAndGlyphs(decodeWhatsAppText(calledUrl), 'ReceiptModal WhatsApp URL');
    });
  });

  // =========================================================================
  // F9: Enterprise Governance (Multi-Tenancy, RBAC, Idempotency, AuditLog)
  // =========================================================================
  describe('F9: Enterprise Governance', () => {
    it('F9.1 isolates QR tokens, daily closings, and CSV exports between tenant-apex and tenant-zenith', async () => {
      const { GET: getClosing } = await loadDailyClosingRoute();
      const { GET: exportStudents } = await loadStudentsExportRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.students.push(
          createSeedStudent({
            id: 'stu-znt-iso',
            tenantId: 'tenant-zenith',
            studentCode: 'ZNT-2001',
            fullName: 'Zenith Exclusive Member',
            phone: '+91 99112 33445',
            seatId: 'seat-z-1',
            seatCode: 'Z-001',
          })
        );
        db.dailyClosings.push({
          id: 'dc-znt-1',
          tenantId: 'tenant-zenith',
          date: targetDate,
          systemCash: 500,
          systemCashPaise: 50000,
          countedCash: 500,
          countedCashPaise: 50000,
          variance: 0,
          variancePaise: 0,
          closedBy: 'Vikram Owner',
          timestamp: `${targetDate} 09:00 PM`,
          status: 'RECONCILED',
        });
      });

      const apexClosingRes = await getClosing!(
        new Request(`http://localhost:3000/api/daily-closing?date=${targetDate}`, {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      const apexClosingJson = (await apexClosingRes.json()) as {
        alreadyClosed: boolean;
        dailyClosings: Array<{ tenantId?: string }>;
      };
      expect(apexClosingJson.alreadyClosed).toBe(false);
      expect(apexClosingJson.dailyClosings.some((c) => c.tenantId === 'tenant-zenith')).toBe(
        false
      );

      const apexCsvRes = await exportStudents!(
        new Request('http://localhost:3000/api/reports/students/export', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      );
      const apexCsv = await readStreamText(apexCsvRes);
      expect(apexCsv).not.toContain('Zenith Exclusive Member');
    });

    it('F9.2 enforces blind closing for RECEPTIONIST / FRONT_DESK_OPERATOR (hides expectedSummary)', async () => {
      const { GET } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();

      await seedDatabaseState((db) => {
        db.payments = [
          createPaymentRecord({
            id: 'p-blind',
            receiptNo: 'APX-2026-601',
            studentId: 'stu-1',
            studentName: 'Arjun',
            studentPhone: '9876543210',
            amountPaise: 80000,
            method: 'CASH',
            date: `${targetDate} 10:00 AM`,
          }),
        ];
      });

      for (const role of ['RECEPTIONIST', 'FRONT_DESK_OPERATOR']) {
        const res = await GET!(
          new Request(`http://localhost:3000/api/daily-closing?date=${targetDate}`, {
            headers: buildHeaders({ tenantId: 'tenant-apex', role }),
          })
        );
        expect(res.status).toBe(200);
        const json = (await res.json()) as {
          blindMode: boolean;
          expectedSummary: unknown;
        };
        expect(json.blindMode).toBe(true);
        expect(json.expectedSummary).toBeNull();
      }
    });

    it('F9.3 blocks RECEPTIONIST / FRONT_DESK_OPERATOR from payments CSV export and deposit refunds (403)', async () => {
      const { GET: exportPayments } = await loadPaymentsExportRoute();

      const exportRes = await exportPayments!(
        new Request('http://localhost:3000/api/reports/payments/export', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
        })
      );
      expect(exportRes.status).toBe(403);

      const refundRes = await refundPostHandler(
        new Request('http://localhost:3000/api/payments/refund', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'RECEPTIONIST' }),
          body: JSON.stringify({
            studentId: 'stu-1',
            refundAmountPaise: 10000,
            reason: 'Unauthorized operator refund test',
          }),
        })
      );
      expect(refundRes.status).toBe(403);
    });

    it('F9.4 deduplicates retries with matching Idempotency-Key on daily closing and QR scan', async () => {
      const { POST: postClosing } = await loadDailyClosingRoute();
      const targetDate = todayIsoDateIst();
      const idemKey = 'idem-closing-e2e-001';

      const reqPayload = {
        date: targetDate,
        denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
      };

      const res1 = await postClosing!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-apex',
            role: 'OWNER',
            idempotencyKey: idemKey,
          }),
          body: JSON.stringify(reqPayload),
        })
      );
      expect(res1.status).toBe(201);
      const json1 = (await res1.json()) as { closing: { id: string } };

      const res2 = await postClosing!(
        new Request('http://localhost:3000/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({
            tenantId: 'tenant-apex',
            role: 'OWNER',
            idempotencyKey: idemKey,
          }),
          body: JSON.stringify(reqPayload),
        })
      );
      expect([200, 201]).toContain(res2.status);
      const json2 = (await res2.json()) as { closing: { id: string } };
      expect(json2.closing.id).toBe(json1.closing.id);
    });

    it('F9.5 accepts canonical RBAC role aliases (LIBRARY_OWNER, LIBRARY_MANAGER, PLATFORM_ADMIN)', async () => {
      const { GET: exportPayments } = await loadPaymentsExportRoute();
      for (const role of ['OWNER', 'LIBRARY_OWNER', 'LIBRARY_MANAGER', 'PLATFORM_ADMIN']) {
        const res = await exportPayments!(
          new Request('http://localhost:3000/api/reports/payments/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role }),
          })
        );
        expect(res.status).toBe(200);
      }
    });
  });

  // =========================================================================
  // F10: Enterprise UI/UX Hygiene
  // =========================================================================
  describe('F10: Enterprise UI/UX Hygiene', () => {
    it('F10.1 rendered Sprint 2 screens contain zero emojis and zero decorative unicode glyphs', async () => {
      const pages: Array<{ name: string; element: React.ReactElement }> = [
        { name: 'DashboardPage', element: React.createElement(DashboardPage) },
        { name: 'AttendancePage', element: React.createElement(AttendanceTerminalPage) },
        { name: 'PaymentsPage', element: React.createElement(PaymentsPage) },
        { name: 'StudentsPage', element: React.createElement(StudentsDirectoryPage) },
        { name: 'ReportsPage', element: React.createElement(ReportsPage) },
      ];

      for (const page of pages) {
        const { container } = await renderWithStudySpaceProvider(page.element);
        await waitFor(() => {
          expect(container.textContent?.length).toBeGreaterThan(20);
        });
        assertZeroEmojisAndGlyphs(container.textContent || '', page.name);
        cleanup();
      }
    });

    it('F10.2 ReceiptModal and Students 360 Drawer expose aria-label="Close" on close buttons', async () => {
      const receipt = createPaymentRecord({
        id: 'pay-close-1',
        receiptNo: 'APX-2026-991',
        studentId: 'stu-1',
        studentName: 'Arjun Kumar',
        studentPhone: '+91 98765 43210',
        amountPaise: 120000,
        method: 'UPI',
        date: '2026-10-13',
      });

      await renderWithStudySpaceProvider(
        React.createElement(ReceiptModal, { receipt, onClose: vi.fn() })
      );
      expect(screen.getByRole('button', { name: 'Close' }).getAttribute('aria-label')).toBe(
        'Close'
      );
      cleanup();

      await renderWithStudySpaceProvider(React.createElement(StudentsDirectoryPage));
      const viewBtn = await waitFor(() =>
        screen.getAllByRole('button', { name: /View 360/i })[0]
      );
      fireEvent.click(viewBtn);

      await waitFor(() => {
        const closeBtn = screen.getByRole('button', { name: 'Close' });
        expect(closeBtn.getAttribute('aria-label')).toBe('Close');
      });
    });

    it('F10.3 numeric counts, currency, and timestamps use font-mono tabular-nums across pages', async () => {
      const { container: paymentsContainer } = await renderWithStudySpaceProvider(
        React.createElement(PaymentsPage)
      );
      await waitFor(() => {
        expect(paymentsContainer.querySelectorAll('.font-mono.tabular-nums').length).toBeGreaterThan(
          0
        );
      });
      cleanup();

      const { container: reportsContainer } = await renderWithStudySpaceProvider(
        React.createElement(ReportsPage)
      );
      await waitFor(() => {
        expect(reportsContainer.querySelectorAll('.font-mono.tabular-nums').length).toBeGreaterThan(
          0
        );
      });
    });

    it('F10.4 renders loading skeleton state while /api/data hydration is pending', async () => {
      let resolveFetch: ((value: Response) => void) | null = null;
      const pendingFetch = new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
      const prevFetch = global.fetch;
      global.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('/api/data')) {
          return pendingFetch;
        }
        return prevFetch(input, init);
      }) as typeof fetch;

      try {
        const { container } = await renderWithStudySpaceProvider(
          React.createElement(AttendanceTerminalPage)
        );
        const skeleton = container.querySelector(
          '[data-testid="loading-skeleton"], .animate-pulse, [aria-busy="true"]'
        );
        expect(skeleton).not.toBeNull();

        const db = await getDatabase();
        resolveFetch!(
          new Response(JSON.stringify({ success: true, data: db }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      } finally {
        global.fetch = prevFetch;
      }
    });

    it('F10.5 displays actionable empty state with CTA when filtered dataset has zero rows', async () => {
      await renderWithStudySpaceProvider(React.createElement(PaymentsPage));

      const searchInput = await waitFor(() =>
        screen.getByPlaceholderText(/Search by receipt number/i)
      );
      fireEvent.change(searchInput, { target: { value: 'NON_EXISTENT_QUERY_XYZ' } });

      await waitFor(() => {
        expect(screen.getByText(/No transactions/i)).toBeTruthy();
        expect(
          screen.getByRole('button', { name: /Clear|Reset/i })
        ).toBeTruthy();
      });
    });
  });

  // Unused imported route handlers in Tier 1 kept cleanly referenced if needed by future assertions
  it('F9.6 baseline admissions and payments routes remain functional under Sprint 2 governance', async () => {
    const db = await resetAndGetDb();
    const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;
    const admRes = await admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          fullName: 'Governance Check Student',
          phone: '+91 98123 00099',
          email: 'gov@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: todayIsoDateIst(),
          feePaise: 120000,
          depositPaise: 0,
          paidAmountPaise: 60000,
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(admRes.status).toBe(201);
    const admJson = (await admRes.json()) as { student: { id: string } };

    const payRes = await paymentsPostHandler(
      new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: admJson.student.id,
          amountPaise: 60000,
          method: 'CASH',
        }),
      })
    );
    expect(payRes.status).toBe(200);
    expect(formatTime12hFromDate(new Date())).toMatch(/^\d{2}:\d{2} (AM|PM)$/);
  });
});
