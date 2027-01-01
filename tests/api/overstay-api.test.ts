import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getDatabase, resetDatabase, saveDatabase } from '@/lib/db';
import { GET as attendanceGetHandler } from '@/app/api/attendance/route';
import { POST as checkInPostHandler } from '@/app/api/attendance/check-in/route';
import { POST as checkOutPostHandler } from '@/app/api/attendance/check-out/route';
import { IST_OFFSET_MINUTES } from '@/lib/domain/overstay';
import type { ActiveSession, Student } from '@/types';

function istDateWithOffset(daysDelta: number): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000 + daysDelta * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe('Epic 2.1: Attendance & Server-Authoritative Overstay API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it('enriches activeSessions with server-calculated overstay status and overstaySummary', async () => {
    const db = await getDatabase();
    const yesterday = istDateWithOffset(-1);
    const tomorrow = istDateWithOffset(1);

    const sessions: ActiveSession[] = [
      {
        tenantId: 'tenant-apex',
        studentId: 'stu-1',
        studentName: 'Arjun Kumar',
        seatCode: 'S-012',
        shiftId: 'shift-morning',
        shiftName: 'Morning Shift',
        checkInTime: '07:45 AM',
        date: yesterday,
      },
      {
        tenantId: 'tenant-apex',
        studentId: 'stu-5',
        studentName: 'Divya Lal',
        seatCode: 'S-022',
        shiftId: 'shift-morning',
        shiftName: 'Morning Shift',
        checkInTime: '07:45 AM',
        date: tomorrow,
      },
    ];
    db.activeSessions = sessions;
    await saveDatabase(db);

    const res = await attendanceGetHandler(
      new Request('http://localhost:3000/api/attendance', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' },
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      success: boolean;
      activeSessions: ActiveSession[];
      overstaySummary: {
        totalActive: number;
        graceCount: number;
        overstayCount: number;
        criticalCount: number;
      };
    };

    expect(json.success).toBe(true);
    expect(json.overstaySummary.totalActive).toBe(2);
    expect(json.overstaySummary.criticalCount).toBe(1);
    expect(json.overstaySummary.overstayCount).toBe(1);

    const overstaySession = json.activeSessions.find((s) => s.studentId === 'stu-1');
    expect(overstaySession?.overstayStatus).toBe('CRITICAL_OVERSTAY');
    expect(overstaySession?.isOverstaying).toBe(true);
    expect(overstaySession?.shiftEndTime).toBe('02:00 PM');
    expect((overstaySession?.overstayMinutes ?? 0)).toBeGreaterThan(45);

    const onTimeSession = json.activeSessions.find((s) => s.studentId === 'stu-5');
    expect(onTimeSession?.overstayStatus).toBe('ON_TIME');
    expect(onTimeSession?.isOverstaying).toBe(false);
  });

  it('enforces tenant isolation on GET /api/attendance and blocks unknown roles (403)', async () => {
    const db = await getDatabase();
    db.activeSessions.push({
      tenantId: 'tenant-zenith',
      studentId: 'stu-znt-att',
      studentName: 'Zenith Member',
      seatCode: 'Z-001',
      shiftId: 'shift-morning',
      shiftName: 'Morning Shift',
      checkInTime: '07:30 AM',
      date: istDateWithOffset(-1),
    });
    await saveDatabase(db);

    const apexRes = await attendanceGetHandler(
      new Request('http://localhost:3000/api/attendance', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'LIBRARY_MANAGER' },
      })
    );
    expect(apexRes.status).toBe(200);
    const apexJson = (await apexRes.json()) as { activeSessions: ActiveSession[] };
    expect(apexJson.activeSessions.some((s) => s.studentId === 'stu-znt-att')).toBe(false);

    const badRoleRes = await attendanceGetHandler(
      new Request('http://localhost:3000/api/attendance', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'UNKNOWN_ROLE' },
      })
    );
    expect(badRoleRes.status).toBe(403);
  });

  it('writes CHECK_IN and CHECK_OUT AuditLog entries and blocks cross-tenant check-in/out', async () => {
    const db = await getDatabase();
    const zenithStudent: Student = {
      id: 'stu-zenith-att-1',
      tenantId: 'tenant-zenith',
      studentCode: 'ZNT-5001',
      fullName: 'Zenith Scholar',
      phone: '+91 98111 50001',
      email: 'zenith@example.com',
      status: 'ACTIVE',
      joinDate: istDateWithOffset(-5),
      activeMembership: {
        id: 'mem-znt-5001',
        planId: 'plan-monthly',
        planName: 'Monthly Pass',
        shiftId: 'shift-morning',
        shiftName: 'Morning Shift',
        seatId: 'seat-z-1',
        seatCode: 'Z-001',
        startDate: istDateWithOffset(-5),
        endDate: istDateWithOffset(25),
        fee: 1200,
        paidAmount: 1200,
        balanceDue: 0,
        status: 'ACTIVE',
      },
    };
    const apexStu = db.students.find((s) => s.id === 'stu-7')!;
    apexStu.status = 'ACTIVE';
    if (apexStu.activeMembership) {
      apexStu.activeMembership.status = 'ACTIVE';
      apexStu.activeMembership.endDate = istDateWithOffset(25);
    }
    db.activeSessions = db.activeSessions.filter((s) => s.studentId !== 'stu-7');
    db.students.push(zenithStudent);
    await saveDatabase(db);

    const crossTenantCheckIn = await checkInPostHandler(
      new Request('http://localhost:3000/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant-apex' },
        body: JSON.stringify({ studentId: 'stu-zenith-att-1' }),
      })
    );
    expect(crossTenantCheckIn.status).toBe(403);

    const apexShift = db.shifts.find(
      (sh) => sh.id === apexStu.activeMembership?.shiftId || sh.name === apexStu.activeMembership?.shiftName
    );
    const checkInRes = await checkInPostHandler(
      new Request('http://localhost:3000/api/attendance/check-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'x-user-role': 'FRONT_DESK_OPERATOR',
        },
        body: JSON.stringify({
          studentId: 'stu-7',
          timestamp: apexShift?.startTime || '09:00 AM',
        }),
      })
    );
    expect(checkInRes.status).toBe(200);

    const checkOutRes = await checkOutPostHandler(
      new Request('http://localhost:3000/api/attendance/check-out', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'x-user-role': 'FRONT_DESK_OPERATOR',
        },
        body: JSON.stringify({ studentId: 'stu-7' }),
      })
    );
    expect(checkOutRes.status).toBe(200);
    const checkOutJson = (await checkOutRes.json()) as {
      success: boolean;
      record?: { type?: string; durationMinutes?: number; branchId?: string };
    };
    expect(checkOutJson.record?.type).toBe('CHECK_OUT');
    expect(typeof checkOutJson.record?.durationMinutes).toBe('number');

    const dbAfter = await getDatabase();
    const stuAttendance = (dbAfter.attendance || []).filter((a) => a.studentId === 'stu-7');
    expect(stuAttendance.some((a) => a.type === 'CHECK_IN')).toBe(true);
    expect(stuAttendance.some((a) => a.type === 'CHECK_OUT' && typeof a.durationMinutes === 'number')).toBe(true);
    const auditActions = (dbAfter.auditLogs || [])
      .filter((a) => a.entityId === 'stu-7')
      .map((a) => a.action);
    expect(auditActions).toContain('CHECK_IN');
    expect(auditActions).toContain('CHECK_OUT');
  });
});
