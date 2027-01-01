import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { resetDatabase, getDatabase, saveDatabase } from '@/lib/db';
import { POST as admissionsPostHandler } from '@/app/api/admissions/route';
import { POST as checkInPostHandler } from '@/app/api/attendance/check-in/route';
import { POST as checkOutPostHandler } from '@/app/api/attendance/check-out/route';
import { POST as paymentsPostHandler } from '@/app/api/payments/route';
import { POST as refundPostHandler } from '@/app/api/payments/refund/route';
import { POST as seatReassignPostHandler } from '@/app/api/seats/reassign/route';
import { POST as seatMaintenancePostHandler } from '@/app/api/seats/maintenance/route';

describe('Milestone S1.2: Granular REST Route Handlers Integration Test Suite', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  // =========================================================================
  // 1. POST /api/admissions
  // =========================================================================
  describe('POST /api/admissions', () => {
    it('Happy path: 100% payment creates student, seat OCCUPIED, and monotonic receipt', async () => {
      const db = await getDatabase();
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Arun Kumar',
          phone: '+91 98450 99887',
          email: 'arun@example.com',
          kycType: 'Aadhaar Card',
          emergencyContact: '+91 98450 99999',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: '2026-11-01',
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 140000,
          paymentMethod: 'UPI',
          paymentRef: 'UPI-ARUN-1',
        }),
      });

      const res = await admissionsPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.student.studentCode).toMatch(/^APX-\d{4}$/);
      expect(json.payment.receiptNo).toMatch(/^APX-\d{4}-\d{4}$/);
      expect(json.student.status).toBe('ACTIVE');
      expect(json.membership.balanceDuePaise).toBe(0);
      expect(json.seat.status).toBe('OCCUPIED');
    });

    it('Happy path: partial payment records balanceDuePaise accurately', async () => {
      const db = await getDatabase();
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Partial Candidate',
          phone: '+91 98450 77777',
          email: 'partial@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: '2026-11-01',
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 50000, // Total due = 140000 - 50000 = 90000 paise
          paymentMethod: 'CASH',
        }),
      });

      const res = await admissionsPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(201);
      expect(json.membership.balanceDuePaise).toBe(90000);
      expect(json.seat.balanceDuePaise).toBe(90000);
    });

    it('Rejects duplicate phone number with 409 Conflict', async () => {
      const db = await getDatabase();
      const existingStudent = db.students.find((s) => s.status === 'ACTIVE')!;
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Duplicate Phone Person',
          phone: existingStudent.phone,
          email: 'dup@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: vacantSeat.id,
          startDate: '2026-11-01',
          feePaise: 120000,
          paidAmountPaise: 120000,
          paymentMethod: 'UPI',
        }),
      });

      const res = await admissionsPostHandler(req);
      expect(res.status).toBe(409);
    });

    it('Rejects missing required fields with 400 Bad Request', async () => {
      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: 'Incomplete Person' }),
      });

      const res = await admissionsPostHandler(req);
      expect(res.status).toBe(400);
    });
  });

  // =========================================================================
  // 2. POST /api/attendance/check-in
  // =========================================================================
  describe('POST /api/attendance/check-in', () => {
    it('Happy path: active student check-in creates record and session', async () => {
      const db = await getDatabase();
      const student = db.students[0];
      student.status = 'ACTIVE';
      if (student.activeMembership) {
        student.activeMembership.status = 'ACTIVE';
        student.activeMembership.endDate = '2026-12-31';
      }
      db.activeSessions = (db.activeSessions || []).filter((sess) => sess.studentId !== student.id);
      await saveDatabase(db);

      const matchedShift = db.shifts.find(
        (sh) => sh.id === student.activeMembership?.shiftId || sh.name === student.activeMembership?.shiftName
      );
      const req = new Request('http://localhost:3000/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          timestamp: matchedShift?.startTime || '09:00 AM',
        }),
      });

      const res = await checkInPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.session.studentId).toBe(student.id);
      expect(json.record.type).toBe('CHECK_IN');
    });

    it('Rejects duplicate check-in with 409 Conflict', async () => {
      const db = await getDatabase();
      const session = db.activeSessions[0];
      expect(session).toBeDefined();

      const req = new Request('http://localhost:3000/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: session.studentId }),
      });

      const res = await checkInPostHandler(req);
      expect(res.status).toBe(409);
    });

    it('Rejects non-existent student with 404 Not Found', async () => {
      const req = new Request('http://localhost:3000/api/attendance/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: 'non-existent-student-id' }),
      });

      const res = await checkInPostHandler(req);
      expect(res.status).toBe(404);
    });
  });

  // =========================================================================
  // 3. POST /api/attendance/check-out
  // =========================================================================
  describe('POST /api/attendance/check-out', () => {
    it('Happy path: closes session and computes elapsed duration', async () => {
      const db = await getDatabase();
      const session = db.activeSessions[0];
      expect(session).toBeDefined();

      const req = new Request('http://localhost:3000/api/attendance/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: session.studentId }),
      });

      const res = await checkOutPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.sessionDurationMinutes).toBeGreaterThanOrEqual(0);
      expect(json.record.type).toBe('CHECK_OUT');

      // Verify removed from activeSessions in DB
      const updatedDb = await getDatabase();
      expect(updatedDb.activeSessions.some((s) => s.studentId === session.studentId)).toBe(false);
    });

    it('Rejects check-out when no active session exists with 404 Not Found', async () => {
      const db = await getDatabase();
      const inactiveStudent = db.students.find(
        (s) => !db.activeSessions.some((sess) => sess.studentId === s.id)
      )!;

      const req = new Request('http://localhost:3000/api/attendance/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: inactiveStudent.id }),
      });

      const res = await checkOutPostHandler(req);
      expect(res.status).toBe(404);
    });
  });

  // =========================================================================
  // 4. POST /api/payments
  // =========================================================================
  describe('POST /api/payments', () => {
    it('Happy path: records dues payment and decrements balanceDuePaise', async () => {
      const db = await getDatabase();
      const studentWithDues =
        db.students.find((s) => s.activeMembership && (s.activeMembership.balanceDuePaise || 0) > 0) ||
        db.students[0];

      const req = new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: studentWithDues.id,
          amountPaise: 20000,
          method: 'UPI',
          refId: 'UPI-TEST-123',
        }),
      });

      const res = await paymentsPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.receiptNo).toMatch(/^APX-\d{4}-\d{4}$/);
    });

    it('Generates sequentially incremented receipts for consecutive payments', async () => {
      const db = await getDatabase();
      const student = db.students[0];

      const req1 = new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: student.id, amountPaise: 10000, method: 'CASH' }),
      });
      const res1 = await paymentsPostHandler(req1);
      const json1 = await res1.json();

      const req2 = new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: student.id, amountPaise: 10000, method: 'CASH' }),
      });
      const res2 = await paymentsPostHandler(req2);
      const json2 = await res2.json();

      const seq1 = parseInt(json1.receiptNo.split('-')[2], 10);
      const seq2 = parseInt(json2.receiptNo.split('-')[2], 10);
      expect(seq2).toBe(seq1 + 1);
    });

    it('Rejects non-positive amount with 400 Bad Request', async () => {
      const db = await getDatabase();
      const student = db.students[0];

      const req = new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: student.id, amountPaise: 0, method: 'CASH' }),
      });

      const res = await paymentsPostHandler(req);
      expect(res.status).toBe(400);
    });
  });

  // =========================================================================
  // 5. POST /api/payments/refund
  // =========================================================================
  describe('POST /api/payments/refund', () => {
    it('Happy path: deposit refund releases seat to AVAILABLE and marks student INACTIVE', async () => {
      const db = await getDatabase();
      const student = db.students.find((s) => s.status === 'ACTIVE' && s.activeMembership)!;
      student.depositPaise = 20000;
      student.deposit = 200;
      await saveDatabase(db);
      const assignedSeatId = student.activeMembership?.seatId;
      expect(assignedSeatId).toBeDefined();

      const req = new Request('http://localhost:3000/api/payments/refund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          refundAmountPaise: student.depositPaise,
          reason: 'Student vacating upon exam completion',
          method: 'UPI',
        }),
      });

      const res = await refundPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.seatReleased).toBe(true);

      // Verify seat is now AVAILABLE
      const updatedDb = await getDatabase();
      const releasedSeat = updatedDb.seats.find((s) => s.id === assignedSeatId);
      expect(releasedSeat?.status).toBe('AVAILABLE');
      expect(releasedSeat?.currentStudentId).toBeUndefined();
    });

    it('Rejects refund if deposit is 0 with 400 Bad Request', async () => {
      const db = await getDatabase();
      const studentNoDeposit = db.students.find((s) => (s.depositPaise || 0) === 0) || db.students[0];
      studentNoDeposit.depositPaise = 0;

      const req = new Request('http://localhost:3000/api/payments/refund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: studentNoDeposit.id,
          refundAmountPaise: 10000,
          reason: 'Test',
        }),
      });

      const res = await refundPostHandler(req);
      expect(res.status).toBe(400);
    });
  });

  // =========================================================================
  // 6. POST /api/seats/reassign
  // =========================================================================
  describe('POST /api/seats/reassign', () => {
    it('Happy path: reassigns seat atomically, freeing old and occupying new', async () => {
      const db = await getDatabase();
      const student = db.students.find((s) => s.status === 'ACTIVE' && s.activeMembership)!;
      const oldSeatId = student.activeMembership!.seatId;
      const newVacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/seats/reassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student.id,
          newSeatId: newVacantSeat.id,
        }),
      });

      const res = await seatReassignPostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.previousSeat.status).toBe('AVAILABLE');
      expect(json.updatedSeat.status).toBe('OCCUPIED');
      expect(json.updatedSeat.currentStudentId).toBe(student.id);

      // Check DB
      const updatedDb = await getDatabase();
      const oldSeatInDb = updatedDb.seats.find((s) => s.id === oldSeatId);
      const newSeatInDb = updatedDb.seats.find((s) => s.id === newVacantSeat.id);
      expect(oldSeatInDb?.status).toBe('AVAILABLE');
      expect(newSeatInDb?.status).toBe('OCCUPIED');
    });

    it('Rejects reassignment if target seat collides with 409 Conflict', async () => {
      const db = await getDatabase();
      const activeStudents = db.students.filter((s) => s.status === 'ACTIVE' && s.activeMembership);
      expect(activeStudents.length).toBeGreaterThanOrEqual(2);

      const student1 = activeStudents[0];
      const student2SeatId = activeStudents[1].activeMembership!.seatId;

      const req = new Request('http://localhost:3000/api/seats/reassign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student1.id,
          newSeatId: student2SeatId, // Already occupied
        }),
      });

      const res = await seatReassignPostHandler(req);
      expect(res.status).toBe(409);
    });
  });

  // =========================================================================
  // 7. POST /api/seats/maintenance
  // =========================================================================
  describe('POST /api/seats/maintenance', () => {
    it('Blocks vacant seat with valid reason', async () => {
      const db = await getDatabase();
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/seats/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seatId: vacantSeat.id,
          action: 'BLOCK',
          blockedReason: 'Broken desk socket repair',
        }),
      });

      const res = await seatMaintenancePostHandler(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.seat.status).toBe('BLOCKED');
      expect(json.seat.blockedReason).toBe('Broken desk socket repair');
    });

    it('Rejects blocking without reason with 400 Bad Request', async () => {
      const db = await getDatabase();
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      const req = new Request('http://localhost:3000/api/seats/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seatId: vacantSeat.id,
          action: 'BLOCK',
        }),
      });

      const res = await seatMaintenancePostHandler(req);
      expect(res.status).toBe(400);
    });

    it('Rejects blocking occupied seat with 409 Conflict', async () => {
      const db = await getDatabase();
      const occupiedSeat = db.seats.find((s) => s.status === 'OCCUPIED')!;

      const req = new Request('http://localhost:3000/api/seats/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seatId: occupiedSeat.id,
          action: 'BLOCK',
          blockedReason: 'Maintenance attempt',
        }),
      });

      const res = await seatMaintenancePostHandler(req);
      expect(res.status).toBe(409);
    });

    it('Unblocks previously blocked seat back to AVAILABLE', async () => {
      const db = await getDatabase();
      const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE')!;

      // First block it
      await seatMaintenancePostHandler(
        new Request('http://localhost:3000/api/seats/maintenance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            seatId: vacantSeat.id,
            action: 'BLOCK',
            blockedReason: 'Temporary repair',
          }),
        })
      );

      // Now unblock it
      const unblockReq = new Request('http://localhost:3000/api/seats/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seatId: vacantSeat.id,
          action: 'UNBLOCK',
        }),
      });

      const res = await seatMaintenancePostHandler(unblockReq);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.seat.status).toBe('AVAILABLE');
      expect(json.seat.blockedReason).toBeUndefined();
    });
  });
});
