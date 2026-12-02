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
  createPaymentRecord,
  createSeedStudent,
  decodeWhatsAppText,
  ExtendedAuditLog,
  installSprint2FetchBridge,
  loadAttendanceExportRoute,
  loadAttendanceRoute,
  loadDailyClosingRoute,
  loadOverstayEngine,
  loadPaymentsExportRoute,
  loadQrScanRoute,
  loadQrTerminalModal,
  loadQrTokenRoute,
  loadStudentsExportRoute,
  loadWhatsAppUtility,
  offsetIstDate,
  parseRfc4180Csv,
  readStreamText,
  renderWithStudySpaceProvider,
  seedDatabaseState,
  todayIsoDateIst,
} from './helpers';

describe('Tier 4: Sprint 2 End-to-End Real-World Operational Workloads', () => {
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

  it('T4.1 Scenario 1: Full Front-Desk Morning-to-Night Operational Lifecycle', async () => {
    const { GET: getQrToken } = await loadQrTokenRoute();
    const { POST: postQrScan } = await loadQrScanRoute();
    const { POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const { GET: exportAttendance } = await loadAttendanceExportRoute();
    const { GET: exportStudents } = await loadStudentsExportRoute();
    const { buildOverstayAlertWhatsAppLink } = await loadWhatsAppUtility();

    const today = todayIsoDateIst();
    const dbInitial = await getDatabase();
    const vacantSeat = dbInitial.seats.find((s) => s.status === 'AVAILABLE')!;

    // 1. Admit student with partial CASH payment (Fee 1200 + Deposit 200, Paid 1000 CASH)
    const admRes = await admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          fullName: 'Siddharth Verma',
          phone: '+91 98111 33445',
          email: 'sid.verma@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: today,
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 100000,
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(admRes.status).toBe(201);
    const { student } = (await admRes.json()) as { student: { id: string; studentCode: string } };

    // 2. Issue rotating QR token and punch student IN
    const qrRes = await getQrToken!(
      new Request('http://localhost:3000/api/attendance/qr-token', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
      })
    );
    const { token } = (await qrRes.json()) as { token: string };

    const checkInRes = await postQrScan!(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
        body: JSON.stringify({ token, studentCode: student.studentCode, action: 'CHECK_IN' }),
      })
    );
    expect(checkInRes.status).toBe(200);

    // 3. Simulate overstay by backdating session date, then verify GET /api/attendance + WA Alert
    await seedDatabaseState((db) => {
      const sess = db.activeSessions.find((s) => s.studentId === student.id);
      if (sess) sess.date = offsetIstDate(-1);
    });

    const { GET: attendanceGetHandler } = await loadAttendanceRoute();
    const attRes = await attendanceGetHandler!(
      new Request('http://localhost:3000/api/attendance', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    const attJson = (await attRes.json()) as {
      activeSessions: Array<{ studentId: string; isOverstaying?: boolean; overstayMinutes?: number }>;
    };
    const sidSession = attJson.activeSessions.find((s) => s.studentId === student.id)!;
    expect(sidSession.isOverstaying).toBe(true);

    const waAlert = buildOverstayAlertWhatsAppLink({
      phone: '+91 98111 33445',
      studentName: 'Siddharth Verma',
      libraryName: 'Apex Study Library',
      shiftName: 'Morning Shift',
      scheduledEndTime: '02:00 PM',
      seatCode: vacantSeat.seatCode,
      overstayMinutes: sidSession.overstayMinutes ?? 60,
    });
    expect(waAlert).not.toBeNull();
    assertZeroEmojisAndGlyphs(decodeWhatsAppText(waAlert!), 'T4.1 Overstay Alert');

    // 4. QR Check-Out
    const checkOutRes = await postQrScan!(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
        body: JSON.stringify({ token, studentId: student.id, action: 'CHECK_OUT' }),
      })
    );
    expect(checkOutRes.status).toBe(200);

    // 5. Collect remaining 400 INR dues in CASH
    const duesRes = await paymentsPostHandler(
      new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: student.id,
          amountPaise: 40000,
          method: 'CASH',
        }),
      })
    );
    expect(duesRes.status).toBe(200);

    // 6. End-of-day Cash Closing: 1400 INR (2*500 + 2*200)
    const closingRes = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 },
        }),
      })
    );
    expect(closingRes.status).toBe(201);
    const closingJson = (await closingRes.json()) as {
      closing: { systemCashPaise: number; variancePaise: number; status: string };
    };
    expect(closingJson.closing.systemCashPaise).toBe(140000);
    expect(closingJson.closing.variancePaise).toBe(0);
    expect(closingJson.closing.status).toBe('RECONCILED');

    // 7. Export all 3 streaming CSVs & verify AuditLog
    const [pCsv, aCsv, sCsv] = await Promise.all([
      readStreamText(
        await exportPayments!(
          new Request('http://localhost/api/reports/payments/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        )
      ),
      readStreamText(
        await exportAttendance!(
          new Request('http://localhost/api/reports/attendance/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        )
      ),
      readStreamText(
        await exportStudents!(
          new Request('http://localhost/api/reports/students/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        )
      ),
    ]);

    expect(pCsv).toContain('Siddharth Verma');
    expect(aCsv).toContain('Siddharth Verma');
    expect(sCsv).toContain('Siddharth Verma');

    const dbFinal = await getDatabase();
    const auditLogs = (dbFinal.auditLogs as ExtendedAuditLog[] | undefined) || [];
    expect(auditLogs.some((a) => a.action === 'DAILY_CLOSING_COMMITTED')).toBe(true);
  });

  it('T4.2 Scenario 2: Night-Owl Midnight-Crossing Shift Lifecycle', async () => {
    const { calculateSessionOverstay } = await loadOverstayEngine();
    const { buildOverstayAlertWhatsAppLink } = await loadWhatsAppUtility();
    const { GET: exportAttendance } = await loadAttendanceExportRoute();

    const nightShift = { startTime: '22:00', endTime: '06:00', crossesMidnight: true };
    const onTimeCheck = calculateSessionOverstay({
      checkInDate: '2026-10-13',
      checkInTime: '22:15',
      shift: nightShift,
      now: new Date('2026-10-14T05:50:00+05:30'),
    });
    expect(onTimeCheck.status).toBe('ON_TIME');

    const criticalCheck = calculateSessionOverstay({
      checkInDate: '2026-10-13',
      checkInTime: '22:15',
      shift: nightShift,
      now: new Date('2026-10-14T06:50:00+05:30'),
    });
    expect(criticalCheck.status).toBe('CRITICAL_OVERSTAY');
    expect(criticalCheck.overstayMinutes).toBe(50);

    const waUrl = buildOverstayAlertWhatsAppLink({
      phone: '+91 98111 44556',
      studentName: 'Neha NightOwl',
      libraryName: 'Apex Study Library',
      shiftName: 'Night Owl Shift',
      scheduledEndTime: '06:00 AM',
      seatCode: 'S-019',
      overstayMinutes: criticalCheck.overstayMinutes,
    });
    expect(waUrl).not.toBeNull();
    assertZeroEmojisAndGlyphs(decodeWhatsAppText(waUrl!), 'T4.2 Night Owl WA');

    await seedDatabaseState((db) => {
      db.shifts.push({
        id: 'shift-night',
        name: 'Night Owl Shift',
        code: 'NIGHT',
        startTime: '22:00',
        endTime: '06:00',
        crossesMidnight: true,
      });
      db.attendance.push({
        id: 'att-night-wl',
        tenantId: 'tenant-apex',
        studentId: 'stu-night-wl',
        studentName: 'Neha NightOwl',
        studentPhone: '+91 98111 44556',
        seatCode: 'S-019',
        shiftId: 'shift-night',
        shiftName: 'Night Owl Shift',
        type: 'CHECK_IN',
        timestamp: '10:15 PM',
        date: '2026-10-13',
      });
    });

    const csvText = await readStreamText(
      await exportAttendance!(
        new Request('http://localhost:3000/api/reports/attendance/export', {
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        })
      )
    );
    expect(csvText).toContain('Neha NightOwl');
  });

  it('T4.3 Scenario 3: Multi-Tenant Isolation & Blind-Closing RBAC Workflow', async () => {
    const { GET: getClosing, POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const { GET: getToken } = await loadQrTokenRoute();
    const { POST: postScan } = await loadQrScanRoute();
    const today = todayIsoDateIst();

    await seedDatabaseState((db) => {
      db.payments = [
        createPaymentRecord({
          id: 'p-t43-apx',
          tenantId: 'tenant-apex',
          receiptNo: 'APX-2026-960',
          studentId: 'stu-1',
          studentName: 'Arjun',
          studentPhone: '9876543210',
          amountPaise: 100000,
          method: 'CASH',
          date: `${today} 10:00 AM`,
        }),
      ];
      db.students.push(
        createSeedStudent({
          id: 'stu-znt-t43',
          tenantId: 'tenant-zenith',
          studentCode: 'ZNT-9430',
          fullName: 'Zenith Isolated Member',
          phone: '+91 99111 94300',
        })
      );
    });

    // Receptionist blind closing check
    const blindRes = await getClosing!(
      new Request(`http://localhost:3000/api/daily-closing?date=${today}`, {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
      })
    );
    const blindJson = (await blindRes.json()) as { blindMode: boolean; expectedSummary: unknown };
    expect(blindJson.blindMode).toBe(true);
    expect(blindJson.expectedSummary).toBeNull();

    // Receptionist blocked from payments export
    expect(
      (
        await exportPayments!(
          new Request('http://localhost:3000/api/reports/payments/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
          })
        )
      ).status
    ).toBe(403);

    // Receptionist commits blind closing with variance
    const closeRes = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({
          tenantId: 'tenant-apex',
          role: 'FRONT_DESK_OPERATOR',
          userId: 'usr-apex-recp',
          userName: 'Rahul Operator',
        }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 1, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 }, // 900 INR
          reason: 'Authorized water dispenser cash payout',
        }),
      })
    );
    expect(closeRes.status).toBe(201);

    // Owner reviews closing + exports payments
    const ownerView = await getClosing!(
      new Request(`http://localhost:3000/api/daily-closing?date=${today}`, {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'LIBRARY_OWNER' }),
      })
    );
    const ownerJson = (await ownerView.json()) as { alreadyClosed: boolean };
    expect(ownerJson.alreadyClosed).toBe(true);

    // Cross-tenant QR scan blocked (Zenith token on Apex)
    const { token: zenithToken } = (await (
      await getToken!(
        new Request('http://localhost:3000/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-zenith', role: 'OWNER' }),
        })
      )
    ).json()) as { token: string };

    const crossScan = await postScan!(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({ token: zenithToken, studentId: 'stu-7' }),
      })
    );
    expect(crossScan.status).toBe(403);
  });

  it('T4.4 Scenario 4: Financial Integrity End-of-Day Reconciliation', async () => {
    const { POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const today = todayIsoDateIst();

    const dbInit = await getDatabase();
    const seat = dbInit.seats.find((s) => s.status === 'AVAILABLE')!;

    // Cash admission (1200 paid, 200 due)
    const admRes = await admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          fullName: 'Financial Integrity User',
          phone: '+91 98111 66778',
          email: 'fin@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: seat.id,
          startDate: today,
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 120000,
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(admRes.status).toBe(201);
    const { student } = (await admRes.json()) as { student: { id: string } };

    // Cash dues (400 INR total: pay 200 remaining + 200 extra or seed) -> pay 400 INR via payments
    const payRes = await paymentsPostHandler(
      new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: student.id,
          amountPaise: 40000,
          method: 'CASH',
        }),
      })
    );
    expect(payRes.status).toBe(200);

    // Cash deposit refund (200 INR) -> System Cash = 120000 + 40000 - 20000 = 140000 paise
    const refRes = await refundPostHandler(
      new Request('http://localhost:3000/api/payments/refund', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: student.id,
          refundAmountPaise: 20000,
          method: 'CASH',
          reason: 'Refunded security deposit in cash',
        }),
      })
    );
    expect(refRes.status).toBe(200);

    // Reject < 10 char variance reason
    const rejected = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 }, // 1200 vs 1400
          reason: 'short',
        }),
      })
    );
    expect(rejected.status).toBe(400);

    // Accept valid >= 10 char reason
    const accepted = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 }, // 1200 INR
          reason: 'Authorized petty cash expense for stationery',
        }),
      })
    );
    expect(accepted.status).toBe(201);
    const closingJson = (await accepted.json()) as {
      closing: { systemCashPaise: number; variancePaise: number; status: string };
    };
    expect(closingJson.closing.systemCashPaise).toBe(140000);
    expect(closingJson.closing.variancePaise).toBe(-20000);
    expect(closingJson.closing.status).toBe('VARIANCE_FLAGGED');

    // Duplicate rejected with 409
    const dup = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 },
        }),
      })
    );
    expect(dup.status).toBe(409);

    // Verify Payments CSV audit rows
    const csvRows = parseRfc4180Csv(
      await readStreamText(
        await exportPayments!(
          new Request(
            `http://localhost:3000/api/reports/payments/export?startDate=${today}&endDate=${today}`,
            { headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }) }
          )
        )
      )
    );
    expect(csvRows.length).toBeGreaterThanOrEqual(4); // header + 3 txns
  });

  it('T4.5 Scenario 5: Interactive Sprint 2 UI End-to-End Flow across Pages', async () => {
    const pastDate = offsetIstDate(-1);
    const today = todayIsoDateIst();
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
      db.payments = [
        createPaymentRecord({
          id: 'p-t45',
          receiptNo: 'APX-2026-970',
          studentId: 'stu-1',
          studentName: 'Arjun Kumar',
          studentPhone: '+91 98765 43210',
          amountPaise: 50000,
          method: 'CASH',
          date: `${today} 09:30 AM`,
        }),
      ];
    });

    // 1. AttendancePage + Overstaying filter + Export CSV button
    await renderWithStudySpaceProvider(React.createElement(AttendanceTerminalPage));
    const overstayBtn = await waitFor(() =>
      screen.getByRole('button', { name: /Overstaying\s*\(1\)/i })
    );
    fireEvent.click(overstayBtn);
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
    cleanup();

    // 2. QrTerminalModal
    const QrTerminalModal = await loadQrTerminalModal();
    await renderWithStudySpaceProvider(
      React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
    );
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    });
    cleanup();

    // 3. PaymentsPage + 6-denomination counter submission
    await renderWithStudySpaceProvider(React.createElement(PaymentsPage));
    fireEvent.click(
      await waitFor(() => screen.getByRole('button', { name: /Perform Daily Cash Closing/i }))
    );
    fireEvent.change(await waitFor(() => screen.getByLabelText(/500/i)), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lock & Reconcile|Submit Closing/i }));
    await waitFor(async () => {
      const dbAfter = await getDatabase();
      expect(dbAfter.dailyClosings.some((dc) => dc.date === today)).toBe(true);
    });
    cleanup();

    // 4. StudentsPage & ReportsPage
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

  it('T4.6 Scenario 6: Cross-Screen Enterprise UI/UX & Accessibility Compliance Sweep', async () => {
    const screens: Array<{ name: string; el: React.ReactElement }> = [
      { name: 'Dashboard', el: React.createElement(DashboardPage) },
      { name: 'Attendance', el: React.createElement(AttendanceTerminalPage) },
      { name: 'Payments', el: React.createElement(PaymentsPage) },
      { name: 'Students', el: React.createElement(StudentsDirectoryPage) },
      { name: 'Reports', el: React.createElement(ReportsPage) },
    ];

    for (const s of screens) {
      const { container } = await renderWithStudySpaceProvider(s.el);
      await waitFor(() => {
        expect(container.textContent?.length).toBeGreaterThan(20);
      });
      assertZeroEmojisAndGlyphs(container.textContent || '', s.name);
      expect(container.querySelectorAll('.font-mono.tabular-nums').length).toBeGreaterThan(0);
      cleanup();
    }

    const receipt = createPaymentRecord({
      id: 'p-sweep',
      receiptNo: 'APX-2026-990',
      studentId: 'stu-1',
      studentName: 'Arjun Kumar',
      studentPhone: '+91 98765 43210',
      amountPaise: 120000,
      method: 'UPI',
      date: '2026-10-13',
    });
    const { container: modalContainer } = await renderWithStudySpaceProvider(
      React.createElement(ReceiptModal, { receipt, onClose: vi.fn() })
    );
    expect(screen.getByRole('button', { name: 'Close' }).getAttribute('aria-label')).toBe('Close');
    assertZeroEmojisAndGlyphs(modalContainer.textContent || '', 'ReceiptModal');
  });
});
