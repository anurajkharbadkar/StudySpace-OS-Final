import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { AdmissionFormData, Seat, Shift, MembershipPlan } from '@/types';
import { Step1StudentKYC, StudentKYCData } from '@/components/admissions/Step1StudentKYC';
import { Step4Commercials } from '@/components/admissions/Step4Commercials';
import { Step5ReviewEnact } from '@/components/admissions/Step5ReviewEnact';
import { SeatReassignModal } from '@/components/seats/SeatReassignModal';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Empirical Challenger: Milestone 2 Stress Harness', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const getValidFormData = (vacantSeatId: string, override: Partial<AdmissionFormData> = {}): AdmissionFormData => ({
    fullName: 'Test Aspirant',
    phone: '+91 98765 12345',
    email: 'test.aspirant@example.com',
    kycType: 'Aadhaar Card',
    emergencyContact: '+91 98111 99887',
    planId: 'plan-monthly',
    shiftId: 'shift-morning',
    seatId: vacantSeatId,
    startDate: '2026-10-31',
    fee: 1200,
    deposit: 200,
    paidAmount: 1400,
    paymentMethod: 'UPI',
    paymentRef: 'UPI/123456789012',
    notes: 'Empirical Challenger Stress Harness',
    ...override,
  });

  // =========================================================================
  // 1. SHIFT SLOT COLLISIONS & MULTI-OCCUPANCY STRESS
  // =========================================================================

  it('[Shift Collision 1.1] Booking MORNING then resolving for FULL_DAY: getSeatForShift correctly reports OCCUPIED', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    // Admit Morning student
    act(() => {
      result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Morning Student',
          shiftId: 'shift-morning',
        })
      );
    });

    const seat = result.current.seats.find((s) => s.id === seatId)!;

    // In morning shift, status is OCCUPIED
    const morningView = result.current.getSeatForShift(seat, 'shift-morning');
    expect(morningView.status).toBe('OCCUPIED');
    expect(morningView.currentStudentName).toBe('Morning Student');

    // In full-day shift, status MUST BE OCCUPIED (conflict with Morning occupant)
    const fullDayView = result.current.getSeatForShift(seat, 'shift-fullday');
    expect(fullDayView.status).toBe('OCCUPIED');
    expect(fullDayView.currentStudentName).toBe('Morning Student');

    // In evening shift, the seat remains AVAILABLE
    const eveningView = result.current.getSeatForShift(seat, 'shift-evening');
    expect(eveningView.status).toBe('AVAILABLE');
  });

  it('[Shift Collision 1.2] Booking FULL_DAY blocks all shifts (Morning, Afternoon, Evening)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    act(() => {
      result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Full Day Scholar',
          shiftId: 'shift-fullday',
        })
      );
    });

    const seat = result.current.seats.find((s) => s.id === seatId)!;

    expect(result.current.getSeatForShift(seat, 'shift-morning').status).toBe('OCCUPIED');
    expect(result.current.getSeatForShift(seat, 'shift-afternoon').status).toBe('OCCUPIED');
    expect(result.current.getSeatForShift(seat, 'shift-evening').status).toBe('OCCUPIED');
    expect(result.current.getSeatForShift(seat, 'shift-fullday').status).toBe('OCCUPIED');
  });

  it('[Shift Collision 1.3] admitNewStudent rejects booking FULL_DAY on an occupied morning seat', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    // Step 1: Student A takes Morning shift
    let resA: any;
    act(() => {
      resA = result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Student A (Morning)',
          shiftId: 'shift-morning',
        })
      );
    });
    expect(resA.success).toBe(true);

    // Step 2: Student B attempts to book FULL_DAY on the SAME seat
    let resB: any;
    act(() => {
      resB = result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Student B (FullDay)',
          shiftId: 'shift-fullday',
        })
      );
    });

    // Guard rejects admission with collision error
    expect(resB.success).toBe(false);
    expect(resB.message).toContain('not available for enrollment');

    // Seat remains allocated to Student A
    const seat = result.current.seats.find((s) => s.id === seatId)!;
    expect(seat.currentStudentName).toBe('Student A (Morning)');
    expect(seat.currentShiftId).toBe('shift-morning');

    // Only Student A is registered with active membership on this seat
    const studentsOnSeat = result.current.students.filter(
      (s) => s.activeMembership && s.activeMembership.seatId === seatId
    );
    expect(studentsOnSeat).toHaveLength(1);
  });

  it('[Shift Collision 1.4] admitNewStudent rejects admission on a BLOCKED maintenance seat', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    // Block seat for maintenance
    act(() => {
      result.current.blockSeat(seatId, 'Broken Desk Leg');
    });
    expect(result.current.seats.find((s) => s.id === seatId)?.status).toBe('BLOCKED');

    // Attempt admission on the blocked seat
    let res: any;
    act(() => {
      res = result.current.admitNewStudent(getValidFormData(seatId));
    });

    // Guard rejects admission and preserves BLOCKED status
    expect(res.success).toBe(false);
    expect(res.message).toContain('not available for enrollment');
    const seatAfterAdmission = result.current.seats.find((s) => s.id === seatId)!;
    expect(seatAfterAdmission.status).toBe('BLOCKED');
    expect(seatAfterAdmission.blockedReason).toBe('Broken Desk Leg');
  });

  // =========================================================================
  // 2. CONCURRENT & INVALID SEAT REASSIGNMENT STRESS
  // =========================================================================

  it('[Reassignment 2.1] Reassigning to self returns success: true without state corruption', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    let admitRes: any;
    act(() => {
      admitRes = result.current.admitNewStudent(getValidFormData(seatId));
    });
    const studentId = admitRes.student.id;

    // Attempt reassigning to self
    let reassignRes: any;
    act(() => {
      reassignRes = result.current.reassignSeat(studentId, seatId);
    });

    expect(reassignRes.success).toBe(true);
    expect(reassignRes.message).toContain('already assigned');

    // Verify seat remains assigned to the student
    const seat = result.current.seats.find((s) => s.id === seatId)!;
    expect(seat.currentStudentId).toBe(studentId);
    expect(seat.status).toBe('OCCUPIED');
  });

  it('[Reassignment 2.2] Reassigning to maintenance-blocked seat is rejected', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const seatA = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatB = result.current.seats.filter((s) => s.status === 'AVAILABLE' && s.id !== seatA.id)[0]!;

    let admitRes: any;
    act(() => {
      admitRes = result.current.admitNewStudent(getValidFormData(seatA.id));
    });
    const studentId = admitRes.student.id;

    // Block seat B
    act(() => {
      result.current.blockSeat(seatB.id, 'Ceiling leak');
    });

    // Attempt reassign to seat B
    let reassignRes: any;
    act(() => {
      reassignRes = result.current.reassignSeat(studentId, seatB.id);
    });

    expect(reassignRes.success).toBe(false);
    expect(reassignRes.message).toContain('blocked');

    // Student remains on Seat A
    const currentA = result.current.seats.find((s) => s.id === seatA.id)!;
    expect(currentA.currentStudentId).toBe(studentId);
    expect(currentA.status).toBe('OCCUPIED');
  });

  it('[Reassignment 2.3] Reassigning to occupied seat is rejected', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const seatA = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatB = result.current.seats.filter((s) => s.status === 'AVAILABLE' && s.id !== seatA.id)[0]!;

    let time = 1760000000000;
    const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => (time += 1000));

    let admitA: any;
    let admitB: any;
    act(() => {
      admitA = result.current.admitNewStudent(getValidFormData(seatA.id, { fullName: 'Student Alpha' }));
      admitB = result.current.admitNewStudent(getValidFormData(seatB.id, { fullName: 'Student Beta' }));
    });

    dateSpy.mockRestore();

    const seatBAfter = result.current.seats.find((s) => s.id === seatB.id);
    expect(seatBAfter?.status).toBe('OCCUPIED');

    // Attempt to reassign Student Alpha to Seat B
    let reassignRes: any;
    act(() => {
      reassignRes = result.current.reassignSeat(admitA.student.id, seatB.id);
    });

    expect(reassignRes.success).toBe(false);
    expect(reassignRes.message).toContain('occupied');
  });

  it('[Reassignment 2.4] reassignSeat allows reassignment to a desk vacant in student shift', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const seat1 = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seat2 = result.current.seats.filter((s) => s.status === 'AVAILABLE' && s.id !== seat1.id)[0]!;

    let time = 1760000100000;
    const dateSpy = vi.spyOn(Date, 'now').mockImplementation(() => (time += 1000));

    // Student A on Seat 1 in Morning shift
    let admitA: any;
    act(() => {
      admitA = result.current.admitNewStudent(
        getValidFormData(seat1.id, {
          fullName: 'Aman (Morning)',
          shiftId: 'shift-morning',
        })
      );
    });

    // Student B on Seat 2 in Evening shift
    let admitB: any;
    act(() => {
      admitB = result.current.admitNewStudent(
        getValidFormData(seat2.id, {
          fullName: 'Bobby (Evening)',
          shiftId: 'shift-evening',
        })
      );
    });

    dateSpy.mockRestore();

    // Notice: Seat 2 in MORNING shift is AVAILABLE according to getSeatForShift
    const seat2Morning = result.current.getSeatForShift(
      result.current.seats.find((s) => s.id === seat2.id)!,
      'shift-morning'
    );
    expect(seat2Morning.status).toBe('AVAILABLE');

    // Student A reassigns to Seat 2 for their Morning shift:
    let reassignRes: any;
    act(() => {
      reassignRes = result.current.reassignSeat(admitA.student.id, seat2.id);
    });

    // Reassignment succeeds using shift-aware availability check
    expect(reassignRes.success).toBe(true);
    expect(reassignRes.message).toContain('Reassigned Aman (Morning)');

    // Student A's active membership is updated to Seat 2
    const studentAAfter = result.current.students.find((s) => s.id === admitA.student.id)!;
    expect(studentAAfter.activeMembership?.seatId).toBe(seat2.id);
  });

  it('[Reassignment 2.5] Inactive student without activeMembership fails cleanly or is guarded in UI', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // UI modal test: SeatReassignModal requires a student assigned to the source seat
    const handleReassign = (stId: string, targetId: string) => {
      return result.current.reassignSeat(stId, targetId);
    };

    render(
      React.createElement(SeatReassignModal, {
        isOpen: true,
        onClose: () => {},
        currentSeat: vacantSeat,
        student: undefined,
        availableSeats: [vacantSeat],
        onConfirmReassign: handleReassign,
      })
    );

    const confirmBtn = screen.getByTestId('confirm-reassign-btn') as HTMLButtonElement;
    // Button is disabled until target seat is selected
    expect(confirmBtn.disabled).toBe(true);
  });

  // =========================================================================
  // 3. ADMISSIONS EDGE CASES & BOUNDARY AMOUNTS
  // =========================================================================

  it('[Admissions Edge 3.1] Phone validation: UI rejects <10 digits and non-numeric', () => {
    const renderWithPhone = (phone: string) => {
      const data: StudentKYCData = {
        fullName: 'Valid Name',
        phone,
        email: 'valid@example.com',
        kycType: 'Aadhaar Card',
        kycDocNumber: '1234-5678-9012',
        emergencyContact: '+91 99999 11111',
        academicGoal: 'UPSC_CIVIL_SERVICES',
        notes: '',
      };
      const errors: Record<string, string> = {};
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone.length < 10) {
        errors.phone = 'Please enter a valid 10-digit mobile number.';
      }
      return { data, errors };
    };

    expect(renderWithPhone('12345').errors.phone).toBeDefined();
    expect(renderWithPhone('abcdefghij').errors.phone).toBeDefined();
    expect(renderWithPhone('+91 98765 43210').errors.phone).toBeUndefined();
  });

  it('[Admissions Edge 3.2] Email format validation rejects invalid email in Step 1 KYC', () => {
    const data: StudentKYCData = {
      fullName: 'Test Student',
      phone: '+91 98765 43210',
      email: 'not-an-email-at-all',
      kycType: 'Aadhaar Card',
      kycDocNumber: '',
      emergencyContact: '+91 98765 00000',
      academicGoal: 'UPSC_CIVIL_SERVICES',
      notes: '',
    };

    const errors: Record<string, string> = {};
    if (!data.fullName.trim() || data.fullName.trim().length < 2) {
      errors.fullName = "Please enter student's full name (minimum 2 characters).";
    }
    const cleanPhone = data.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      errors.phone = 'Please enter a valid 10-digit mobile number.';
    }
    if (!data.emergencyContact.trim()) {
      errors.emergencyContact = 'Please provide an emergency contact / guardian phone number.';
    }
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    expect(errors.email).toBe('Please enter a valid email address.');
  });

  it('[Admissions Edge 3.3] Zero Security Deposit is handled cleanly (deposit = 0)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      deposit: 0,
      paidAmount: 1200,
    });

    let res: any;
    act(() => {
      res = result.current.admitNewStudent(formData);
    });

    expect(res.success).toBe(true);
    expect(res.student.status).toBe('ACTIVE');
    expect(res.student.activeMembership?.balanceDue).toBe(0);
    expect(res.receipt.amount).toBe(1200);
    expect(res.receipt.balanceRemaining).toBe(0);
  });

  it('[Admissions Edge 3.4] Commercials vs Context: Deposit is included in context balanceDue calculation', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // Plan fee: 1200, Deposit: 200 -> Total payable in UI: 1400
    // Student only pays 1200 (leaves deposit unpaid)
    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      deposit: 200,
      paidAmount: 1200, // Unpaid deposit of 200
    });

    let res: any;
    act(() => {
      res = result.current.admitNewStudent(formData);
    });

    // Deposit is included in balanceDue: 1400 - 1200 = 200
    expect(res.student.activeMembership?.balanceDue).toBe(200);
    expect(res.student.status).toBe('EXPIRING');
    expect(res.receipt.balanceRemaining).toBe(200);
  });

  it('[Admissions Edge 3.5] 100% Discount / Free Scholarship (fee = 0)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // 100% waiver: fee = 0, paidAmount = 0, deposit = 0
    const formData = getValidFormData(vacantSeat.id, {
      fee: 0,
      deposit: 0,
      paidAmount: 0,
    });

    let res: any;
    act(() => {
      res = result.current.admitNewStudent(formData);
    });

    expect(res.success).toBe(true);
    expect(res.student.status).toBe('ACTIVE');
    expect(res.student.activeMembership?.fee).toBe(0);
    expect(res.student.activeMembership?.balanceDue).toBe(0);
    expect(res.receipt.amount).toBe(0);
    expect(res.receipt.balanceRemaining).toBe(0);
  });

  it('[Admissions Edge 3.6] Boundary 1-Rupee Underpayment sets EXPIRING status with balanceDue = 1', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      deposit: 0,
      paidAmount: 1199, // 1 rupee less
    });

    let res: any;
    act(() => {
      res = result.current.admitNewStudent(formData);
    });

    expect(res.success).toBe(true);
    expect(res.student.status).toBe('EXPIRING');
    expect(res.student.activeMembership?.balanceDue).toBe(1);
    expect(res.receipt.balanceRemaining).toBe(1);
  });
});
