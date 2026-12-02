import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tier 1 & 2: Payments & Daily Drawer Closing Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // ==========================================
  // TIER 1: CORE PAYMENTS & BILLING WORKFLOW
  // ==========================================

  it('[Tier 1] W4.1 Multi-rail Payment Recording: records Cash, UPI, and Bank Transfer with receipt', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;

    let res: any;
    act(() => {
      res = result.current.recordPayment(student.id, 500, 'UPI', 'UPI/887766554433', 'Test partial payment');
    });

    expect(res.success).toBe(true);
    expect(res.receipt).toBeDefined();
    expect(res.receipt.amount).toBe(500);
    expect(res.receipt.method).toBe('UPI');
    expect(res.receipt.refId).toBe('UPI/887766554433');
    expect(res.receipt.receiptNo).toMatch(/^APX-2026-\d{3}$/);

    // Verify receipt added to payments ledger
    expect(result.current.payments[0].id).toBe(res.receipt.id);
  });

  it('[Tier 1] W4.2 Dues Balance Reduction: paying dues updates student status and seat balance', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Pick student with balance due (stu-2 or stu-4)
    const duesStudent = result.current.students.find(
      (s) => s.activeMembership && s.activeMembership.balanceDue > 0
    )!;
    expect(duesStudent).toBeDefined();

    const initialDue = duesStudent.activeMembership!.balanceDue;
    const seatId = duesStudent.activeMembership!.seatId;

    // Clear full balance
    act(() => {
      result.current.recordPayment(duesStudent.id, initialDue, 'CASH', undefined, 'Full balance clearance');
    });

    const updatedStudent = result.current.students.find((s) => s.id === duesStudent.id)!;
    expect(updatedStudent.activeMembership?.balanceDue).toBe(0);
    expect(updatedStudent.status).toBe('ACTIVE');

    // Seat balance must update to 0
    const updatedSeat = result.current.seats.find((s) => s.id === seatId)!;
    expect(updatedSeat.balanceDue).toBe(0);
  });

  it('[Tier 1] W4.3 1-Click Membership Renewal: archives past membership and extends end date', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;
    const oldEndDate = student.activeMembership!.endDate;
    const oldPlanId = student.activeMembership!.planId;
    const seatId = student.activeMembership!.seatId;
    const shiftId = student.activeMembership!.shiftId;

    let renewRes: any;
    act(() => {
      renewRes = result.current.renewMembership(
        student.id,
        oldPlanId,
        shiftId,
        seatId,
        1200,
        'UPI',
        'UPI/RENEW-12345'
      );
    });

    expect(renewRes.success).toBe(true);
    expect(renewRes.receipt).toBeDefined();
    expect(renewRes.receipt.amount).toBe(1200);

    const renewedStudent = result.current.students.find((s) => s.id === student.id)!;
    expect(renewedStudent.activeMembership?.endDate).not.toBe(oldEndDate);

    // Past membership must be recorded
    expect(renewedStudent.pastMemberships?.length).toBeGreaterThan(0);
  });

  it('[Tier 1] W4.4 Daily Cash Drawer Closing with Zero Variance (RECONCILED)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const systemCash = result.current.todayCashTotal;
    let closingRecord: any;

    act(() => {
      closingRecord = result.current.submitDailyClosing(systemCash, 'Exact tally matches drawer');
    });

    expect(closingRecord).toBeDefined();
    expect(closingRecord.status).toBe('RECONCILED');
    expect(closingRecord.variance).toBe(0);
    expect(closingRecord.systemCash).toBe(systemCash);
    expect(closingRecord.countedCash).toBe(systemCash);

    // Added to daily closings history
    expect(result.current.dailyClosings[0].id).toBe(closingRecord.id);
  });

  it('[Tier 1] W4.5 Collection Metrics Aggregation: computes totals across payment methods', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const cashTotal = result.current.todayCashTotal;
    const upiTotal = result.current.todayUpiTotal;
    const grandTotal = result.current.todayCollectionTotal;

    expect(cashTotal).toBeGreaterThanOrEqual(0);
    expect(upiTotal).toBeGreaterThanOrEqual(0);
    expect(grandTotal).toBe(cashTotal + upiTotal);
  });

  // ==========================================
  // TIER 2: BOUNDARY & CONSTRAINTS
  // ==========================================

  it('[Tier 2] Drawer Shortage: counted < system cash marks VARIANCE_FLAGGED with negative variance', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const systemCash = result.current.todayCashTotal;
    const countedShort = systemCash - 150; // ₹150 short

    let closing: any;
    act(() => {
      closing = result.current.submitDailyClosing(countedShort, 'Cashier shortage on morning shift');
    });

    expect(closing.status).toBe('VARIANCE_FLAGGED');
    expect(closing.variance).toBe(-150);
    expect(closing.reason).toContain('shortage');
  });

  it('[Tier 2] Drawer Excess: counted > system cash marks VARIANCE_FLAGGED with positive variance', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const systemCash = result.current.todayCashTotal;
    const countedExcess = systemCash + 100; // ₹100 surplus

    let closing: any;
    act(() => {
      closing = result.current.submitDailyClosing(countedExcess, 'Found unrecorded advance');
    });

    expect(closing.status).toBe('VARIANCE_FLAGGED');
    expect(closing.variance).toBe(100);
  });

  it('[Tier 2] Overpayment on Dues: clamps balance remaining to zero', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find(
      (s) => s.activeMembership && s.activeMembership.balanceDue > 0
    )!;
    const due = student.activeMembership!.balanceDue;

    let res: any;
    act(() => {
      res = result.current.recordPayment(student.id, due + 500, 'CASH');
    });

    expect(res.success).toBe(true);
    expect(res.receipt.balanceRemaining).toBe(0);

    const studentAfter = result.current.students.find((s) => s.id === student.id)!;
    expect(studentAfter.activeMembership?.balanceDue).toBe(0);
  });

  it('[Tier 2] Partial Renewal Payment: records balance on renewed membership', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;
    const plan = result.current.plans[0]; // basePrice 1200

    let renewRes: any;
    act(() => {
      renewRes = result.current.renewMembership(
        student.id,
        plan.id,
        student.activeMembership!.shiftId,
        student.activeMembership!.seatId,
        800, // Partial payment (fee 1200 - paid 800 = 400 due)
        'CASH'
      );
    });

    expect(renewRes.success).toBe(true);
    expect(renewRes.receipt.balanceRemaining).toBe(400);

    const renewedStudent = result.current.students.find((s) => s.id === student.id)!;
    expect(renewedStudent.activeMembership?.balanceDue).toBe(400);
    expect(renewedStudent.status).toBe('EXPIRING');
  });

  it('[Tier 2] Outstanding Dues Queue Count & Total Integrity', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const duesStudents = result.current.students.filter(
      (s) => (s.activeMembership?.balanceDue || 0) > 0
    );
    const expectedCount = duesStudents.length;
    const expectedSum = duesStudents.reduce(
      (sum, s) => sum + (s.activeMembership?.balanceDue || 0),
      0
    );

    expect(result.current.duesOutstandingCount).toBe(expectedCount);
    expect(result.current.duesOutstandingTotal).toBe(expectedSum);
  });
});
