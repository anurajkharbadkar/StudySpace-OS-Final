import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getDatabase, resetDatabase, saveDatabase } from '@/lib/db';
import { GET as qrTokenGetHandler } from '@/app/api/attendance/qr-token/route';
import { POST as qrScanPostHandler } from '@/app/api/attendance/qr-scan/route';
import { generateQrToken, QR_WINDOW_SECONDS } from '@/lib/domain/qr-token';
import { IST_OFFSET_MINUTES } from '@/lib/domain/overstay';

function istDateWithOffset(daysDelta: number): string {
  return new Date(Date.now() + IST_OFFSET_MINUTES * 60_000 + daysDelta * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

describe('Epic 2.2: Dynamic Rotating QR Token & Scan API', () => {
  beforeEach(async () => {
    await resetDatabase();
    const db = await getDatabase();
    const stu7 = db.students.find((s) => s.id === 'stu-7');
    const fullShift = db.shifts.find((sh) => sh.code === 'FULL');
    if (stu7 && stu7.activeMembership) {
      stu7.status = 'ACTIVE';
      stu7.activeMembership.status = 'ACTIVE';
      stu7.activeMembership.endDate = istDateWithOffset(20);
      if (fullShift) {
        stu7.activeMembership.shiftId = fullShift.id;
        stu7.activeMembership.shiftName = fullShift.name;
      }
    }
    db.activeSessions = db.activeSessions.filter((s) => s.studentId !== 'stu-7');
    await saveDatabase(db);
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it('issues tenant-scoped 15s rotating QR token with Cache-Control: no-store', async () => {
    const res = await qrTokenGetHandler(
      new Request('http://localhost:3000/api/attendance/qr-token', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'FRONT_DESK_OPERATOR' },
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const json = (await res.json()) as {
      success: boolean;
      token: string;
      tenantId: string;
      windowSeconds: number;
      expiresInSeconds: number;
    };
    expect(json.success).toBe(true);
    expect(json.tenantId).toBe('tenant-apex');
    expect(json.windowSeconds).toBe(QR_WINDOW_SECONDS);
    expect(json.expiresInSeconds).toBeGreaterThanOrEqual(1);
    expect(json.expiresInSeconds).toBeLessThanOrEqual(15);
    expect(json.token.startsWith('tenant-apex:')).toBe(true);
  });

  it('supports AUTO check-in and check-out by studentCode with AuditLog and idempotency', async () => {
    const tokenRes = await qrTokenGetHandler(
      new Request('http://localhost:3000/api/attendance/qr-token', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' },
      })
    );
    const { token } = (await tokenRes.json()) as { token: string };

    // 1. AUTO check-in using studentCode and Idempotency-Key
    const firstIn = await qrScanPostHandler(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'Idempotency-Key': 'qr-auto-1',
        },
        body: JSON.stringify({
          token,
          studentCode: 'APX-1039',
          action: 'AUTO',
        }),
      })
    );
    expect(firstIn.status).toBe(200);
    const inJson = (await firstIn.json()) as { action: string; record: { id: string } };
    expect(inJson.action).toBe('CHECK_IN');

    // 2. Idempotent replay returns exact same record without 409 conflict
    const replayIn = await qrScanPostHandler(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'Idempotency-Key': 'qr-auto-1',
        },
        body: JSON.stringify({
          token,
          studentCode: 'APX-1039',
          action: 'AUTO',
        }),
      })
    );
    expect(replayIn.status).toBe(200);
    const replayJson = (await replayIn.json()) as { record: { id: string } };
    expect(replayJson.record.id).toBe(inJson.record.id);

    // 3. Explicit CHECK_IN with new key fails with 409 Conflict
    const dupCheckIn = await qrScanPostHandler(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
          'Idempotency-Key': 'qr-auto-2',
        },
        body: JSON.stringify({
          token,
          studentCode: 'APX-1039',
          action: 'CHECK_IN',
        }),
      })
    );
    expect(dupCheckIn.status).toBe(409);

    // 4. AUTO check-out closes session
    const autoOut = await qrScanPostHandler(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': 'tenant-apex',
        },
        body: JSON.stringify({
          token,
          studentId: 'stu-7',
          action: 'AUTO',
        }),
      })
    );
    expect(autoOut.status).toBe(200);
    const outJson = (await autoOut.json()) as { action: string };
    expect(outJson.action).toBe('CHECK_OUT');

    const dbAfter = await getDatabase();
    const auditActions = (dbAfter.auditLogs || [])
      .filter((a) => a.entityId === 'stu-7')
      .map((a) => a.action);
    expect(auditActions).toContain('QR_SCAN_CHECK_IN');
    expect(auditActions).toContain('QR_SCAN_CHECK_OUT');
  });

  it('rejects expired (W-2), future (W+1), tampered, and cross-tenant QR tokens', async () => {
    const expiredToken = generateQrToken('tenant-apex', Date.now() - 35_000).token;
    const futureToken = generateQrToken('tenant-apex', Date.now() + 30_000).token;
    const zenithToken = generateQrToken('tenant-zenith').token;
    const validParts = generateQrToken('tenant-apex').token.split(':');
    const tamperedToken = `${validParts[0]}:${validParts[1]}:${'0'.repeat(64)}`;

    for (const badToken of [expiredToken, futureToken, tamperedToken, 'malformed']) {
      const res = await qrScanPostHandler(
        new Request('http://localhost:3000/api/attendance/qr-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant-apex' },
          body: JSON.stringify({ token: badToken, studentId: 'stu-7' }),
        })
      );
      expect(res.status).toBe(400);
    }

    const crossTenantRes = await qrScanPostHandler(
      new Request('http://localhost:3000/api/attendance/qr-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': 'tenant-apex' },
        body: JSON.stringify({ token: zenithToken, studentId: 'stu-7' }),
      })
    );
    expect(crossTenantRes.status).toBe(403);
  });
});
