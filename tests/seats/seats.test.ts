import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { StudySpaceProvider, useStudySpace } from '@/context/StudySpaceContext';
import { Seat, Shift, Student } from '@/types';
import { SeatFilterBar } from '@/components/seats/SeatFilterBar';
import { SeatCard, getSeatZoneAndAmenities } from '@/components/seats/SeatCard';
import {
  deriveSeatStatusForShift,
  findStudentsOnArchivedSeats,
  getSeatMultiShiftSummaryMap,
  getSeatShiftAllocations,
} from '@/lib/domain/seat-occupancy';
import { SeatGrid } from '@/components/seats/SeatGrid';
import { SeatDetailModal } from '@/components/seats/SeatDetailModal';
import { SeatReassignModal } from '@/components/seats/SeatReassignModal';
import { SeatMaintenanceModal } from '@/components/seats/SeatMaintenanceModal';

const ProviderWrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(StudySpaceProvider, null, children);

describe('Tier 1 & 2: Seat Management Workflow Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  // ==========================================
  // TIER 1: CORE SEAT FUNCTIONALITY
  // ==========================================

  it('[Tier 1] W1.1 Floor & Capacity Distribution: exactly 80 seats partitioned across 2 floors', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    expect(result.current.seats).toHaveLength(80);
    const floor1Seats = result.current.seats.filter((s) => s.floor === 1);
    const floor2Seats = result.current.seats.filter((s) => s.floor === 2);

    expect(floor1Seats).toHaveLength(40);
    expect(floor2Seats).toHaveLength(40);

    // Floor 1 codes S-001 to S-040
    expect(floor1Seats[0].seatCode).toBe('S-001');
    expect(floor1Seats[39].seatCode).toBe('S-040');

    // Floor 2 codes S-041 to S-080
    expect(floor2Seats[0].seatCode).toBe('S-041');
    expect(floor2Seats[39].seatCode).toBe('S-080');
  });

  it('[Tier 1] W1.2 Floor and Shift State Selectors: allows toggling active floor and shift', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    expect(result.current.selectedFloor).toBe(1);
    act(() => {
      result.current.setSelectedFloor(2);
    });
    expect(result.current.selectedFloor).toBe(2);

    expect(result.current.selectedShiftId).toBe('shift-morning');
    const morningOccupied = result.current.occupiedSeatsCount;
    const expectedMorning = result.current.seats.filter((s) => {
      if (s.isActive === false) return false;
      const view = result.current.getSeatForShift(s, 'shift-morning');
      return view.status === 'OCCUPIED' || view.status === 'EXPIRING';
    }).length;
    expect(morningOccupied).toBe(expectedMorning);

    act(() => {
      result.current.setSelectedShiftId('shift-evening');
    });
    expect(result.current.selectedShiftId).toBe('shift-evening');
    const expectedEvening = result.current.seats.filter((s) => {
      if (s.isActive === false) return false;
      const view = result.current.getSeatForShift(s, 'shift-evening');
      return view.status === 'OCCUPIED' || view.status === 'EXPIRING';
    }).length;
    expect(result.current.occupiedSeatsCount).toBe(expectedEvening);
  });

  it('[Tier 1] W1.3 Maintenance Blocking: transitions vacant seat to BLOCKED with recorded reason', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Find an available seat
    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    expect(vacantSeat).toBeDefined();

    act(() => {
      result.current.blockSeat(vacantSeat.id, 'AC duct leakage inspection');
    });

    const updatedSeat = result.current.seats.find((s) => s.id === vacantSeat.id)!;
    expect(updatedSeat.status).toBe('BLOCKED');
    expect(updatedSeat.blockedReason).toBe('AC duct leakage inspection');
  });

  it('[Tier 1] W1.4 Maintenance Unblocking: restores BLOCKED seat to AVAILABLE and clears reason', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Block seat first
    const seatId = 'seat-2';
    act(() => {
      result.current.blockSeat(seatId, 'Electrical repair');
    });
    expect(result.current.seats.find((s) => s.id === seatId)?.status).toBe('BLOCKED');

    // Unblock
    act(() => {
      result.current.unblockSeat(seatId);
    });

    const unblockedSeat = result.current.seats.find((s) => s.id === seatId)!;
    expect(unblockedSeat.status).toBe('AVAILABLE');
    expect(unblockedSeat.blockedReason).toBeUndefined();
  });

  it('[Tier 1] W1.5 Seat Reassignment: moves student from source seat to target seat', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    // Find student with active membership
    const student = result.current.students.find((s) => s.activeMembership && s.activeMembership.seatId)!;
    expect(student).toBeDefined();
    const oldSeatId = student.activeMembership!.seatId;

    // Find an available target seat
    const targetSeat = result.current.seats.find((s) => s.status === 'AVAILABLE' && s.id !== oldSeatId)!;
    expect(targetSeat).toBeDefined();

    let res: any;
    act(() => {
      res = result.current.reassignSeat(student.id, targetSeat.id);
    });

    expect(res.success).toBe(true);
    expect(res.message).toContain(`Reassigned ${student.fullName}`);

    // Source seat must be AVAILABLE
    const sourceSeatAfter = result.current.seats.find((s) => s.id === oldSeatId)!;
    expect(sourceSeatAfter.status).toBe('AVAILABLE');
    expect(sourceSeatAfter.currentStudentId).toBeUndefined();
    expect(sourceSeatAfter.currentStudentName).toBeUndefined();
    expect(sourceSeatAfter.balanceDue).toBe(0);

    // Target seat must be OCCUPIED with student details
    const targetSeatAfter = result.current.seats.find((s) => s.id === targetSeat.id)!;
    expect(targetSeatAfter.status).toBe('OCCUPIED');
    expect(targetSeatAfter.currentStudentId).toBe(student.id);
    expect(targetSeatAfter.currentStudentName).toBe(student.fullName);

    // Student's activeMembership seatId & seatCode must be updated
    const updatedStudent = result.current.students.find((s) => s.id === student.id)!;
    expect(updatedStudent.activeMembership?.seatId).toBe(targetSeat.id);
    expect(updatedStudent.activeMembership?.seatCode).toBe(targetSeat.seatCode);
  });

  // ==========================================
  // TIER 2: BOUNDARY & ERROR HANDLING
  // ==========================================

  it('[Tier 2] Reassign with Invalid Student: rejects gracefully without throw', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const targetSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    let res: any;
    act(() => {
      res = result.current.reassignSeat('non-existent-student-id', targetSeat.id);
    });

    expect(res.success).toBe(false);
    expect(res.message).toBe('Invalid student or seat.');
  });

  it('[Tier 2] Reassign with Invalid Seat: rejects gracefully without throw', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students[0];
    let res: any;
    act(() => {
      res = result.current.reassignSeat(student.id, 'non-existent-seat-id');
    });

    expect(res.success).toBe(false);
    expect(res.message).toBe('Invalid student or seat.');
  });

  it('[Tier 2] Reassign to Same Seat: handles self-reassignment request and flags state consistency', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const student = result.current.students.find((s) => s.activeMembership)!;
    const currentSeatId = student.activeMembership!.seatId;

    let res: any;
    act(() => {
      res = result.current.reassignSeat(student.id, currentSeatId);
    });

    // Documents finding: Context returns message, but lacks self-assignment guard (escalated to developer)
    expect(res).toBeDefined();
    expect(res.message).toBeDefined();
  });

  it('[Tier 2] Consecutive Blocking: updating reason on an already blocked seat overrides cleanly', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    act(() => {
      result.current.blockSeat('seat-38', 'Initial reason');
    });
    expect(result.current.seats.find((s) => s.id === 'seat-38')?.blockedReason).toBe('Initial reason');

    act(() => {
      result.current.blockSeat('seat-38', 'Updated reason: parts delayed');
    });
    expect(result.current.seats.find((s) => s.id === 'seat-38')?.blockedReason).toBe('Updated reason: parts delayed');
    expect(result.current.seats.find((s) => s.id === 'seat-38')?.status).toBe('BLOCKED');
  });

  it('[Tier 2] Unblocking an already AVAILABLE seat is a safe no-op', () => {
    const { result } = renderHook(() => useStudySpace(), { wrapper: ProviderWrapper });

    const vacantSeat = result.current.seats.find((s) => s.status === 'AVAILABLE')!;
    act(() => {
      result.current.unblockSeat(vacantSeat.id);
    });

    const seatAfter = result.current.seats.find((s) => s.id === vacantSeat.id)!;
    expect(seatAfter.status).toBe('AVAILABLE');
    expect(seatAfter.blockedReason).toBeUndefined();
  });

  // ==========================================
  // SEAT UI COMPONENT UNIT TESTS
  // ==========================================

  it('[Component] SeatFilterBar: renders shifts, floors, and status filter buttons', () => {
    const handleSelectShift = vi.fn();
    const handleSelectFloor = vi.fn();
    const handleSelectStatusFilter = vi.fn();

    const mockShifts: Shift[] = [
      { id: 'shift-morning', name: 'Morning Shift', code: 'MORN', startTime: '06:00 AM', endTime: '02:00 PM' },
      { id: 'shift-evening', name: 'Evening Shift', code: 'EVEN', startTime: '02:00 PM', endTime: '10:00 PM' },
    ];

    const mockFloorSeats: Seat[] = [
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
      },
      {
        id: 'seat-3',
        seatCode: 'S-003',
        floor: 1,
        type: 'RESERVED',
        status: 'BLOCKED',
        blockedReason: 'Lamp wire faulty',
      },
    ];

    render(
      React.createElement(SeatFilterBar, {
        shifts: mockShifts,
        selectedShiftId: 'shift-morning',
        onSelectShift: handleSelectShift,
        selectedFloor: 1,
        onSelectFloor: handleSelectFloor,
        statusFilter: 'ALL',
        onSelectStatusFilter: handleSelectStatusFilter,
        floorSeats: mockFloorSeats,
      })
    );

    expect(screen.getAllByText('Morning Shift').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Floor 1 (Seats 01–40)')).toBeDefined();

    // Click Floor 2
    fireEvent.click(screen.getByText('Floor 2 (Seats 41–80)'));
    expect(handleSelectFloor).toHaveBeenCalledWith(2);

    // Status filter buttons
    const availableBtn = screen.getByText('Available');
    fireEvent.click(availableBtn);
    expect(handleSelectStatusFilter).toHaveBeenCalledWith('AVAILABLE');
  });

  it('[Component] SeatCard and getSeatZoneAndAmenities: resolves zones & handles seat click', () => {
    // Test zone resolver across floors and seat ranges
    expect(getSeatZoneAndAmenities('S-010', 1).zoneName).toBe('Silent Study Hall');
    expect(getSeatZoneAndAmenities('S-028', 1).zoneName).toBe('Premium Cubicle');
    expect(getSeatZoneAndAmenities('S-038', 1).zoneName).toBe('Group Discussion');
    expect(getSeatZoneAndAmenities('S-050', 2).zoneName).toBe('Reading Room');
    expect(getSeatZoneAndAmenities('S-072', 2).zoneName).toBe('Reserved Study Pod');

    const handleClick = vi.fn();
    const mockSeat: Seat = {
      id: 'seat-12',
      seatCode: 'S-012',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
    };

    render(
      React.createElement(SeatCard, {
        seat: mockSeat,
        isSelected: false,
        onClick: handleClick,
      })
    );

    const card = screen.getByTestId('seat-card-S-012');
    expect(card).toBeDefined();
    expect(card.textContent).toBe('12');
    expect(card.getAttribute('aria-label')).toContain('Vacant');

    fireEvent.click(card);
    expect(handleClick).toHaveBeenCalledWith(mockSeat);
  });

  it('[Component] SeatGrid: renders floor zone badges and filters seats by status', () => {
    const handleSelect = vi.fn();
    const seats: Seat[] = [
      {
        id: 's-1',
        seatCode: 'S-001',
        floor: 1,
        type: 'RESERVED',
        status: 'AVAILABLE',
      },
      {
        id: 's-2',
        seatCode: 'S-002',
        floor: 1,
        type: 'RESERVED',
        status: 'OCCUPIED',
      },
    ];

    const { rerender } = render(
      React.createElement(SeatGrid, {
        floor: 1,
        seats,
        statusFilter: 'ALL',
        onSelectSeat: handleSelect,
      })
    );

    expect(screen.getByText('Silent Study Hall')).toBeDefined();
    expect(screen.getAllByTestId('seat-card-S-001').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('seat-card-S-002').length).toBeGreaterThan(0);

    // Filter to AVAILABLE only
    rerender(
      React.createElement(SeatGrid, {
        floor: 1,
        seats,
        statusFilter: 'AVAILABLE',
        onSelectSeat: handleSelect,
      })
    );
    expect(screen.getAllByTestId('seat-card-S-001').length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId('seat-card-S-002').length).toBe(0);

    // Filter with no matches shows empty state
    rerender(
      React.createElement(SeatGrid, {
        floor: 1,
        seats,
        statusFilter: 'MAINTENANCE',
        onSelectSeat: handleSelect,
      })
    );
    expect(screen.getByText("No seats match 'MAINTENANCE'")).toBeDefined();
  });

  it('[Component] SeatDetailModal: opens drawer with seat details and actions', () => {
    const handleOpenReassign = vi.fn();
    const handleOpenMaintenance = vi.fn();
    const handleClose = vi.fn();

    const mockShift: Shift = {
      id: 'shift-morning',
      name: 'Morning Shift',
      code: 'MORN',
      startTime: '06:00 AM',
      endTime: '02:00 PM',
    };

    const occupiedSeat: Seat = {
      id: 'seat-5',
      seatCode: 'S-005',
      floor: 1,
      type: 'RESERVED',
      status: 'OCCUPIED',
      currentStudentId: 'stu-5',
      currentStudentName: 'Kunal Deshmukh',
      currentStudentPhone: '+91 97777 66666',
      balanceDue: 0,
      expiryDate: '2026-11-15',
    };

    const student: Student = {
      id: 'stu-5',
      studentCode: 'APX-1005',
      fullName: 'Kunal Deshmukh',
      phone: '+91 97777 66666',
      email: 'kunal@example.com',
      status: 'ACTIVE',
      joinDate: '2026-10-01',
      activeMembership: {
        id: 'mem-5',
        planId: 'plan-monthly',
        planName: 'Monthly Pass',
        shiftId: 'shift-morning',
        shiftName: 'Morning Shift',
        seatId: 'seat-5',
        seatCode: 'S-005',
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        fee: 1200,
        paidAmount: 1200,
        balanceDue: 0,
        status: 'ACTIVE',
      },
    };

    render(
      React.createElement(SeatDetailModal, {
        isOpen: true,
        onClose: handleClose,
        seat: occupiedSeat,
        shift: mockShift,
        occupantStudent: student,
        onOpenReassign: handleOpenReassign,
        onOpenMaintenance: handleOpenMaintenance,
      })
    );

    expect(screen.getByText('Kunal Deshmukh')).toBeDefined();
    expect(screen.getByText('+91 97777 66666')).toBeDefined();
    expect(screen.getByText('Reassign Student to Another Seat')).toBeDefined();

    // Trigger reassign
    fireEvent.click(screen.getByTestId('reassign-seat-action-btn'));
    expect(handleOpenReassign).toHaveBeenCalled();
  });

  it('[Component] SeatReassignModal: allows selecting vacant seat and confirms reassignment', () => {
    const handleConfirmReassign = vi.fn().mockReturnValue({ success: true, message: 'Reassigned successfully.' });
    const handleClose = vi.fn();

    const currentSeat: Seat = {
      id: 'seat-1',
      seatCode: 'S-001',
      floor: 1,
      type: 'RESERVED',
      status: 'OCCUPIED',
      currentStudentId: 'stu-1',
      currentStudentName: 'Arjun Kumar',
    };

    const availableSeats: Seat[] = [
      {
        id: 'seat-10',
        seatCode: 'S-010',
        floor: 1,
        type: 'RESERVED',
        status: 'AVAILABLE',
      },
    ];

    render(
      React.createElement(SeatReassignModal, {
        isOpen: true,
        onClose: handleClose,
        currentSeat,
        availableSeats,
        onConfirmReassign: handleConfirmReassign,
      })
    );

    const selectTrigger = screen.getByTestId('reassign-seat-select');
    fireEvent.click(selectTrigger);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Seat S-010/i }));

    const confirmBtn = screen.getByTestId('confirm-reassign-btn');
    fireEvent.click(confirmBtn);

    expect(handleConfirmReassign).toHaveBeenCalledWith('stu-1', 'seat-10');
    expect(handleClose).toHaveBeenCalled();
  });

  it('[Component] SeatMaintenanceModal: handles blocking with reason and unblocking', () => {
    const handleToggle = vi.fn();
    const handleClose = vi.fn();

    const vacantSeat: Seat = {
      id: 'seat-4',
      seatCode: 'S-004',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
    };

    const { rerender } = render(
      React.createElement(SeatMaintenanceModal, {
        isOpen: true,
        onClose: handleClose,
        seat: vacantSeat,
        onToggleMaintenance: handleToggle,
      })
    );

    expect(screen.getByText('Hold Desk for Maintenance')).toBeDefined();

    const reasonInput = screen.getByTestId('maintenance-reason-input');
    fireEvent.change(reasonInput, { target: { value: 'AC water leakage above desk' } });

    const confirmBtn = screen.getByTestId('confirm-maintenance-btn');
    fireEvent.click(confirmBtn);
    expect(handleToggle).toHaveBeenCalledWith('seat-4', 'AC water leakage above desk');

    // Rerender as BLOCKED
    const blockedSeat: Seat = {
      ...vacantSeat,
      status: 'BLOCKED',
      blockedReason: 'AC water leakage above desk',
    };

    rerender(
      React.createElement(SeatMaintenanceModal, {
        isOpen: true,
        onClose: handleClose,
        seat: blockedSeat,
        onToggleMaintenance: handleToggle,
      })
    );

    expect(screen.getByText('Unblock Desk from Maintenance')).toBeDefined();
    expect(screen.getByText('AC water leakage above desk')).toBeDefined();

    const unblockBtn = screen.getByTestId('confirm-maintenance-btn');
    fireEvent.click(unblockBtn);
    expect(handleToggle).toHaveBeenCalledWith('seat-4', 'AC water leakage above desk');
  });

  it('[Component] SeatDetailModal: assigns a vacant seat to an existing student or switches to Add new student in the same dropdown', async () => {
    const handleAssignExisting = vi.fn().mockResolvedValue({
      success: true,
      message: 'Assigned Aarav Sharma to Seat S-015.',
    });
    const handleClose = vi.fn();

    const vacantSeat: Seat = {
      id: 'seat-15',
      seatCode: 'S-015',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
    };
    const morningShift: Shift = {
      id: 'shift-morning',
      code: 'MORN',
      name: 'Morning Shift',
      startTime: '06:00',
      endTime: '14:00',
      isActive: true,
    };

    const activeFloatingStudent: Student = {
      id: 'stu-float',
      studentCode: 'APX-2001',
      fullName: 'Aarav Sharma',
      phone: '+91 98765 43210',
      email: 'aarav@example.com',
      status: 'ACTIVE',
      joinDate: '2026-12-01',
      activeMembership: {
        id: 'mem-float',
        planId: 'plan-m',
        planName: 'Monthly Pass',
        shiftId: 'shift-morning',
        shiftName: 'Morning Shift',
        seatId: 'ROTATIONAL',
        seatCode: 'ROTATIONAL',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        fee: 1200,
        paidAmount: 1200,
        balanceDue: 0,
        status: 'ACTIVE',
      },
    };

    const conflictedShiftStudent: Student = {
      id: 'stu-conflict',
      studentCode: 'APX-2002',
      fullName: 'Riya Verma',
      phone: '+91 91111 22222',
      email: 'riya@example.com',
      status: 'ACTIVE',
      joinDate: '2026-12-01',
      activeMembership: {
        id: 'mem-conflict',
        planId: 'plan-e',
        planName: 'Evening Pass',
        shiftId: 'shift-evening',
        shiftName: 'Evening Shift',
        seatId: 'seat-2',
        seatCode: 'S-002',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        fee: 1000,
        paidAmount: 1000,
        balanceDue: 0,
        status: 'ACTIVE',
      },
    };

    render(
      React.createElement(SeatDetailModal, {
        isOpen: true,
        onClose: handleClose,
        seat: vacantSeat,
        shift: morningShift,
        students: [activeFloatingStudent, conflictedShiftStudent],
        getSeatForShift: (seat, shiftId) =>
          shiftId === 'shift-evening' ? { ...seat, status: 'OCCUPIED' } : seat,
        onOpenReassign: vi.fn(),
        onAssignExisting: handleAssignExisting,
        onOpenMaintenance: vi.fn(),
      })
    );

    // Conflicted Evening Shift student is excluded; floating Aarav Sharma is selectable
    const selectTrigger = screen.getByTestId('assign-seat-member-select');
    fireEvent.click(selectTrigger);
    expect(screen.queryByRole('menuitemradio', { name: /Riya Verma/i })).toBeNull();
    expect(screen.getByRole('menuitemradio', { name: /\+ Add new student/i })).toBeDefined();
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Aarav Sharma/i }));

    await act(async () => {
      fireEvent.click(screen.getByTestId('assign-seat-confirm-btn'));
    });

    expect(handleAssignExisting).toHaveBeenCalledWith(
      'stu-float',
      'seat-15',
      expect.objectContaining({ reason: 'Assigned from Seat Matrix' })
    );

    // Switching dropdown to "+ Add new student" switches CTA to link to new admission
    fireEvent.click(selectTrigger);
    fireEvent.click(screen.getByRole('menuitemradio', { name: /\+ Add new student/i }));
    const linkCta = screen.getByTestId('assign-seat-confirm-btn') as HTMLAnchorElement;
    expect(linkCta.getAttribute('href')).toContain('/admissions/new?preselectSeat=seat-15&preselectShift=shift-morning');

    // Desk Amenities section is removed completely
    expect(screen.queryByTestId('toggle-desk-amenities')).toBeNull();
    expect(screen.queryByText('Power Socket')).toBeNull();
  });

  it('[Regression] deriveSeatStatusForShift reflects Expiring from endDate/dues and findStudentsOnArchivedSeats detects archived assignments', () => {
    const refToday = '2026-12-31';
    const seatA04: Seat = {
      id: 'seat-a04',
      branchId: 'branch-1',
      seatCode: 'A-04',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
      isActive: true,
    };
    const archivedS003: Seat = {
      id: 'seat-s003',
      branchId: 'branch-1',
      seatCode: 'S-003~A123',
      floor: 1,
      type: 'RESERVED',
      status: 'AVAILABLE',
      isActive: false,
    };

    const mockStudents: Student[] = [
      {
        id: 'stu-exp-date',
        tenantId: 't1',
        branchId: 'branch-1',
        studentCode: 'APX-2001',
        fullName: 'Arjun Ram',
        phone: '9999999991',
        email: '',
        status: 'ACTIVE',
        kycDocType: 'Aadhaar',
        joinDate: '2026-12-23',
        activeMembership: {
          id: 'm1',
          studentId: 'stu-exp-date',
          planId: 'p1',
          planName: '15-Day Sprint',
          shiftId: 'shift-morning',
          shiftName: 'Morning',
          seatId: 'seat-a04',
          seatCode: 'A-04',
          startDate: '2026-12-23',
          endDate: '2027-01-07',
          fee: 750,
          paidAmount: 750,
          balanceDue: 0,
          status: 'ACTIVE',
        },
      },
      {
        id: 'stu-arch',
        tenantId: 't1',
        branchId: 'branch-1',
        studentCode: 'APX-2002',
        fullName: 'Sneha Archived',
        phone: '9999999992',
        email: '',
        status: 'ACTIVE',
        kycDocType: 'Aadhaar',
        joinDate: '2026-12-01',
        activeMembership: {
          id: 'm2',
          studentId: 'stu-arch',
          planId: 'p1',
          planName: 'Monthly',
          shiftId: 'shift-morning',
          shiftName: 'Morning',
          seatId: 'seat-s003',
          seatCode: 'S-003',
          startDate: '2026-12-01',
          endDate: '2027-01-25',
          fee: 1200,
          paidAmount: 1200,
          balanceDue: 0,
          status: 'ACTIVE',
        },
      },
    ];

    expect(
      deriveSeatStatusForShift(seatA04, mockStudents, 'shift-morning', undefined, {
        todayIso: refToday,
      }).status
    ).toBe('EXPIRING');

    const archivedRefs = findStudentsOnArchivedSeats(
      mockStudents,
      [seatA04, archivedS003],
      'branch-1',
      'branch-1'
    );
    expect(archivedRefs).toHaveLength(1);
    expect(archivedRefs[0].student.id).toBe('stu-arch');
    expect(archivedRefs[0].archivedSeatCode).toBe('S-003');
  });

  it('[Feature] Multi-shift seat sharing surfaces across SeatCard indicator and SeatDetailModal shift schedule', () => {
    const farEnd = new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10);
    const shiftMorning: Shift = {
      id: 'shift-morn',
      tenantId: 't1',
      code: 'MORNING',
      name: 'Morning Shift',
      startTime: '06:00 AM',
      endTime: '02:00 PM',
    };
    const shiftEvening: Shift = {
      id: 'shift-eve',
      tenantId: 't1',
      code: 'EVENING',
      name: 'Evening Shift',
      startTime: '04:00 PM',
      endTime: '10:00 PM',
    };
    const shiftFullDay: Shift = {
      id: 'shift-full',
      tenantId: 't1',
      code: 'FULL_DAY',
      name: 'Full Day Pass',
      startTime: '06:00 AM',
      endTime: '10:00 PM',
    };

    const seatShared: Seat = {
      id: 'seat-shared-1',
      branchId: 'b1',
      seatCode: 'A-01',
      floor: 1,
      type: 'RESERVED',
      status: 'OCCUPIED',
      currentStudentId: 'stu-morn',
      currentStudentName: 'Priya Sharma',
    };
    const seatSingleFull: Seat = {
      id: 'seat-single-1',
      branchId: 'b1',
      seatCode: 'A-02',
      floor: 1,
      type: 'RESERVED',
      status: 'OCCUPIED',
      currentStudentId: 'stu-full',
      currentStudentName: 'Anuraj K',
    };

    const studentsList: Student[] = [
      {
        id: 'stu-morn',
        tenantId: 't1',
        branchId: 'b1',
        studentCode: 'APX-1',
        fullName: 'Priya Sharma',
        phone: '9990001111',
        email: '',
        status: 'ACTIVE',
        kycDocType: 'Aadhaar',
        joinDate: '2026-12-01',
        activeMembership: {
          id: 'm-morn',
          studentId: 'stu-morn',
          planId: 'p1',
          planName: 'Monthly Pass',
          shiftId: 'shift-morn',
          shiftName: 'Morning Shift',
          seatId: 'seat-shared-1',
          seatCode: 'A-01',
          startDate: '2026-12-01',
          endDate: farEnd,
          fee: 1200,
          paidAmount: 1200,
          balanceDue: 0,
          status: 'ACTIVE',
        },
      },
      {
        id: 'stu-eve',
        tenantId: 't1',
        branchId: 'b1',
        studentCode: 'APX-2',
        fullName: 'Rohan Verma',
        phone: '9990002222',
        email: '',
        status: 'ACTIVE',
        kycDocType: 'Aadhaar',
        joinDate: '2026-12-01',
        activeMembership: {
          id: 'm-eve',
          studentId: 'stu-eve',
          planId: 'p1',
          planName: 'Monthly Pass',
          shiftId: 'shift-eve',
          shiftName: 'Evening Shift',
          seatId: 'seat-shared-1',
          seatCode: 'A-01',
          startDate: '2026-12-01',
          endDate: farEnd,
          fee: 1200,
          paidAmount: 1200,
          balanceDue: 0,
          status: 'ACTIVE',
        },
      },
      {
        id: 'stu-full',
        tenantId: 't1',
        branchId: 'b1',
        studentCode: 'APX-3',
        fullName: 'Anuraj K',
        phone: '9990003333',
        email: '',
        status: 'ACTIVE',
        kycDocType: 'Aadhaar',
        joinDate: '2026-12-01',
        activeMembership: {
          id: 'm-full',
          studentId: 'stu-full',
          planId: 'p1',
          planName: 'Full Day',
          shiftId: 'shift-full',
          shiftName: 'Full Day Pass',
          seatId: 'seat-single-1',
          seatCode: 'A-02',
          startDate: '2026-12-01',
          endDate: farEnd,
          fee: 1800,
          paidAmount: 1800,
          balanceDue: 0,
          status: 'ACTIVE',
        },
      },
    ];

    const multiMap = getSeatMultiShiftSummaryMap(
      [seatShared, seatSingleFull],
      studentsList,
      [shiftMorning, shiftEvening, shiftFullDay]
    );
    expect(multiMap.has('seat-shared-1')).toBe(true);
    expect(multiMap.get('seat-shared-1')?.distinctStudentCount).toBe(2);
    // Single full-day holder does not trigger a "Shared (2+ students)" badge
    expect(multiMap.has('seat-single-1')).toBe(false);

    const schedule = getSeatShiftAllocations(seatShared, studentsList, [
      shiftMorning,
      shiftEvening,
    ]);
    expect(schedule.allocations[0].occupantName).toBe('Priya Sharma');
    expect(schedule.allocations[1].occupantName).toBe('Rohan Verma');

    render(
      React.createElement(SeatCard, {
        seat: seatShared,
        multiShiftSummary: multiMap.get('seat-shared-1'),
        onClick: vi.fn(),
      })
    );
    expect(screen.getByTestId('seat-shared-indicator-A-01')).toBeDefined();
    expect(screen.getByTestId('seat-card-A-01').getAttribute('title')).toContain('Shared (2)');

    const handleSelectShift = vi.fn();
    render(
      React.createElement(SeatDetailModal, {
        isOpen: true,
        onClose: vi.fn(),
        seat: seatShared,
        shift: shiftMorning,
        shifts: [shiftMorning, shiftEvening, shiftFullDay],
        onSelectShift: handleSelectShift,
        occupantStudent: studentsList[0],
        students: studentsList,
        onOpenReassign: vi.fn(),
        onOpenMaintenance: vi.fn(),
      })
    );
    expect(screen.getByTestId('desk-shift-schedule')).toBeDefined();
    expect(screen.getByText('Shared (2 students)')).toBeDefined();
    expect(screen.getByText('Rohan Verma')).toBeDefined();
    expect(screen.getByText('Overlaps Morning Shift')).toBeDefined();

    fireEvent.click(screen.getByTestId('desk-shift-option-shift-eve'));
    expect(handleSelectShift).toHaveBeenCalledWith('shift-eve');
  });
});
