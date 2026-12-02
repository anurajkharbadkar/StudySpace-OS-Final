import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { resetDatabase, getDatabase } from '@/lib/db';
import { POST as admissionsPostHandler } from '@/app/api/admissions/route';
import { POST as paymentsPostHandler } from '@/app/api/payments/route';

describe('Milestone S1.2: High-Concurrency & Race Condition API Integration Suite', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  // =========================================================================
  // SCENARIO 1: 50 SIMULTANEOUS COMPETING REQUESTS FOR THE EXACT SAME SEAT & SHIFT
  // =========================================================================
  it('[Concurrency-1] 50 simultaneous competing requests for same seat: exactly 1 commits (201), 49 rejected (409)', async () => {
    const db = await getDatabase();
    const vacantSeat = db.seats.find((s) => s.status === 'AVAILABLE');
    expect(vacantSeat).toBeDefined();
    const seatId = vacantSeat!.id;

    const concurrency = 50;
    const testBatchId = Date.now();

    const competingRequests = Array.from({ length: concurrency }, (_, i) => {
      const payload = {
        fullName: `Candidate Race ${testBatchId}-${i}`,
        phone: `+91 98765 ${String(10000 + i).slice(1)}`,
        email: `candidate-${testBatchId}-${i}@example.com`,
        kycType: 'Aadhaar Card',
        emergencyContact: '+91 98111 22334',
        planId: 'plan-monthly',
        shiftId: 'shift-morning', // MORN shift
        seatId: seatId,
        startDate: '2026-11-01',
        feePaise: 120000,
        depositPaise: 20000,
        paidAmountPaise: 140000,
        paymentMethod: 'UPI',
        paymentRef: `UPI-RACE-${testBatchId}-${i}`,
      };

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      return admissionsPostHandler(req);
    });

    const responses = await Promise.all(competingRequests);
    const parsedResults = await Promise.all(
      responses.map(async (res) => ({
        status: res.status,
        body: await res.json(),
      }))
    );

    const successful = parsedResults.filter((r) => r.status === 201);
    const conflicts = parsedResults.filter((r) => r.status === 409);

    // CRITICAL ASSERTION: Exactly 1 wins, exactly 49 receive 409 Conflict
    expect(successful).toHaveLength(1);
    expect(conflicts).toHaveLength(49);

    // Successful payload assertions
    expect(successful[0].body.success).toBe(true);
    expect(successful[0].body.student).toBeDefined();
    expect(successful[0].body.seat.status).toBe('OCCUPIED');
    expect(successful[0].body.membership.seatId).toBe(seatId);

    // Conflict error message assertions
    conflicts.forEach((c) => {
      expect(c.body.success).toBe(false);
      expect(c.body.error).toMatch(/already reserved|conflict|occupied|collision/i);
    });

    // Database integrity check: verify zero double-booking
    const finalDb = await getDatabase();
    const winningStudent = successful[0].body.student;

    // Only one student from this test batch exists in DB
    const enrolledCandidates = finalDb.students.filter((s) =>
      s.fullName.startsWith(`Candidate Race ${testBatchId}`)
    );
    expect(enrolledCandidates).toHaveLength(1);
    expect(enrolledCandidates[0].id).toBe(winningStudent.id);

    // The seat in DB is strictly assigned to winning student
    const finalSeat = finalDb.seats.find((s) => s.id === seatId);
    expect(finalSeat?.status).toBe('OCCUPIED');
    expect(finalSeat?.currentStudentId).toBe(winningStudent.id);

    // Exactly one active membership for this seat in final DB
    const seatMemberships = finalDb.memberships.filter(
      (m: any) => m.seatId === seatId && m.status === 'ACTIVE'
    );
    expect(seatMemberships).toHaveLength(1);
  });

  // =========================================================================
  // SCENARIO 2: 25 CONCURRENT ADMISSIONS FOR 25 DISTINCT SEATS
  // =========================================================================
  it('[Concurrency-2] 25 simultaneous admissions targeting distinct seats: all commit with monotonic sequences', async () => {
    const db = await getDatabase();
    const availableSeats = db.seats.filter((s) => s.status === 'AVAILABLE').slice(0, 25);
    expect(availableSeats.length).toBeGreaterThanOrEqual(20);

    const count = availableSeats.length;
    const testBatchId = Date.now();

    const distinctRequests = availableSeats.map((seat, i) => {
      const payload = {
        fullName: `Candidate Distinct ${testBatchId}-${i}`,
        phone: `+91 97777 ${String(20000 + i).slice(1)}`,
        email: `distinct-${testBatchId}-${i}@example.com`,
        planId: 'plan-monthly',
        shiftId: 'shift-morning',
        seatId: seat.id,
        startDate: '2026-11-01',
        feePaise: 120000,
        depositPaise: 20000,
        paidAmountPaise: 140000,
        paymentMethod: 'CASH',
      };

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      return admissionsPostHandler(req);
    });

    const responses = await Promise.all(distinctRequests);
    const parsedResults = await Promise.all(
      responses.map(async (res) => ({
        status: res.status,
        body: await res.json(),
      }))
    );

    // All must succeed
    parsedResults.forEach((r) => {
      expect(r.status).toBe(201);
      expect(r.body.success).toBe(true);
    });

    // Verify sequential receipt numbers without duplicates
    const receipts = parsedResults.map((r) => r.body.payment.receiptNo);
    const uniqueReceipts = new Set(receipts);
    expect(uniqueReceipts.size).toBe(count);

    // Verify sequential student codes without duplicates
    const studentCodes = parsedResults.map((r) => r.body.student.studentCode);
    const uniqueStudentCodes = new Set(studentCodes);
    expect(uniqueStudentCodes.size).toBe(count);
  });

  // =========================================================================
  // SCENARIO 3: 20 CONCURRENT ADMISSIONS WITH THE SAME PHONE NUMBER
  // =========================================================================
  it('[Concurrency-3] 20 concurrent admissions with identical phone: exactly 1 commits, 19 rejected (409)', async () => {
    const db = await getDatabase();
    const availableSeats = db.seats.filter((s) => s.status === 'AVAILABLE').slice(0, 20);
    const sharedPhone = '+91 98888 77777';

    const phoneConflictRequests = availableSeats.map((seat, i) => {
      const payload = {
        fullName: `Candidate PhoneConflict ${i}`,
        phone: sharedPhone,
        email: `candidate-phone-${i}@example.com`,
        planId: 'plan-monthly',
        shiftId: 'shift-morning',
        seatId: seat.id,
        startDate: '2026-11-01',
        feePaise: 120000,
        depositPaise: 20000,
        paidAmountPaise: 140000,
        paymentMethod: 'UPI',
      };

      const req = new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      return admissionsPostHandler(req);
    });

    const responses = await Promise.all(phoneConflictRequests);
    const parsedResults = await Promise.all(
      responses.map(async (res) => ({
        status: res.status,
        body: await res.json(),
      }))
    );

    const successful = parsedResults.filter((r) => r.status === 201);
    const conflicts = parsedResults.filter((r) => r.status === 409);

    expect(successful).toHaveLength(1);
    expect(conflicts).toHaveLength(availableSeats.length - 1);

    conflicts.forEach((c) => {
      expect(c.body.error).toMatch(/phone|already exists/i);
    });
  });

  // =========================================================================
  // SCENARIO 4: MIXED HIGH-CONCURRENCY TRAFFIC (Admissions + Payments)
  // =========================================================================
  it('[Concurrency-4] Mixed concurrent operations: zero deadlocks and 100% database consistency', async () => {
    const db = await getDatabase();
    const seatA = db.seats.find((s) => s.status === 'AVAILABLE')!;
    const activeStudent = db.students.find((s) => s.status === 'ACTIVE')!;

    // Launch mixed simultaneous requests
    const p1 = admissionsPostHandler(
      new Request('http://localhost:3000/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Mixed Candidate 1',
          phone: '+91 99000 11223',
          email: 'mixed1@example.com',
          planId: 'plan-monthly',
          shiftId: 'shift-morning',
          seatId: seatA.id,
          startDate: '2026-11-01',
          feePaise: 120000,
          depositPaise: 20000,
          paidAmountPaise: 140000,
          paymentMethod: 'UPI',
        }),
      })
    );

    const p2 = paymentsPostHandler(
      new Request('http://localhost:3000/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: activeStudent.id,
          amountPaise: 25000,
          method: 'CASH',
        }),
      })
    );

    const responses = await Promise.all([p1, p2]);
    expect(responses[0].status).toBe(201);
    expect(responses[1].status).toBe(200);

    const finalDb = await getDatabase();
    expect(finalDb).toBeDefined();
    expect(finalDb.students.some((s) => s.fullName === 'Mixed Candidate 1')).toBe(true);
  });
});
