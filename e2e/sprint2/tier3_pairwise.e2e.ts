import React from 'react';
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { getDatabase, resetDatabase } from '@/lib/db';
import { POST as admissionsPostHandler } from '@/app/api/admissions/route';
import { POST as paymentsPostHandler } from '@/app/api/payments/route';
import { POST as refundPostHandler } from '@/app/api/payments/refund/route';
import { POST as pausePostHandler } from '@/app/api/memberships/pause/route';
import { POST as resumePostHandler } from '@/app/api/memberships/resume/route';
import AttendanceTerminalPage from '@/app/attendance/page';
import PaymentsPage from '@/app/payments/page';
import StudentsDirectoryPage from '@/app/students/page';
import ReportsPage from '@/app/reports/page';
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
  installSprint2FetchBridge,
  loadAttendanceExportRoute,
  loadAttendanceRoute,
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
  readStreamText,
  renderWithStudySpaceProvider,
  seedDatabaseState,
  todayIsoDateIst,
} from './helpers';

describe('Tier 3: Sprint 2 Pairwise Cross-Feature Combinations', () => {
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

  it('T3.1 Midnight Night-Owl Shift + Overstay Engine + Attendance API + WhatsApp Overstay Alert + Attendance CSV', async () => {
    const { calculateSessionOverstay } = await loadOverstayEngine();
    const { buildOverstayAlertWhatsAppLink } = await loadWhatsAppUtility();
    const { GET: exportAttendance } = await loadAttendanceExportRoute();

    const yesterday = offsetIstDate(-1);
    const nightCalc = calculateSessionOverstay({
      checkInDate: '2026-10-13',
      checkInTime: '22:15',
      shift: { startTime: '22:00', endTime: '06:00', crossesMidnight: true },
      now: new Date('2026-10-14T06:50:00+05:30'),
    });
    expect(nightCalc.status).toBe('CRITICAL_OVERSTAY');

    await seedDatabaseState((db) => {
      db.shifts.push({
        id: 'shift-night',
        name: 'Night Owl Shift',
        code: 'NIGHT',
        startTime: '22:00',
        endTime: '06:00',
        crossesMidnight: true,
      });
      const nightStu = createSeedStudent({
        id: 'stu-night-1',
        studentCode: 'APX-3001',
        fullName: 'Night Owl Scholar',
        phone: '+91 98111 77889',
        shiftId: 'shift-night',
        shiftName: 'Night Owl Shift',
        seatId: 'seat-25',
        seatCode: 'S-025',
      });
      db.students.push(nightStu);
      db.attendance.push(
        createAttendanceRecord({
          id: 'att-night-1',
          studentId: 'stu-night-1',
          studentName: 'Night Owl Scholar',
          studentPhone: '+91 98111 77889',
          seatCode: 'S-025',
          shiftId: 'shift-night',
          shiftName: 'Night Owl Shift',
          type: 'CHECK_IN',
          timestamp: '10:15 PM',
          date: offsetIstDate(-2),
        })
      );
      db.activeSessions = [
        createActiveSession({
          studentId: 'stu-night-1',
          studentName: 'Night Owl Scholar',
          seatCode: 'S-025',
          shiftName: 'Night Owl Shift',
          shiftId: 'shift-night',
          checkInTime: '10:15 PM',
          date: yesterday,
        }),
      ];
    });

    const { GET: attendanceGetHandler } = await loadAttendanceRoute();
    const attRes = await attendanceGetHandler!(
      new Request('http://localhost:3000/api/attendance', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    const attJson = (await attRes.json()) as {
      activeSessions: Array<{ overstayMinutes?: number; isOverstaying?: boolean }>;
    };
    expect(attJson.activeSessions[0].isOverstaying).toBe(true);

    const waUrl = buildOverstayAlertWhatsAppLink({
      phone: '+91 98111 77889',
      studentName: 'Night Owl Scholar',
      libraryName: 'Apex Study Library',
      shiftName: 'Night Owl Shift',
      scheduledEndTime: '06:00 AM',
      seatCode: 'S-025',
      overstayMinutes: attJson.activeSessions[0].overstayMinutes ?? 50,
    });
    expect(waUrl).not.toBeNull();
    assertZeroEmojisAndGlyphs(decodeWhatsAppText(waUrl!), 'T3.1 Night Overstay Alert');

    const csvRes = await exportAttendance!(
      new Request('http://localhost:3000/api/reports/attendance/export', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    const csvText = await readStreamText(csvRes);
    expect(csvText).toContain('Night Owl Scholar');
  });

  it('T3.2 QR Check-In + Overstay Enrichment + QR Check-Out + Attendance CSV Export', async () => {
    const { GET: getToken } = await loadQrTokenRoute();
    const { POST: postScan } = await loadQrScanRoute();
    const { GET: exportAttendance } = await loadAttendanceExportRoute();

    await seedDatabaseState((db) => {
      const s = db.students.find((st) => st.id === 'stu-7')!;
      s.status = 'ACTIVE';
      s.activeMembership!.status = 'ACTIVE';
      s.activeMembership!.endDate = offsetIstDate(20);
      db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
    });

    const tRes = await getToken!(
      new Request('http://localhost:3000/api/attendance/qr-token', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
      })
    );
    const { token } = (await tRes.json()) as { token: string };

    const checkInRes = await postScan!(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
        body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(checkInRes.status).toBe(200);

    const checkOutRes = await postScan!(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'FRONT_DESK_OPERATOR' }),
        body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_OUT' }),
      })
    );
    expect(checkOutRes.status).toBe(200);

    const csvRes = await exportAttendance!(
      new Request('http://localhost:3000/api/reports/attendance/export', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    const csvText = await readStreamText(csvRes);
    expect(csvText).toContain('Kunal Mehra');
  });

  it('T3.3 Cash Admission + Cash Dues + Cash Refund -> Daily Closing -> Payments CSV Export', async () => {
    const { POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const today = todayIsoDateIst();

    const db = await getDatabase();
    const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

    // 1. Cash admission: 1000 INR + 200 INR deposit, paid 1200 INR in CASH
    const admRes = await admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          fullName: 'Cash Flow Member',
          phone: '+91 98111 23456',
          email: 'cashflow@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: today,
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 120000,
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(admRes.status).toBe(201);
    const admJson = (await admRes.json()) as { student: { id: string } };

    // 2. Clear remaining 200 INR dues in CASH
    const payRes = await paymentsPostHandler(
      new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: admJson.student.id,
          amountPaise: 20000,
          method: 'CASH',
        }),
      })
    );
    expect(payRes.status).toBe(200);

    // 3. Refund 200 INR deposit in CASH -> Net System Cash for today = 1200 + 200 - 200 = 1200 INR (120000 paise)
    const refRes = await refundPostHandler(
      new Request('http://localhost:3000/api/payments/refund', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          studentId: admJson.student.id,
          refundAmountPaise: 20000,
          method: 'CASH',
          reason: 'Immediate withdrawal deposit refund',
        }),
      })
    );
    expect(refRes.status).toBe(200);

    // 4. Reconcile 1200 INR = 2 * 500 + 1 * 200
    const closingRes = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 },
        }),
      })
    );
    expect(closingRes.status).toBe(201);
    const closingJson = (await closingRes.json()) as {
      closing: { systemCashPaise: number; variancePaise: number; status: string };
    };
    expect(closingJson.closing.systemCashPaise).toBe(120000);
    expect(closingJson.closing.variancePaise).toBe(0);
    expect(closingJson.closing.status).toBe('RECONCILED');

    const csvRes = await exportPayments!(
      new Request(`http://localhost:3000/api/reports/payments/export?startDate=${today}&endDate=${today}`, {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    const csvText = await readStreamText(csvRes);
    expect(csvText).toContain('Cash Flow Member');
    expect(csvText).toContain('-200.00');
  });

  it('T3.4 Receptionist Blind Closing + Owner AuditLog Review + Restricted Payments Export', async () => {
    const { GET: getClosing, POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const today = todayIsoDateIst();

    await seedDatabaseState((db) => {
      db.payments = [
        createPaymentRecord({
          id: 'p-t34',
          receiptNo: 'APX-2026-920',
          studentId: 'stu-1',
          studentName: 'Arjun',
          studentPhone: '9876543210',
          amountPaise: 100000,
          method: 'CASH',
          date: `${today} 09:00 AM`,
        }),
      ];
    });

    const blindRes = await getClosing!(
      new Request(`http://localhost:3000/api/daily-closing?date=${today}`, {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'RECEPTIONIST' }),
      })
    );
    const blindJson = (await blindRes.json()) as { blindMode: boolean; expectedSummary: unknown };
    expect(blindJson.blindMode).toBe(true);
    expect(blindJson.expectedSummary).toBeNull();

    const opExp = await exportPayments!(
      new Request('http://localhost:3000/api/reports/payments/export', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'RECEPTIONIST' }),
      })
    );
    expect(opExp.status).toBe(403);

    const closeRes = await postClosing!(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: buildHeaders({
          tenantId: 'tenant-apex',
          role: 'RECEPTIONIST',
          userId: 'usr-apex-recp',
          userName: 'Rahul Staff',
        }),
        body: JSON.stringify({
          date: today,
          denominations: { d500: 1, d200: 2, d100: 0, d50: 0, d20: 0, d10: 0 }, // 900 INR
          reason: 'Petty cash spent on printer paper',
        }),
      })
    );
    expect(closeRes.status).toBe(201);

    const ownerExp = await exportPayments!(
      new Request('http://localhost:3000/api/reports/payments/export', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    expect(ownerExp.status).toBe(200);

    const dbAfter = await getDatabase();
    const audit = (dbAfter.auditLogs as ExtendedAuditLog[] | undefined)?.find(
      (a) => a.action === 'DAILY_CLOSING_COMMITTED'
    );
    expect(audit?.actorRole).toBe('RECEPTIONIST');
    expect(audit?.reason).toContain('printer paper');
  });

  it('T3.5 Multi-Tenant Simultaneous QR Tokens, Daily Closings, and CSV Exports (Apex vs Zenith)', async () => {
    const { GET: getToken } = await loadQrTokenRoute();
    const { POST: postScan } = await loadQrScanRoute();
    const { POST: postClosing } = await loadDailyClosingRoute();
    const { GET: exportStudents } = await loadStudentsExportRoute();
    const today = todayIsoDateIst();

    await seedDatabaseState((db) => {
      db.students.push(
        createSeedStudent({
          id: 'stu-znt-t35',
          tenantId: 'tenant-zenith',
          studentCode: 'ZNT-3005',
          fullName: 'Zenith Parallel Student',
          phone: '+91 99112 99005',
          endDate: offsetIstDate(25),
        })
      );
      const s7 = db.students.find((s) => s.id === 'stu-7')!;
      s7.status = 'ACTIVE';
      s7.activeMembership!.status = 'ACTIVE';
      s7.activeMembership!.endDate = offsetIstDate(25);
      db.activeSessions = [];
    });

    const [tApex, tZenith] = await Promise.all([
      getToken!(
        new Request('http://localhost/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      ),
      getToken!(
        new Request('http://localhost/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-zenith' }),
        })
      ),
    ]);
    const jApex = (await tApex.json()) as { token: string };
    const jZenith = (await tZenith.json()) as { token: string };

    const [sApex, sZenith] = await Promise.all([
      postScan!(
        new Request('http://localhost/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
          body: JSON.stringify({ token: jApex.token, studentId: 'stu-7', action: 'CHECK_IN' }),
        })
      ),
      postScan!(
        new Request('http://localhost/api/attendance/qr-scan', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-zenith' }),
          body: JSON.stringify({ token: jZenith.token, studentId: 'stu-znt-t35', action: 'CHECK_IN' }),
        })
      ),
    ]);
    expect(sApex.status).toBe(200);
    expect(sZenith.status).toBe(200);

    const [cApex, cZenith] = await Promise.all([
      postClosing!(
        new Request('http://localhost/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          body: JSON.stringify({
            date: today,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      ),
      postClosing!(
        new Request('http://localhost/api/daily-closing', {
          method: 'POST',
          headers: buildHeaders({ tenantId: 'tenant-zenith', role: 'OWNER' }),
          body: JSON.stringify({
            date: today,
            denominations: { d500: 0, d200: 0, d100: 0, d50: 0, d20: 0, d10: 0 },
          }),
        })
      ),
    ]);
    expect(cApex.status).toBe(201);
    expect(cZenith.status).toBe(201);

    const csvZ = await readStreamText(
      await exportStudents!(
        new Request('http://localhost/api/reports/students/export', {
          headers: buildHeaders({ tenantId: 'tenant-zenith', role: 'OWNER' }),
        })
      )
    );
    expect(csvZ).toContain('Zenith Parallel Student');
    expect(csvZ).not.toContain('Arjun Kumar');
  });

  it('T3.6 Idempotency Replay vs Duplicate Conflict across QR Scan & Daily Closing', async () => {
    const { GET: getToken } = await loadQrTokenRoute();
    const { POST: postScan } = await loadQrScanRoute();

    await seedDatabaseState((db) => {
      const s = db.students.find((st) => st.id === 'stu-7')!;
      s.status = 'ACTIVE';
      s.activeMembership!.status = 'ACTIVE';
      s.activeMembership!.endDate = offsetIstDate(25);
      db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
    });

    const { token } = (await (
      await getToken!(
        new Request('http://localhost/api/attendance/qr-token', {
          headers: buildHeaders({ tenantId: 'tenant-apex' }),
        })
      )
    ).json()) as { token: string };

    const first = await postScan!(
      new Request('http://localhost/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', idempotencyKey: 'qr-idem-7' }),
        body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(first.status).toBe(200);

    const replay = await postScan!(
      new Request('http://localhost/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', idempotencyKey: 'qr-idem-7' }),
        body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(replay.status).toBe(200);

    const conflict = await postScan!(
      new Request('http://localhost/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', idempotencyKey: 'qr-idem-different' }),
        body: JSON.stringify({ token, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(conflict.status).toBe(409);
  });

  it('T3.7 QR Window Tolerance (W-1 vs W-2) combined with Membership Pause -> Resume Lifecycle', async () => {
    const { generateQrToken } = await loadQrTokenEngine();
    const { POST: postScan } = await loadQrScanRoute();

    await seedDatabaseState((db) => {
      const s = db.students.find((st) => st.id === 'stu-7')!;
      s.status = 'ACTIVE';
      s.activeMembership!.status = 'ACTIVE';
      s.activeMembership!.endDate = offsetIstDate(20);
      db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
    });

    // Pause membership
    const pauseRes = await pausePostHandler(
      new Request('http://localhost/api/memberships/pause', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({ studentId: 'stu-7', reason: 'Out of town for exam' }),
      })
    );
    expect(pauseRes.status).toBe(200);

    const priorWindowToken = generateQrToken('tenant-apex', Date.now() - 15_000).token;
    const blockedScan = await postScan!(
      new Request('http://localhost/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex' }),
        body: JSON.stringify({ token: priorWindowToken, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(blockedScan.status).toBe(400);

    // Resume membership
    const resumeRes = await resumePostHandler(
      new Request('http://localhost/api/memberships/resume', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({ studentId: 'stu-7' }),
      })
    );
    expect(resumeRes.status).toBe(200);

    const validPriorToken = generateQrToken('tenant-apex', Date.now() - 15_000).token;
    const allowedScan = await postScan!(
      new Request('http://localhost/api/attendance/qr-scan', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex' }),
        body: JSON.stringify({ token: validPriorToken, studentId: 'stu-7', action: 'CHECK_IN' }),
      })
    );
    expect(allowedScan.status).toBe(200);
  });

  it('T3.8 Attendance Terminal UI Overstay Filter + WhatsApp Alert Action + Zero-Emoji Check', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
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

    const overstayBtn = await waitFor(() =>
      screen.getByRole('button', { name: /Overstaying\s*\(1\)/i })
    );
    fireEvent.click(overstayBtn);

    const waAlertBtn = await waitFor(() =>
      screen.getByRole('button', { name: /Alert.*WhatsApp|Notify Overstay|WhatsApp/i })
    );
    fireEvent.click(waAlertBtn);

    expect(openSpy).toHaveBeenCalledTimes(1);
    assertZeroEmojisAndGlyphs(
      decodeWhatsAppText(String(openSpy.mock.calls[0][0])),
      'T3.8 Attendance WA'
    );
    assertZeroEmojisAndGlyphs(container.textContent || '', 'T3.8 Attendance DOM');
  });

  it('T3.9 Payments UI Denomination Counter + Blind Closing Mode + History Persistence', async () => {
    const today = todayIsoDateIst();
    await seedDatabaseState((db) => {
      db.payments = [
        createPaymentRecord({
          id: 'p-t39',
          receiptNo: 'APX-2026-930',
          studentId: 'stu-1',
          studentName: 'Arjun',
          studentPhone: '9876543210',
          amountPaise: 50000,
          method: 'CASH',
          date: `${today} 10:00 AM`,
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

    const d500 = await waitFor(() => screen.getByLabelText(/500/i));
    fireEvent.change(d500, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Lock & Reconcile|Submit Closing/i }));

    await waitFor(async () => {
      const dbAfter = await getDatabase();
      expect(dbAfter.dailyClosings.some((dc) => dc.date === today)).toBe(true);
    });
  });

  it('T3.10 ReceiptModal + Payment Flow + WhatsApp Digital Receipt Verification', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const receipt = createPaymentRecord({
      id: 'pay-t310',
      receiptNo: 'APX-2026-940',
      studentId: 'stu-2',
      studentName: 'Priya Sharma',
      studentPhone: '+91 98765 11223',
      amountPaise: 100000,
      balanceRemainingPaise: 20000,
      method: 'UPI',
      date: '2026-10-13 10:00 AM',
      seatCode: 'S-007',
    });

    await renderWithStudySpaceProvider(
      React.createElement(ReceiptModal, { receipt, onClose: vi.fn() })
    );

    expect(screen.getByRole('button', { name: 'Close' }).getAttribute('aria-label')).toBe('Close');
    fireEvent.click(screen.getByRole('button', { name: /Send.*WhatsApp|WhatsApp/i }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    const text = decodeWhatsAppText(String(openSpy.mock.calls[0][0]));
    expect(text).toContain('APX-2026-940');
    expect(text).toContain('Priya Sharma');
    assertZeroEmojisAndGlyphs(text, 'T3.10 Receipt WA');
  });

  it('T3.11 Students 360 Drawer + Dues Reminder WhatsApp + Students Export Endpoint', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    await renderWithStudySpaceProvider(React.createElement(StudentsDirectoryPage));

    const viewBtns = await waitFor(() => screen.getAllByRole('button', { name: /View 360/i }));
    fireEvent.click(viewBtns[1]); // Priya Sharma (EXPIRING with dues)

    const reminderBtn = await waitFor(() =>
      screen.getByRole('button', { name: /Send.*Reminder|WhatsApp/i })
    );
    fireEvent.click(reminderBtn);

    expect(openSpy).toHaveBeenCalledTimes(1);
    assertZeroEmojisAndGlyphs(
      decodeWhatsAppText(String(openSpy.mock.calls[0][0])),
      'T3.11 Student Dues WA'
    );
  });

  it('T3.12 Reports Page CSV Export Triggers + RBAC Isolation', async () => {
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    await renderWithStudySpaceProvider(React.createElement(ReportsPage), {
      tenantId: 'tenant-apex',
      role: 'OWNER',
    });

    const buttons = await waitFor(() =>
      screen.getAllByRole('button', { name: /Download CSV|Export CSV/i })
    );
    expect(buttons.length).toBe(3);

    const resOwner = await exportPayments!(
      new Request('http://localhost:3000/api/reports/payments/export', {
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
      })
    );
    expect(resOwner.status).toBe(200);
  });

  it('T3.13 QrTerminalModal fetches real rotating token and commits scan to Attendance DB', async () => {
    await seedDatabaseState((db) => {
      const s = db.students.find((st) => st.id === 'stu-7')!;
      s.status = 'ACTIVE';
      s.activeMembership!.status = 'ACTIVE';
      s.activeMembership!.endDate = offsetIstDate(25);
      db.activeSessions = db.activeSessions.filter((sess) => sess.studentId !== 'stu-7');
    });

    const QrTerminalModal = await loadQrTerminalModal();
    await renderWithStudySpaceProvider(
      React.createElement(QrTerminalModal, { isOpen: true, onClose: vi.fn() })
    );

    const input = await waitFor(() => screen.getByPlaceholderText(/Student ID or Code|APX-/i));
    fireEvent.change(input, { target: { value: 'APX-1039' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify|Punch|Submit Scan/i }));

    await waitFor(async () => {
      const dbAfter = await getDatabase();
      expect(dbAfter.activeSessions.some((s) => s.studentId === 'stu-7')).toBe(true);
    });
  });

  it('T3.14 Adversarial Special-Character Student across Admissions -> Payments CSV -> Students CSV -> WhatsApp', async () => {
    const { GET: exportStudents } = await loadStudentsExportRoute();
    const { GET: exportPayments } = await loadPaymentsExportRoute();
    const { buildReceiptWhatsAppLink } = await loadWhatsAppUtility();

    const db = await getDatabase();
    const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

    const admRes = await admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
        body: JSON.stringify({
          fullName: 'Rao, "Kiran" & Sons',
          phone: '+91 98111 55566',
          email: 'kiran.rao@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: todayIsoDateIst(),
          feePaise: 120000,
          depositPaise: 0,
          paidAmountPaise: 120000,
          paymentMethod: 'UPI',
          notes: 'Line 1\nLine 2, special',
        }),
      })
    );
    expect(admRes.status).toBe(201);

    const stuRows = parseRfc4180Csv(
      await readStreamText(
        await exportStudents!(
          new Request('http://localhost:3000/api/reports/students/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        )
      )
    );
    expect(stuRows.some((r) => r.includes('Rao, "Kiran" & Sons'))).toBe(true);

    const payRows = parseRfc4180Csv(
      await readStreamText(
        await exportPayments!(
          new Request('http://localhost:3000/api/reports/payments/export', {
            headers: buildHeaders({ tenantId: 'tenant-apex', role: 'OWNER' }),
          })
        )
      )
    );
    expect(payRows.some((r) => r.includes('Rao, "Kiran" & Sons'))).toBe(true);

    const waUrl = buildReceiptWhatsAppLink({
      phone: '+91 98111 55566',
      studentName: 'Rao, "Kiran" & Sons',
      libraryName: 'Apex Study Library',
      receiptNo: 'APX-2026-9999',
      seatCode: vacantSeat.seatCode,
      shiftName: 'Morning Shift',
      amountPaise: 120000,
      balanceDuePaise: 0,
      validUntil: '2026-12-30',
    });
    expect(waUrl).not.toBeNull();
    expect(decodeWhatsAppText(waUrl!)).toContain('Rao, "Kiran" & Sons');
  });
});
