import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { AdmissionFormData, Seat, Shift, MembershipPlan } from '@/types';
import { Step1StudentKYC, type StudentKYCData } from '@/components/admissions/Step1StudentKYC';
import { Step2PlanShift } from '@/components/admissions/Step2PlanShift';
import { Step3SeatPicker } from '@/components/admissions/Step3SeatPicker';
import { Step4Commercials } from '@/components/admissions/Step4Commercials';
import { Step5ReviewEnact } from '@/components/admissions/Step5ReviewEnact';
import {
  getMissingStudentDetails,
  isStudentProfileNeedsCompletion,
} from '@/lib/domain/profile-completeness';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tier 1 & 2: Admissions Workflow Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const getValidFormData = (vacantSeatId: string, override: Partial<AdmissionFormData> = {}): AdmissionFormData => ({
    fullName: 'Ravi Shankar',
    phone: '+91 98765 99887',
    email: 'ravi.shankar@example.com',
    kycType: 'Aadhaar Card',
    emergencyContact: '+91 98111 22334 (Brother)',
    planId: 'plan-monthly',
    shiftId: 'shift-morning',
    seatId: vacantSeatId,
    startDate: '2026-10-15',
    fee: 1200,
    deposit: 200,
    paidAmount: 1400,
    paymentMethod: 'UPI',
    paymentRef: 'UPI/998182749102',
    notes: 'Preparing for UPSC Civil Services',
    ...override,
  });

  // ==========================================
  // TIER 1: CORE ADMISSIONS WORKFLOW
  // ==========================================

  it('[Tier 1] W2.1 Full Admission with 100% Payment: creates ACTIVE student and issues receipt', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const formData = getValidFormData(vacantSeat.id);

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });

    expect(admissionResult.success).toBe(true);
    expect(admissionResult.student).toBeDefined();
    expect(admissionResult.receipt).toBeDefined();

    const student = admissionResult.student;
    expect(student.fullName).toBe('Ravi Shankar');
    expect(student.status).toBe('ACTIVE');
    expect(student.activeMembership).toBeDefined();
    expect(student.activeMembership?.balanceDue).toBe(0);

    // Verify student is added to context roster
    const inContext = result.current.students.find((s) => s.id === student.id);
    expect(inContext).toBeDefined();
  });

  it('[Tier 1] W2.2 Auto ID Generation: assigns unique student code in APX-XXXX and receipt format', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(getValidFormData(vacantSeat.id));
    });

    const studentCode = admissionResult.student.studentCode;
    expect(studentCode).toMatch(/^APX-\d{4}$/);

    const receiptNo = admissionResult.receipt.receiptNo;
    expect(receiptNo).toMatch(/^APX-2026-\d{3}$/);
  });

  it('[Tier 1] W2.3 Duration Calculation: computes endDate based on plan durationDays', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // Monthly Plan: 30 days
    const formData = getValidFormData(vacantSeat.id, {
      planId: 'plan-monthly',
      startDate: '2026-10-01',
    });

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });
    const membership = admissionResult.student.activeMembership!;

    expect(membership.startDate).toBe('2026-10-01');
    expect(membership.endDate).toBe('2026-10-31');
  });

  it('[Tier 1] W2.4 Instant Seat Locking: updates target seat to OCCUPIED with student details', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const targetSeatId = vacantSeat.id;

    const formData = getValidFormData(targetSeatId);
    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });

    const afterSeat = result.current.seats.find((s) => s.id === targetSeatId)!;
    expect(afterSeat.status).toBe('OCCUPIED');
    expect(afterSeat.currentStudentId).toBe(admissionResult.student.id);
    expect(afterSeat.currentStudentName).toBe('Ravi Shankar');
    expect(afterSeat.currentStudentPhone).toBe('+91 98765 99887');
    expect(afterSeat.expiryDate).toBe(admissionResult.student.activeMembership?.endDate);
  });

  it('[Tier 1] W2.5 Payment Ledger Integration & Active Receipt Modal Trigger', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const initialPaymentsCount = result.current.payments.length;
    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(getValidFormData(vacantSeat.id));
    });

    // Payments ledger must contain new receipt
    expect(result.current.payments.length).toBe(initialPaymentsCount + 1);
    expect(result.current.payments[0].id).toBe(admissionResult.receipt.id);

    // Active receipt must be set for printable modal
    expect(result.current.activeReceipt?.id).toBe(admissionResult.receipt.id);
  });

  // ==========================================
  // TIER 2: BOUNDARY & VALIDATION
  // ==========================================

  it('[Tier 2] Partial Payment Admission: student status EXPIRING and balanceDue calculated accurately', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // Fee: 1200, paidAmount: 800 -> balanceDue: 400
    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      deposit: 0,
      paidAmount: 800,
    });

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });
    const student = admissionResult.student;

    expect(student.status).toBe('EXPIRING');
    expect(student.activeMembership?.balanceDue).toBe(400);

    // Seat balanceDue must also reflect 400
    const seat = result.current.seats.find((s) => s.id === student.activeMembership?.seatId)!;
    expect(seat.balanceDue).toBe(400);

    // Receipt reflects remaining balance
    expect(admissionResult.receipt.balanceRemaining).toBe(400);
  });

  it('[Tier 2] Zero Down-Payment Admission: total fee is recorded as balance due', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      deposit: 0,
      paidAmount: 0,
    });

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });
    expect(admissionResult.student.activeMembership?.balanceDue).toBe(1200);
    expect(admissionResult.student.status).toBe('EXPIRING');
    expect(admissionResult.receipt.amount).toBe(0);
    expect(admissionResult.receipt.balanceRemaining).toBe(1200);
  });

  it('[Tier 2] Overpayment Clamping: paying more than fee clamps balance due to zero', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const formData = getValidFormData(vacantSeat.id, {
      fee: 1200,
      paidAmount: 1500,
    });

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });
    expect(admissionResult.student.activeMembership?.balanceDue).toBe(0);
    expect(admissionResult.student.status).toBe('ACTIVE');
    expect(admissionResult.receipt.balanceRemaining).toBe(0);
  });

  it('[Tier 2] Quarterly Pass Duration: computes 90-day expiry accurately', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    const formData = getValidFormData(vacantSeat.id, {
      planId: 'plan-quarterly',
      startDate: '2026-10-01',
      fee: 3200,
      paidAmount: 3200,
    });

    let admissionResult: any;
    act(() => {
      admissionResult = result.current.admitNewStudent(formData);
    });
    const membership = admissionResult.student.activeMembership!;

    expect(membership.planId).toBe('plan-quarterly');
    expect(membership.planName).toBe('Quarterly Pass');

    const start = new Date('2026-10-01');
    const end = new Date(membership.endDate);
    const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 3600 * 24));
    expect(diffDays).toBe(90);
  });

  it('[Tier 2] Multi-rail Payment References: UPI reference and cash fallback', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    // Cash payment has no required refId
    const cashForm = getValidFormData(vacantSeat.id, {
      paymentMethod: 'CASH',
      paymentRef: undefined,
    });
    let cashRes: any;
    act(() => {
      cashRes = result.current.admitNewStudent(cashForm);
    });
    expect(cashRes.receipt.method).toBe('CASH');

    // UPI payment generates or saves refId on a vacant seat
    const secondVacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE' && s.id !== vacantSeat.id)!;
    const upiForm = getValidFormData(secondVacantSeat.id, {
      paymentMethod: 'UPI',
      paymentRef: 'UPI/CUSTOM-REF-999',
    });
    let upiRes: any;
    act(() => {
      upiRes = result.current.admitNewStudent(upiForm);
    });
    expect(upiRes.receipt.refId).toBe('UPI/CUSTOM-REF-999');
  });

  it('[Tier 2] Multi-Shift Seat Sharing: same physical desk can be allocated across distinct shifts without conflict', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    // Student A takes morning shift
    let resA: any;
    act(() => {
      resA = result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Aman Verma',
          phone: '+91 91111 22222',
          shiftId: 'shift-morning',
        })
      );
    });
    expect(resA.success).toBe(true);

    // Verify seat is OCCUPIED during morning shift
    const currentMorningSeat = result.current.getSeatForShift(
      result.current.seats.find((s) => s.id === seatId)!,
      'shift-morning'
    );
    expect(currentMorningSeat.status).toBe('OCCUPIED');
    expect(currentMorningSeat.currentStudentName).toBe('Aman Verma');

    // In evening shift, the seat remains AVAILABLE
    const eveningSeat = result.current.getSeatForShift(
      result.current.seats.find((s) => s.id === seatId)!,
      'shift-evening'
    );
    expect(eveningSeat.status).toBe('AVAILABLE');

    // Student B takes evening shift on the SAME seat
    let resB: any;
    act(() => {
      resB = result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Bhavna Sharma',
          phone: '+91 93333 44444',
          shiftId: 'shift-evening',
        })
      );
    });
    expect(resB.success).toBe(true);

    // Both students are registered with the same seat in distinct shifts
    const finalMorningSeat = result.current.getSeatForShift(
      result.current.seats.find((s) => s.id === seatId)!,
      'shift-morning'
    );
    const finalEveningSeat = result.current.getSeatForShift(
      result.current.seats.find((s) => s.id === seatId)!,
      'shift-evening'
    );
    expect(finalMorningSeat.currentStudentName).toBe('Aman Verma');
    expect(finalEveningSeat.currentStudentName).toBe('Bhavna Sharma');
  });

  it('[Tier 2] Full-Day Shift Conflict: full-day reservation blocks station across all shifts', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    const seatId = vacantSeat.id;

    act(() => {
      result.current.admitNewStudent(
        getValidFormData(seatId, {
          fullName: 'Chirag Sethi',
          shiftId: 'shift-fullday',
        })
      );
    });

    const targetSeat = result.current.seats.find((s) => s.id === seatId)!;
    // Checked against morning, afternoon, and evening
    expect(result.current.getSeatForShift(targetSeat, 'shift-morning').status).toBe('OCCUPIED');
    expect(result.current.getSeatForShift(targetSeat, 'shift-afternoon').status).toBe('OCCUPIED');
    expect(result.current.getSeatForShift(targetSeat, 'shift-evening').status).toBe('OCCUPIED');
  });

  it('[Tier 2] Plan Duration Computations: 15-day sprint, half-yearly (180d), and annual pro (365d)', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const availableSeats = result.current.seats.filter((s) => s.status === 'AVAILABLE');
    expect(availableSeats.length).toBeGreaterThanOrEqual(3);

    // 15-day sprint
    let res15: any;
    act(() => {
      res15 = result.current.admitNewStudent(
        getValidFormData(availableSeats[0].id, {
          planId: 'plan-sprint',
          startDate: '2026-11-01',
        })
      );
    });
    expect(res15.student.activeMembership?.endDate).toBe('2026-11-16');

    // 180-day half yearly
    let res180: any;
    act(() => {
      res180 = result.current.admitNewStudent(
        getValidFormData(availableSeats[1].id, {
          planId: 'plan-halfyearly',
          startDate: '2026-01-01',
        })
      );
    });
    const d1 = new Date('2026-01-01');
    const d2 = new Date(res180.student.activeMembership?.endDate);
    expect(Math.round((d2.getTime() - d1.getTime()) / (1000 * 3600 * 24))).toBe(180);

    // 365-day annual pro
    let res365: any;
    act(() => {
      res365 = result.current.admitNewStudent(
        getValidFormData(availableSeats[2].id, {
          planId: 'plan-annual',
          startDate: '2026-01-01',
        })
      );
    });
    const d3 = new Date(res365.student.activeMembership?.endDate);
    expect(Math.round((d3.getTime() - d1.getTime()) / (1000 * 3600 * 24))).toBe(365);
  });

  it('[Tier 2] Card Payment Support: records method CARD and generates reference', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;

    let cardRes: any;
    act(() => {
      cardRes = result.current.admitNewStudent(
        getValidFormData(vacantSeat.id, {
          paymentMethod: 'CARD',
          paymentRef: undefined, // test auto generator
        })
      );
    });

    expect(cardRes.receipt.method).toBe('CARD');
    expect(cardRes.receipt.refId).toMatch(/^CARD\/\d+$/);
  });

  // ==========================================
  // COMPONENT UNIT TESTS (WIZARD STEPS 1 - 5)
  // ==========================================

  it('[Component] Step 1 (Student KYC): renders inputs, handles changes, and renders field errors', () => {
    const handleChange = vi.fn();
    const initialData = {
      fullName: 'Vikram Batra',
      phone: '+91 98888 77777',
      email: 'vikram@example.com',
      kycType: 'Aadhaar Card',
      kycDocNumber: 'XXXX-9876',
      emergencyContact: '+91 99999 88888',
      academicGoal: 'UPSC_CIVIL_SERVICES',
    };

    const { rerender } = render(
      React.createElement(Step1StudentKYC, { formData: initialData, onChange: handleChange })
    );

    const nameInput = screen.getByTestId('input-fullname') as HTMLInputElement;
    expect(nameInput.value).toBe('Vikram Batra');

    fireEvent.change(nameInput, { target: { value: 'Vikram Batra Captain' } });
    expect(handleChange).toHaveBeenCalledWith({ fullName: 'Vikram Batra Captain' });

    // Render with validation errors
    rerender(
      React.createElement(Step1StudentKYC, {
        formData: initialData,
        onChange: handleChange,
        errors: { fullName: 'Please enter at least 2 characters.' },
      })
    );
    expect(screen.getByText('Please enter at least 2 characters.')).toBeDefined();
  });

  it('[Component] Step 2 (Plan & Shift): renders plans, shifts, and handles selections', () => {
    const handleSelectPlan = vi.fn();
    const handleSelectShift = vi.fn();
    const handleDateChange = vi.fn();

    const mockPlans: MembershipPlan[] = [
      { id: 'plan-monthly', name: 'Monthly Pass', durationDays: 30, basePrice: 1200 },
      { id: 'plan-quarterly', name: 'Quarterly Pass', durationDays: 90, basePrice: 3200 },
    ];
    const mockShifts: Shift[] = [
      { id: 'shift-morning', name: 'Morning Shift', code: 'MORN', startTime: '06:00 AM', endTime: '02:00 PM' },
      { id: 'shift-evening', name: 'Evening Shift', code: 'EVEN', startTime: '02:00 PM', endTime: '10:00 PM' },
    ];

    render(
      React.createElement(Step2PlanShift, {
        plans: mockPlans,
        shifts: mockShifts,
        selectedPlanId: 'plan-monthly',
        onSelectPlan: handleSelectPlan,
        selectedShiftId: 'shift-morning',
        onSelectShift: handleSelectShift,
        startDate: '2026-10-01',
        onChangeStartDate: handleDateChange,
      })
    );

    expect(screen.getByText('Monthly Pass')).toBeDefined();
    expect(screen.getAllByText('Morning Shift').length).toBeGreaterThan(0);

    // Click quarterly plan
    fireEvent.click(screen.getByTestId('plan-card-plan-quarterly'));
    expect(handleSelectPlan).toHaveBeenCalledWith('plan-quarterly');

    // Click evening shift
    fireEvent.click(screen.getByTestId('shift-card-shift-evening'));
    expect(handleSelectShift).toHaveBeenCalledWith('shift-evening');

    // Check computed expiration date (2026-10-01 + 30 days = 2026-10-31)
    expect(screen.getByTestId('computed-end-date').textContent).toBe('2026-10-31');
  });

  it('[Component] Step 3 (Seat Picker): toggles floor, selects vacant seat, and disables occupied seat', () => {
    const handleSelectFloor = vi.fn();
    const handleSelectSeat = vi.fn();

    const mockShift: Shift = {
      id: 'shift-morning',
      name: 'Morning Shift',
      code: 'MORN',
      startTime: '06:00 AM',
      endTime: '02:00 PM',
    };

    const mockSeats: Seat[] = [
      {
        id: 'seat-1',
        seatCode: 'S-001',
        floor: 1,
        type: 'RESERVED',
        status: 'AVAILABLE',
      },
      {
        id: 'seat-2',
        seatCode: 'S-002',
        floor: 1,
        type: 'RESERVED',
        status: 'OCCUPIED',
        currentStudentName: 'Devika Nair',
      },
      {
        id: 'seat-f2-1',
        seatCode: 'S-041',
        floor: 2,
        type: 'RESERVED',
        status: 'AVAILABLE',
      },
    ];

    render(
      React.createElement(Step3SeatPicker, {
        seats: mockSeats,
        shift: mockShift,
        floor: 1,
        onSelectFloor: handleSelectFloor,
        selectedSeatId: 'seat-1',
        onSelectSeat: handleSelectSeat,
      })
    );

    // Click Floor 2
    fireEvent.click(screen.getByTestId('seat-picker-floor-2'));
    expect(handleSelectFloor).toHaveBeenCalledWith(2);

    // Available seat can be clicked
    const seat1Btn = screen.getByTestId('picker-seat-S-001');
    fireEvent.click(seat1Btn);
    expect(handleSelectSeat).toHaveBeenCalledWith('seat-1');

    // Occupied seat is disabled
    const seat2Btn = screen.getByTestId('picker-seat-S-002') as HTMLButtonElement;
    expect(seat2Btn.disabled).toBe(true);
  });

  it('[Component] Step 4 (Commercials): calculates totals and handles payment modes including CARD', () => {
    const handleChangeDeposit = vi.fn();
    const handleChangePaidAmount = vi.fn();
    const handleChangePaymentMethod = vi.fn();
    const handleChangePaymentRef = vi.fn();

    const plan: MembershipPlan = {
      id: 'plan-monthly',
      name: 'Monthly Pass',
      durationDays: 30,
      basePrice: 1200,
    };

    render(
      React.createElement(Step4Commercials, {
        plan,
        deposit: 200,
        onChangeDeposit: handleChangeDeposit,
        paidAmount: 1400,
        onChangePaidAmount: handleChangePaidAmount,
        paymentMethod: 'UPI',
        onChangePaymentMethod: handleChangePaymentMethod,
        paymentRef: 'UPI/12345',
        onChangePaymentRef: handleChangePaymentRef,
      })
    );

    // Total charge is 1200 + 200 = 1400
    expect(screen.getByTestId('total-charge').textContent).toContain('1,400');

    // Deposit change
    const depositInput = screen.getByTestId('input-deposit');
    fireEvent.change(depositInput, { target: { value: '300' } });
    expect(handleChangeDeposit).toHaveBeenCalledWith(300);

    // Paid amount change
    const paidInput = screen.getByTestId('input-paid-amount');
    fireEvent.change(paidInput, { target: { value: '1000' } });
    expect(handleChangePaidAmount).toHaveBeenCalledWith(1000);

    // Switch payment mode to CARD
    const cardBtn = screen.getByTestId('payment-method-CARD');
    fireEvent.click(cardBtn);
    expect(handleChangePaymentMethod).toHaveBeenCalledWith('CARD');
  });

  it('[Component] Step 5 (Review & Enact): renders dossier, handles rules checkbox, and invokes confirmation', () => {
    const handleConfirm = vi.fn();

    const kycData = {
      fullName: 'Meera Rajput',
      phone: '+91 95555 44444',
      email: 'meera@studyspace.in',
      kycType: 'Aadhaar Card',
      emergencyContact: '+91 91111 00000',
      academicGoal: 'UPSC_CIVIL_SERVICES',
    };

    const plan: MembershipPlan = {
      id: 'plan-monthly',
      name: 'Monthly Pass',
      durationDays: 30,
      basePrice: 1200,
    };

    const shift: Shift = {
      id: 'shift-morning',
      name: 'Morning Shift',
      code: 'MORN',
      startTime: '06:00 AM',
      endTime: '02:00 PM',
    };

    const seat: Seat = {
      id: 'seat-10',
      seatCode: 'S-010',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
    };

    render(
      React.createElement(Step5ReviewEnact, {
        kycData,
        plan,
        shift,
        seat,
        startDate: '2026-10-15',
        deposit: 200,
        paidAmount: 1400,
        paymentMethod: 'CARD',
        paymentRef: 'CARD/4921',
        onConfirmAdmission: handleConfirm,
      })
    );

    expect(screen.getByText('Meera Rajput')).toBeDefined();
    expect(screen.getByText('+91 95555 44444')).toBeDefined();
    expect(screen.getByText('Seat S-010 (Floor 1)')).toBeDefined();
    expect(screen.getByText('CARD/4921')).toBeDefined();

    // Confirm button click
    const enactBtn = screen.getByTestId('enact-admission-btn');
    expect(enactBtn).toBeDefined();
    fireEvent.click(enactBtn);
    expect(handleConfirm).toHaveBeenCalled();
  });

  it('[Component & Domain] marks Emergency / Guardian Phone optional and does not flag missing emergencyContact as incomplete', () => {
    const kycData: StudentKYCData = {
      fullName: 'Rohan Desai',
      phone: '9822011223',
      email: '',
      kycType: 'Aadhaar Card',
      kycDocNumber: '',
      emergencyContact: '',
      academicGoal: 'UPSC_CIVIL_SERVICES',
    };

    render(
      React.createElement(Step1StudentKYC, {
        formData: kycData,
        onChange: vi.fn(),
      })
    );

    const labelEl = screen.getByText(/Emergency \/ Guardian Phone/i).closest('label');
    expect(labelEl?.textContent).toContain('(Optional)');
    expect(labelEl?.textContent).not.toContain('*');

    const missing = getMissingStudentDetails({
      id: 'stu-test-1',
      studentCode: 'APX-9999',
      fullName: 'Rohan Desai',
      phone: '9822011223',
      email: 'rohan@example.com',
      status: 'ACTIVE',
      joinDate: '2026-12-24',
      examTarget: 'UPSC_CIVIL_SERVICES',
    });
    expect(missing).toEqual([]);
    expect(
      isStudentProfileNeedsCompletion({
        id: 'stu-test-1',
        studentCode: 'APX-9999',
        fullName: 'Rohan Desai',
        phone: '9822011223',
        email: 'rohan@example.com',
        status: 'ACTIVE',
        joinDate: '2026-12-24',
        examTarget: 'UPSC_CIVIL_SERVICES',
      })
    ).toBe(false);
  });

  it('[Component] Step 1 renders upfront Profile Photo picker with Choose Image and one-click remove', () => {
    const handleChange = vi.fn();
    const kycData: StudentKYCData = {
      fullName: 'Priya Sharma',
      phone: '+91 98220 11223',
      email: '',
      kycType: 'Aadhaar Card',
      kycDocNumber: '',
      emergencyContact: '',
      academicGoal: 'UPSC_CIVIL_SERVICES',
      avatarUrl: 'https://cdn.example.com/priya.jpg',
    };

    const { rerender } = render(
      React.createElement(Step1StudentKYC, {
        formData: kycData,
        onChange: handleChange,
      })
    );

    expect(screen.getByText('Profile Photo')).toBeDefined();
    expect(screen.getByTestId('admissions-member-photo-choose').textContent).toContain(
      'Change Image'
    );
    fireEvent.click(screen.getByTestId('admissions-member-photo-remove'));
    expect(handleChange).toHaveBeenCalledWith({ avatarUrl: undefined });

    rerender(
      React.createElement(Step1StudentKYC, {
        formData: {
          ...kycData,
          avatarUrl: undefined,
          kycDocUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
        },
        onChange: handleChange,
      })
    );
    expect(screen.getByTestId('admissions-member-photo-choose').textContent).toContain(
      'Choose Image'
    );
    expect(screen.queryByTestId('admissions-member-photo-remove')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: /KYC document, DOB, address/i })
    );
    expect(screen.getByText('ID Proof Document')).toBeDefined();
    expect(screen.getByTestId('admissions-kyc-doc-url-choose').textContent).toContain(
      'Change File'
    );
    fireEvent.click(screen.getByTestId('admissions-kyc-doc-url-remove'));
    expect(handleChange).toHaveBeenCalledWith({ kycDocUrl: undefined });
  });
});

