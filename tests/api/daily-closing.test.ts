import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getDatabase, resetDatabase, saveDatabase } from '@/lib/db';
import {
  GET as dailyClosingGetHandler,
  POST as dailyClosingPostHandler,
} from '@/app/api/daily-closing/route';
import { IST_OFFSET_MINUTES } from '@/lib/domain/overstay';

function getTodayIst(): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

describe('Epic 2.3: Daily Cash Drawer Closing API', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it('enforces blind closing for FRONT_DESK_OPERATOR / RECEPTIONIST while revealing expectedSummary to OWNER', async () => {
    const today = getTodayIst();
    const db = await getDatabase();
    db.payments = [
      {
        id: 'pay-dc-test-1',
        tenantId: 'tenant-apex',
        receiptNo: 'APX-2026-9901',
        studentId: 'stu-1',
        studentName: 'Arjun Kumar',
        studentPhone: '+91 98765 43210',
        amount: 1000,
        amountPaise: 100000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: 'CASH',
        transactionType: 'ADMISSION',
        date: `${today}T09:00:00.000Z`,
        planName: 'Monthly Pass',
        seatCode: 'S-012',
      },
    ];
    await saveDatabase(db);

    const opRes = await dailyClosingGetHandler(
      new Request(`http://localhost:3000/api/daily-closing?date=${today}`, {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'FRONT_DESK_OPERATOR' },
      })
    );
    expect(opRes.status).toBe(200);
    const opJson = (await opRes.json()) as {
      blindMode: boolean;
      alreadyClosed: boolean;
      expectedSummary: unknown;
    };
    expect(opJson.blindMode).toBe(true);
    expect(opJson.alreadyClosed).toBe(false);
    expect(opJson.expectedSummary).toBeNull();

    const ownerRes = await dailyClosingGetHandler(
      new Request(`http://localhost:3000/api/daily-closing?date=${today}`, {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'LIBRARY_OWNER' },
      })
    );
    expect(ownerRes.status).toBe(200);
    const ownerJson = (await ownerRes.json()) as {
      blindMode: boolean;
      expectedSummary: { systemCashPaise: number } | null;
    };
    expect(ownerJson.blindMode).toBe(false);
    expect(ownerJson.expectedSummary?.systemCashPaise).toBe(100000);
  });

  it('computes System Cash = Cash Admissions + Cash Dues - Cash Refunds, enforces variance reason, prevents duplicates, and supports idempotency', async () => {
    const today = getTodayIst();
    const db = await getDatabase();
    db.payments = [
      {
        id: 'pay-adm-1',
        tenantId: 'tenant-apex',
        receiptNo: 'APX-2026-9910',
        studentId: 'stu-1',
        studentName: 'Arjun',
        studentPhone: '9876543210',
        amount: 1200,
        amountPaise: 120000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: 'CASH',
        transactionType: 'ADMISSION',
        date: `${today} 09:00 AM`,
        planName: 'Monthly Pass',
        seatCode: 'S-012',
      },
      {
        id: 'pay-dues-1',
        tenantId: 'tenant-apex',
        receiptNo: 'APX-2026-9911',
        studentId: 'stu-2',
        studentName: 'Priya',
        studentPhone: '9876511223',
        amount: 300,
        amountPaise: 30000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: 'CASH',
        transactionType: 'DUES',
        date: `${today} 11:00 AM`,
        planName: 'Monthly Pass',
        seatCode: 'S-007',
      },
      {
        id: 'pay-ref-1',
        tenantId: 'tenant-apex',
        receiptNo: 'APX-2026-9912',
        studentId: 'stu-3',
        studentName: 'Rahul',
        studentPhone: '9812345678',
        amount: -200,
        amountPaise: -20000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: 'CASH',
        transactionType: 'REFUND',
        date: `${today} 04:00 PM`,
        planName: 'Security Deposit Refund',
        seatCode: 'S-015',
      },
      {
        id: 'pay-upi-1',
        tenantId: 'tenant-apex',
        receiptNo: 'APX-2026-9913',
        studentId: 'stu-4',
        studentName: 'Sneha',
        studentPhone: '9988776655',
        amount: 500,
        amountPaise: 50000,
        balanceRemaining: 0,
        balanceRemainingPaise: 0,
        method: 'UPI',
        transactionType: 'ADMISSION',
        date: `${today} 05:00 PM`,
        planName: 'Monthly Pass',
        seatCode: 'S-019',
      },
    ];
    await saveDatabase(db);

    // Expected System Cash = 1200 + 300 - 200 = 1300 INR = 130000 paise
    // Attempt 1200 INR with < 10 char reason -> 400
    const badVariance = await dailyClosingPostHandler(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant-apex' },
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 },
          reason: 'too short',
        }),
      })
    );
    expect(badVariance.status).toBe(400);

    // Valid closing with 10+ char reason and idempotency key -> 201
    const okRes = await dailyClosingPostHandler(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'x-user-role': 'OWNER',
          'Idempotency-Key': 'dc-idem-1',
        },
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 },
          reason: 'Paid 100 INR for emergency courier delivery',
        }),
      })
    );
    expect(okRes.status).toBe(201);
    const okJson = (await okRes.json()) as {
      closing: {
        id: string;
        systemCashPaise: number;
        countedCashPaise: number;
        variancePaise: number;
        status: string;
      };
    };
    expect(okJson.closing.systemCashPaise).toBe(130000);
    expect(okJson.closing.countedCashPaise).toBe(120000);
    expect(okJson.closing.variancePaise).toBe(-10000);
    expect(okJson.closing.status).toBe('VARIANCE_FLAGGED');

    // Replay with same idempotency key returns original closing
    const replayRes = await dailyClosingPostHandler(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'Idempotency-Key': 'dc-idem-1',
        },
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 0, d50: 0, d20: 0, d10: 0 },
        }),
      })
    );
    expect(replayRes.status).toBe(201);
    const replayJson = (await replayRes.json()) as { closing: { id: string } };
    expect(replayJson.closing.id).toBe(okJson.closing.id);

    // Duplicate without matching idempotency key -> 409 Conflict
    const dupRes = await dailyClosingPostHandler(
      new Request('http://localhost:3000/api/daily-closing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant-apex' },
        body: JSON.stringify({
          date: today,
          denominations: { d500: 2, d200: 1, d100: 1, d50: 0, d20: 0, d10: 0 },
        }),
      })
    );
    expect(dupRes.status).toBe(409);

    const dbAfter = await getDatabase();
    const audit = (dbAfter.auditLogs || []).find(
      (a) => a.action === 'DAILY_CLOSING_COMMITTED' && a.entityId === okJson.closing.id
    );
    expect(audit).toBeDefined();
    expect(audit?.afterState).toBeDefined();
    expect(audit?.reason).toContain('courier delivery');
  });
});
