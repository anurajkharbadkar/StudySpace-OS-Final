import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { AdmissionFormData } from '@/types';
import { getDatabase, saveDatabase, resetDatabase } from '@/lib/db';
import fs from 'fs/promises';
import path from 'path';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tiers 3 & 4: Cross-Feature Integration & Real-World E2E Scenarios', () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetDatabase();
  });

  afterEach(async () => {
    cleanup();
    await new Promise((r) => setTimeout(r, 100));
  });

  afterAll(async () => {
    await resetDatabase();
  });

  // =========================================================================
  // TIER 3: CROSS-FEATURE INTEGRATION FLOWS
  // =========================================================================

  it('[Tier 3] Scenario 3.1: Complete Lifecycle Flow (Admission -> Seat Lock -> Punch In -> Reassign -> Dues Clearance -> Renewal)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Step 1: Find a vacant seat
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    expect(vacantSeat).toBeDefined();
    const originalSeatId = vacantSeat.id;
    const originalSeatCode = vacantSeat.seatCode;

    // Step 2: New Admission with partial down payment (Fee: ₹1200, Paid: ₹800, Balance: ₹400)
    const intakeForm: AdmissionFormData = {
      fullName: 'Aarav Singhania',
      phone: '+91 99887 76655',
      email: 'aarav.s@upsc.in',
      kycType: 'Aadhaar Card (XXXX-1234)',
      emergencyContact: '+91 99887 11223 (Father)',
      planId: 'plan-monthly',
      shiftId: 'shift-morning',
      seatId: originalSeatId,
      startDate: '2026-10-15',
      fee: 1200,
      deposit: 0,
      paidAmount: 800,
      paymentMethod: 'UPI',
      paymentRef: 'UPI/AARAV-INTAKE-01',
      notes: 'UPSC 2027 Aspirant',
    };

    let admissionRes: any;
    act(() => {
      admissionRes = result.current.admitNewStudent(intakeForm);
    });

    expect(admissionRes.success).toBe(true);
    const newStudentId = admissionRes.student.id;
    expect(admissionRes.student.status).toBe('EXPIRING'); // Due to balance
    expect(admissionRes.student.activeMembership?.balanceDue).toBe(400);

    // Verify Seat S-XXX is OCCUPIED with student info
    const seatAfterIntake = result.current.seats.find((s) => s.id === originalSeatId)!;
    expect(seatAfterIntake.status).toBe('OCCUPIED');
    expect(seatAfterIntake.currentStudentId).toBe(newStudentId);
    expect(seatAfterIntake.balanceDue).toBe(400);

    // Step 3: Check-In at Front Desk Terminal
    const insideBefore = result.current.currentlyInsideCount;
    let punchInRes: any;
    act(() => {
      punchInRes = result.current.checkInStudent(newStudentId);
    });
    expect(punchInRes.success).toBe(true);
    expect(result.current.currentlyInsideCount).toBe(insideBefore + 1);

    // Step 4: Reassign Student to another Available Seat
    const newTargetSeat = result.current.seats.find(
      (s) => s.status === 'AVAILABLE' && s.id !== originalSeatId
    )!;
    expect(newTargetSeat).toBeDefined();

    act(() => {
      const reassignRes = result.current.reassignSeat(newStudentId, newTargetSeat.id);
      expect(reassignRes.success).toBe(true);
    });

    // Original seat must be reverted to AVAILABLE
    const sourceSeatAfterReassign = result.current.seats.find((s) => s.id === originalSeatId)!;
    expect(sourceSeatAfterReassign.status).toBe('AVAILABLE');
    expect(sourceSeatAfterReassign.currentStudentId).toBeUndefined();

    // New seat must be OCCUPIED with Aarav Singhania
    const targetSeatAfterReassign = result.current.seats.find((s) => s.id === newTargetSeat.id)!;
    expect(targetSeatAfterReassign.status).toBe('OCCUPIED');
    expect(targetSeatAfterReassign.currentStudentId).toBe(newStudentId);

    // Step 5: Check-Out from front desk
    act(() => {
      const punchOutRes = result.current.checkOutStudent(newStudentId);
      expect(punchOutRes.success).toBe(true);
    });
    expect(result.current.currentlyInsideCount).toBe(insideBefore);

    // Step 6: Clear Outstanding Balance Due (₹400)
    let duesPaymentRes: any;
    act(() => {
      duesPaymentRes = result.current.recordPayment(newStudentId, 400, 'CASH', undefined, 'Cleared balance due');
    });
    expect(duesPaymentRes.success).toBe(true);

    const studentAfterPayment = result.current.students.find((s) => s.id === newStudentId)!;
    expect(studentAfterPayment.activeMembership?.balanceDue).toBe(0);
    expect(studentAfterPayment.status).toBe('ACTIVE');

    // Target seat balance is also 0
    const targetSeatAfterPayment = result.current.seats.find((s) => s.id === newTargetSeat.id)!;
    expect(targetSeatAfterPayment.balanceDue).toBe(0);

    // Step 7: 1-Click Membership Renewal Extension
    let renewRes: any;
    act(() => {
      renewRes = result.current.renewMembership(
        newStudentId,
        'plan-monthly',
        'shift-morning',
        newTargetSeat.id,
        1200,
        'UPI',
        'UPI/AARAV-RENEW-02'
      );
    });
    expect(renewRes.success).toBe(true);

    const renewedStudent = result.current.students.find((s) => s.id === newStudentId)!;
    expect(renewedStudent.pastMemberships).toHaveLength(1);
    expect(renewedStudent.pastMemberships![0].status).toBe('COMPLETED');
    expect(renewedStudent.activeMembership?.balanceDue).toBe(0);

    // Verify all 3 payment receipts appear in payments ledger
    const aaravReceipts = result.current.payments.filter((p) => p.studentId === newStudentId);
    expect(aaravReceipts).toHaveLength(3);
  });

  it('[Tier 3] Scenario 3.2: Financial Closing Rollup across Multi-Mode Payments', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const initialCash = result.current.todayCashTotal;
    const initialUpi = result.current.todayUpiTotal;
    const initialCollection = result.current.todayCollectionTotal;

    const student = result.current.students.find((s) => s.activeMembership)!;

    // Transaction 1: ₹1000 Cash payment
    act(() => {
      result.current.recordPayment(student.id, 1000, 'CASH', undefined, 'Cash payment 1');
    });

    // Transaction 2: ₹1500 UPI payment
    act(() => {
      result.current.recordPayment(student.id, 1500, 'UPI', 'UPI/TEST-ROLLUP-99', 'UPI payment 2');
    });

    // Transaction 3: ₹500 Cash payment
    act(() => {
      result.current.recordPayment(student.id, 500, 'CASH', undefined, 'Cash payment 3');
    });

    expect(result.current.todayCashTotal).toBe(initialCash + 1500);
    expect(result.current.todayUpiTotal).toBe(initialUpi + 1500);
    expect(result.current.todayCollectionTotal).toBe(initialCollection + 3000);

    // Perform Daily Closing with exact cash
    let closing: any;
    act(() => {
      closing = result.current.submitDailyClosing(initialCash + 1500, 'All cash verified at counter');
    });

    expect(closing.status).toBe('RECONCILED');
    expect(closing.variance).toBe(0);
    expect(closing.systemCash).toBe(initialCash + 1500);
  });

  // =========================================================================
  // TIER 4: REAL-WORLD APPLICATION SCENARIOS
  // =========================================================================

  it('[Tier 4] Scenario 4.1: Rush Hour Rapid Check-In Surge & Concurrent Terminal Operations', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Identify 5 students with active memberships not currently checked in
    const activeStudentIds = new Set(
      result.current.attendance.filter((a) => a.type === 'CHECK_IN').map((a) => a.studentId)
    );
    const eligibleStudents = result.current.students
      .filter((s) => s.activeMembership && !activeStudentIds.has(s.id))
      .slice(0, 5);

    expect(eligibleStudents.length).toBeGreaterThanOrEqual(3);

    const initialInside = result.current.currentlyInsideCount;

    // Simulate rapid barcode scanner punches
    act(() => {
      for (const st of eligibleStudents) {
        const res = result.current.checkInStudent(st.id);
        expect(res.success).toBe(true);
      }
    });

    expect(result.current.currentlyInsideCount).toBe(initialInside + eligibleStudents.length);

    // Accidental double-scan during rush hour
    act(() => {
      const doubleScanRes = result.current.checkInStudent(eligibleStudents[0].id);
      expect(doubleScanRes.success).toBe(false);
      expect(doubleScanRes.message).toContain('already checked in');
    });

    // Count must not increase
    expect(result.current.currentlyInsideCount).toBe(initialInside + eligibleStudents.length);
  });

  it('[Tier 4] Scenario 4.2: Shift Turnover (Morning to Evening transition)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Select Morning shift initially
    act(() => {
      result.current.setSelectedShiftId('shift-morning');
    });
    expect(result.current.selectedShiftId).toBe('shift-morning');

    // Get current checked-in morning students
    const morningAttendees = result.current.attendance.filter((a) => a.type === 'CHECK_IN');
    expect(morningAttendees.length).toBeGreaterThan(0);

    // Morning shift turnover: Check out all morning attendees
    act(() => {
      for (const att of morningAttendees) {
        result.current.checkOutStudent(att.studentId);
      }
    });

    expect(result.current.currentlyInsideCount).toBe(0);

    // Transition to Evening shift
    act(() => {
      result.current.setSelectedShiftId('shift-evening');
    });
    expect(result.current.selectedShiftId).toBe('shift-evening');

    // Check in evening batch of students
    const eveningStudents = result.current.students
      .filter((s) => s.activeMembership)
      .slice(0, 3);

    act(() => {
      for (const st of eveningStudents) {
        result.current.checkInStudent(st.id);
      }
    });

    expect(result.current.currentlyInsideCount).toBe(eveningStudents.length);
  });

  it('[Tier 4] Scenario 4.3: End-of-Day Audit Discrepancy & Manager Variance Sign-off', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const expectedCash = result.current.todayCashTotal;
    const actualCashInDrawer = expectedCash - 200; // ₹200 shortage

    let closingRecord: any;
    act(() => {
      closingRecord = result.current.submitDailyClosing(
        actualCashInDrawer,
        '₹200 authorized cash reimbursement for emergency printer ink cartridge purchase'
      );
    });

    expect(closingRecord.status).toBe('VARIANCE_FLAGGED');
    expect(closingRecord.variance).toBe(-200);
    expect(closingRecord.countedCash).toBe(actualCashInDrawer);
    expect(closingRecord.systemCash).toBe(expectedCash);
    expect(closingRecord.reason).toContain('ink cartridge');
    expect(closingRecord.closedBy).toBeDefined();

    // Verify closing persists in historical log
    expect(result.current.dailyClosings[0].id).toBe(closingRecord.id);
  });

  it('[Tier 4] Scenario 4.4: Persistence Crash Recovery & State Rehydration across Server Restarts', async () => {
    // Stage 1: Perform operations in Database engine directly
    const db = await getDatabase();
    const testStudentCode = 'APX-9988';

    const testStudent = {
      ...db.students[0],
      id: 'stu-crash-recovery-test',
      studentCode: testStudentCode,
      fullName: 'Crash Recovery Student',
    };

    await saveDatabase({
      students: [testStudent, ...db.students],
      seats: db.seats.map((s) =>
        s.id === 'seat-50'
          ? { ...s, status: 'OCCUPIED' as const, currentStudentName: 'Crash Recovery Student' }
          : s
      ),
    });

    // Stage 2: Simulate complete crash and memory wipe by calling fresh loadFromDisk
    const reloadedDb = await getDatabase();

    // Stage 3: Assert 100% data recovery
    const recoveredStudent = reloadedDb.students.find((s) => s.id === 'stu-crash-recovery-test');
    expect(recoveredStudent).toBeDefined();
    expect(recoveredStudent?.fullName).toBe('Crash Recovery Student');
    expect(recoveredStudent?.studentCode).toBe(testStudentCode);

    const recoveredSeat = reloadedDb.seats.find((s) => s.id === 'seat-50');
    expect(recoveredSeat?.status).toBe('OCCUPIED');
    expect(recoveredSeat?.currentStudentName).toBe('Crash Recovery Student');
  });
});
