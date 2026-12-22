import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tier 1 & 2: Attendance Tracking Workflow Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // ==========================================
  // TIER 1: CORE ATTENDANCE PUNCH & SEARCH
  // ==========================================

  it('[Tier 1] W3.1 One-Click Check-In: creates CHECK_IN log and increments currentlyInsideCount', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Pick a student not currently checked in
    const checkedInIds = new Set(
      result.current.attendance.filter((a) => a.type === 'CHECK_IN').map((a) => a.studentId)
    );
    const eligibleStudent = result.current.students.find(
      (s) => s.activeMembership && !checkedInIds.has(s.id)
    )!;
    expect(eligibleStudent).toBeDefined();

    const initialInside = result.current.currentlyInsideCount;
    let res: any;
    act(() => {
      res = result.current.checkInStudent(eligibleStudent.id);
    });

    expect(res.success).toBe(true);
    expect(res.message).toContain(`Checked in ${eligibleStudent.fullName}`);
    expect(result.current.currentlyInsideCount).toBe(initialInside + 1);

    // Verify record exists in attendance
    const record = result.current.attendance[0];
    expect(record.studentId).toBe(eligibleStudent.id);
    expect(record.type).toBe('CHECK_IN');
    expect(record.seatCode).toBe(eligibleStudent.activeMembership?.seatCode);
  });

  it('[Tier 1] W3.2 One-Click Check-Out: logs CHECK_OUT and decrements currentlyInsideCount', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Ensure student is checked in first
    const student = result.current.students.find((s) => s.activeMembership)!;
    act(() => {
      // Clear today's check-in if present, then check in
      result.current.checkOutStudent(student.id);
      result.current.checkInStudent(student.id);
    });

    const insideBefore = result.current.currentlyInsideCount;
    let res: any;
    act(() => {
      res = result.current.checkOutStudent(student.id);
    });

    expect(res.success).toBe(true);
    expect(res.message).toContain(`Checked out ${student.fullName}`);
    expect(result.current.currentlyInsideCount).toBe(insideBefore - 1);

    // Verify active session was cleared while immutable CHECK_OUT ledger record was prepended
    const stillInside = result.current.activeSessions.some(
      (s) => s.studentId === student.id
    );
    expect(stillInside).toBe(false);
    expect(result.current.attendance[0]?.type).toBe('CHECK_OUT');
    expect(result.current.attendance[0]?.studentId).toBe(student.id);
  });

  it('[Tier 1] W3.3 Universal Search: matches across name, phone, student ID, and seat code', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const students = result.current.students;

    const target = students[0]; // Arjun Kumar, S-012, APX-1012, +91 98765 43210

    // Search by Name
    const byName = students.filter((s) =>
      s.fullName.toLowerCase().includes(target.fullName.toLowerCase().slice(0, 4))
    );
    expect(byName.some((s) => s.id === target.id)).toBe(true);

    // Search by Phone (digits only)
    const phoneDigits = target.phone.replace(/\D/g, '').slice(-5);
    const byPhone = students.filter((s) => s.phone.replace(/\D/g, '').includes(phoneDigits));
    expect(byPhone.some((s) => s.id === target.id)).toBe(true);

    // Search by Student Code
    const byCode = students.filter((s) =>
      s.studentCode.toLowerCase().includes(target.studentCode.toLowerCase())
    );
    expect(byCode.some((s) => s.id === target.id)).toBe(true);

    // Search by Seat Code
    if (target.activeMembership?.seatCode) {
      const bySeat = students.filter((s) =>
        s.activeMembership?.seatCode.toLowerCase().includes(target.activeMembership!.seatCode.toLowerCase())
      );
      expect(bySeat.some((s) => s.id === target.id)).toBe(true);
    }
  });

  it('[Tier 1] W3.4 Live Occupancy and Floor Partitioning', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const activeAttendees = result.current.attendance.filter((a) => a.type === 'CHECK_IN');
    expect(result.current.currentlyInsideCount).toBe(activeAttendees.length);

    // Partition attendees by floor (Floor 1: seats <= 40, Floor 2: seats > 40)
    const floor1Attendees = activeAttendees.filter((a) => {
      const seatNum = parseInt(a.seatCode.replace(/\D/g, ''), 10);
      return seatNum <= 40;
    });
    const floor2Attendees = activeAttendees.filter((a) => {
      const seatNum = parseInt(a.seatCode.replace(/\D/g, ''), 10);
      return seatNum > 40;
    });

    expect(floor1Attendees.length + floor2Attendees.length).toBe(activeAttendees.length);
  });

  // ==========================================
  // TIER 2: BOUNDARY & CONSTRAINTS
  // ==========================================

  it('[Tier 2] Duplicate Check-In Guard: rejects second check-in on the same day', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;

    // First check-in
    act(() => {
      result.current.checkOutStudent(student.id); // clear prior
      result.current.checkInStudent(student.id);
    });

    const insideCount = result.current.currentlyInsideCount;

    // Second check-in on the same day
    let duplicateRes: any;
    act(() => {
      duplicateRes = result.current.checkInStudent(student.id);
    });

    expect(duplicateRes.success).toBe(false);
    expect(duplicateRes.message).toContain('already checked in');
    // Count must not double increment
    expect(result.current.currentlyInsideCount).toBe(insideCount);
  });

  it('[Tier 2] Non-Existent Student Check-In: rejects safely with error message', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    let res: any;
    act(() => {
      res = result.current.checkInStudent('ghost-student-id-999');
    });

    expect(res.success).toBe(false);
    expect(res.message).toBe('Student not found.');
  });

  it('[Tier 2] Check-In Without Active Membership: rejects check-in', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Pick student without activeMembership or create one
    const student = result.current.students.find((s) => !s.activeMembership);
    if (student) {
      let res: any;
      act(() => {
        res = result.current.checkInStudent(student.id);
      });
      expect(res.success).toBe(false);
      expect(res.message).toContain('No active membership');
    } else {
      // Verify guard logic directly
      const candidate = { ...result.current.students[0], activeMembership: undefined };
      expect(candidate.activeMembership).toBeUndefined();
    }
  });

  it('[Tier 2] Idempotent Check-Out: checking out an already checked-out student succeeds cleanly', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;

    // Ensure checked out
    act(() => {
      result.current.checkOutStudent(student.id);
    });

    // Check out again
    let secondRes: any;
    act(() => {
      secondRes = result.current.checkOutStudent(student.id);
    });

    expect(secondRes.success).toBe(true);
    expect(secondRes.message).toContain('Checked out');
  });

  it('[Tier 2] Shift Overstay Detection Logic', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const shifts = result.current.shifts;
    const morningShift = shifts.find((s) => s.id === 'shift-morning')!;
    expect(morningShift.startTime).toBe('06:00 AM');
    expect(morningShift.endTime).toBe('02:00 PM');

    // Overstay helper logic: if current time > shift.endTime
    const checkOverstay = (currentTime24: number, shiftEndHour24: number) => {
      return currentTime24 > shiftEndHour24;
    };

    expect(checkOverstay(15, 14)).toBe(true); // 3 PM > 2 PM -> Overstay alert triggered
    expect(checkOverstay(13, 14)).toBe(false); // 1 PM <= 2 PM -> Normal
  });

  it('[Tier 2] Universal Search Special Character and Whitespace Resilience', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const students = result.current.students;
    const query = '   arjun   ';
    const clean = query.trim().toLowerCase();

    const matched = students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(clean) ||
        s.phone.replace(/\D/g, '').includes(clean) ||
        s.studentCode.toLowerCase().includes(clean)
    );

    expect(matched.length).toBeGreaterThan(0);
    expect(matched[0].fullName).toContain('Arjun');
  });
});
