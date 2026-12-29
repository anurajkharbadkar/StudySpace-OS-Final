import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { getDatabase, saveDatabase } from '@/lib/db';
import { PATCH as patchStudentById } from '@/app/api/students/[id]/route';
import { deriveStudentRecordState } from '@/lib/domain/student-actions';
import { getStudentFilterBucket } from '@/lib/domain/sorting';
import type { Student } from '@/types';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tier 1 & 2: Student Records & 360° Profile Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // ==========================================
  // TIER 1: CORE STUDENT DIRECTORY & PROFILE
  // ==========================================

  it('[Tier 1] W5.1 Searchable Directory: filters by name, mobile, student code, or seat code', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const students = result.current.students;

    // Filter by name (e.g. "Priya")
    const byName = students.filter((s) => s.fullName.toLowerCase().includes('priya'));
    expect(byName.length).toBeGreaterThan(0);
    expect(byName[0].fullName).toBe('Priya Sharma');

    // Filter by student code (e.g. "APX-1015")
    const byCode = students.filter((s) => s.studentCode === 'APX-1015');
    expect(byCode.length).toBe(1);
    expect(byCode[0].fullName).toBe('Priya Sharma');

    // Filter by seat code (e.g. "S-007")
    const bySeat = students.filter((s) => s.activeMembership?.seatCode === 'S-007');
    expect(bySeat.length).toBe(1);
    expect(bySeat[0].fullName).toBe('Priya Sharma');

    // Filter by phone
    const byPhone = students.filter((s) => s.phone.includes('11223'));
    expect(byPhone.length).toBeGreaterThan(0);
  });

  it('[Tier 1] W5.2 Status Filter Chips: correctly partitions roster by ACTIVE, EXPIRING, OVERDUE', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const students = result.current.students;

    const activeList = students.filter((s) => s.status === 'ACTIVE');
    const expiringList = students.filter((s) => s.status === 'EXPIRING');
    const overdueList = students.filter((s) => s.status === 'OVERDUE');

    expect(activeList.length).toBeGreaterThan(0);
    expect(expiringList.length).toBeGreaterThan(0);
    expect(overdueList.length).toBeGreaterThan(0);

    // Sum of disjoint subsets
    const totalPartitioned = activeList.length + expiringList.length + overdueList.length;
    expect(totalPartitioned).toBeLessThanOrEqual(students.length);
  });

  it('[Tier 1] W5.3 360° Profile Dossier: aggregates overview, KYC, notes, and contact details', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.id === 'stu-1')!;
    expect(student).toBeDefined();

    expect(student.fullName).toBe('Arjun Kumar');
    expect(student.kycDocType).toContain('Aadhaar');
    expect(student.emergencyContact).toContain('Father');
    expect(student.notes).toContain('UPSC');
    expect(student.joinDate).toBeDefined();
    expect(student.activeMembership).toBeDefined();
  });

  it('[Tier 1] W5.4 Chronological Membership History: tracks active pass and past completed passes', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.id === 'stu-1')!;
    expect(student.activeMembership).toBeDefined();
    expect(student.activeMembership?.planName).toBe('Monthly Pass');

    expect(student.pastMemberships).toBeDefined();
    expect(student.pastMemberships!.length).toBeGreaterThan(0);
    const past = student.pastMemberships![0];
    expect(past.status).toBe('COMPLETED');
    expect(past.period).toBeDefined();
  });

  it('[Tier 1] W5.5 Financial Ledger History: lists all payment receipts associated with student', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.id === 'stu-1')!;
    const studentPayments = result.current.payments.filter((p) => p.studentId === student.id);

    expect(studentPayments.length).toBeGreaterThan(0);
    expect(studentPayments[0].studentName).toBe(student.fullName);
    expect(studentPayments[0].receiptNo).toMatch(/^APX-2026-\d{3}$/);
    expect(studentPayments[0].amount).toBeGreaterThan(0);
  });

  // ==========================================
  // TIER 2: BOUNDARY & EDGE SCENARIOS
  // ==========================================

  it('[Tier 2] Combined Multi-Filter: combines text search with status filter', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const students = result.current.students;

    const filtered = students.filter(
      (s) => s.status === 'EXPIRING' && s.fullName.toLowerCase().includes('priya')
    );

    expect(filtered.length).toBe(1);
    expect(filtered[0].fullName).toBe('Priya Sharma');
  });

  it('[Tier 2] Non-Matching Search Query: returns empty list cleanly without exception', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const unmatched = result.current.students.filter((s) =>
      s.fullName.toLowerCase().includes('xyz-nonexistent-student-999')
    );

    expect(unmatched).toEqual([]);
    expect(unmatched).toHaveLength(0);
  });

  it('[Tier 2] Membership Profile for Student Without Past History', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Pick student without past memberships (e.g. stu-5)
    const freshStudent = result.current.students.find((s) => !s.pastMemberships || s.pastMemberships.length === 0);
    expect(freshStudent).toBeDefined();
    expect(freshStudent?.pastMemberships ?? []).toHaveLength(0);
  });

  it('[Tier 2] Automatic Seat Release on Reset / Student Clear', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const occupiedSeatBefore = result.current.seats.find((s) => s.status === 'OCCUPIED')!;
    expect(occupiedSeatBefore).toBeDefined();

    // Reassigning student releases their seat to AVAILABLE
    const student = result.current.students.find((s) => s.id === occupiedSeatBefore.currentStudentId);
    if (student) {
      const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
      act(() => {
        result.current.reassignSeat(student.id, vacantSeat.id);
      });

      const seatAfter = result.current.seats.find((s) => s.id === occupiedSeatBefore.id)!;
      expect(seatAfter.status).toBe('AVAILABLE');
      expect(seatAfter.currentStudentId).toBeUndefined();
    }
  });

  it('[Tier 2] Case-Insensitive and Whitespace Robust Search', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const students = result.current.students;

    const queries = ['ARJUN', 'arjun', '  ArJun  '];
    for (const q of queries) {
      const clean = q.trim().toLowerCase();
      const matched = students.filter((s) => s.fullName.toLowerCase().includes(clean));
      expect(matched.length).toBeGreaterThan(0);
      expect(matched[0].fullName).toBe('Arjun Kumar');
    }
  });

  it('distinguishes first-time students ("Start a plan") from ended passes ("Renew plan") and paused filter bucket', () => {
    const perms = { canAdmit: true, canCollectPayments: true, canTransferSeat: true };
    const noPlanStudent: Student = {
      id: 'stu-new-1',
      studentCode: 'APX-9001',
      fullName: 'Neha Singh',
      phone: '9876543210',
      email: 'neha@example.com',
      status: 'ACTIVE',
      joinDate: '2026-12-01',
    };
    const noPlanState = deriveStudentRecordState(noPlanStudent, '2026-12-28', perms);
    expect(noPlanState.statusLabel).toBe('No plan');
    expect(noPlanState.rowAction).toEqual({ kind: 'START_PLAN', label: 'Start plan' });
    expect(noPlanState.sheetFocusedAction).toEqual({ kind: 'START_PLAN', label: 'Start a plan' });

    const endedPassStudent: Student = {
      id: 'stu-end-1',
      studentCode: 'APX-9002',
      fullName: 'Rohan Joshi',
      phone: '9876543211',
      email: 'rohan@example.com',
      status: 'EXPIRED',
      joinDate: '2026-11-01',
      activeMembership: {
        id: 'mem-end-1',
        planId: 'plan-1',
        planName: 'Monthly Full Day',
        shiftId: 'sh-1',
        shiftName: 'Morning',
        seatId: 'seat-1',
        seatCode: 'A-01',
        startDate: '2026-11-01',
        endDate: '2026-12-01',
        fee: 1000,
        paidAmount: 1000,
        balanceDue: 0,
        status: 'ACTIVE',
      },
    };
    const endedState = deriveStudentRecordState(endedPassStudent, '2026-12-28', perms);
    expect(endedState.statusLabel).toBe('Expired');
    expect(endedState.rowAction).toEqual({ kind: 'RENEW', label: 'Renew' });
    expect(endedState.sheetFocusedAction).toEqual({ kind: 'RENEW', label: 'Renew plan' });

    const pausedStudent: Student = {
      ...endedPassStudent,
      status: 'FROZEN',
    };
    expect(getStudentFilterBucket(pausedStudent)).toBe('PAUSED');
  });

  it('marks a student as left cleanly via PATCH (releases seat/locker, archives membership) and supports restore', async () => {
    const db = await getDatabase();
    const targetStudent = db.students.find(
      (s) => (s.tenantId || 'tenant-apex') === 'tenant-apex' && s.activeMembership
    )!;
    expect(targetStudent).toBeDefined();
    const seatId = targetStudent.activeMembership!.seatId;

    const markLeftReq = new Request(
      `http://localhost/api/students/${encodeURIComponent(targetStudent.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'x-user-role': 'OWNER',
        },
        body: JSON.stringify({ markLeft: true, leftReason: 'Completed exam' }),
      }
    );
    const res = await patchStudentById(markLeftReq, {
      params: Promise.resolve({ id: targetStudent.id }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.student.status).toBe('EXITED');
    expect(data.student.activeMembership).toBeUndefined();
    expect((data.student.pastMemberships || []).length).toBeGreaterThanOrEqual(1);

    const dbAfter = await getDatabase();
    const releasedSeat = dbAfter.seats.find((s) => s.id === seatId);
    expect(releasedSeat?.currentStudentId).toBeUndefined();
    expect(releasedSeat?.status).toBe('AVAILABLE');

    const restoreReq = new Request(
      `http://localhost/api/students/${encodeURIComponent(targetStudent.id)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'x-user-role': 'OWNER',
        },
        body: JSON.stringify({ restore: true }),
      }
    );
    const restoreRes = await patchStudentById(restoreReq, {
      params: Promise.resolve({ id: targetStudent.id }),
    });
    expect(restoreRes.status).toBe(200);
    const restoreData = await restoreRes.json();
    expect(restoreData.student.status).toBe('ACTIVE');

    await saveDatabase(db);
  });
});
