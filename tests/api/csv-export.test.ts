import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getDatabase, resetDatabase, saveDatabase } from '@/lib/db';
import { GET as exportPaymentsGet } from '@/app/api/reports/payments/export/route';
import { GET as exportAttendanceGet } from '@/app/api/reports/attendance/export/route';
import { GET as exportStudentsGet } from '@/app/api/reports/students/export/route';

async function readStreamToString(res: Response): Promise<string> {
  if (!res.body) throw new Error('Expected ReadableStream response body');
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let text = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    text += decoder.decode(chunk.value, { stream: true });
  }
  text += decoder.decode();
  return text;
}

describe('Epic 2.4: Streaming RFC 4180 CSV Export APIs', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it('streams tenant-isolated payments CSV with RBAC enforcement and date/method filtering', async () => {
    const blockedRes = await exportPaymentsGet(
      new Request('http://localhost:3000/api/reports/payments/export', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'FRONT_DESK_OPERATOR' },
      })
    );
    expect(blockedRes.status).toBe(403);

    const ownerRes = await exportPaymentsGet(
      new Request(
        'http://localhost:3000/api/reports/payments/export?startDate=2026-09-01&endDate=2026-09-30&method=CASH',
        { headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'LIBRARY_MANAGER' } }
      )
    );
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.headers.get('Content-Type')).toContain('text/csv');
    expect(ownerRes.headers.get('Content-Disposition')).toMatch(
      /attachment;\s*filename="studyspace-payments-.*\.csv"/
    );
    expect(ownerRes.headers.get('Cache-Control')).toBe('no-store');

    const csv = await readStreamToString(ownerRes);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('APX-2026-082');
    expect(csv).toContain('APX-2026-085');
    expect(csv).not.toContain('APX-2026-081');
  });

  it('streams attendance and students CSV exports with filter validation (400)', async () => {
    const db = await getDatabase();
    db.students.push({
      id: 'stu-zenith-csv',
      tenantId: 'tenant-zenith',
      studentCode: 'ZNT-9001',
      fullName: 'Zenith Confidential Student',
      phone: '+91 99999 00001',
      email: 'z@zenith.com',
      status: 'OVERDUE',
      joinDate: '2026-10-01',
    });
    await saveDatabase(db);

    const attRes = await exportAttendanceGet(
      new Request('http://localhost:3000/api/reports/attendance/export', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' },
      })
    );
    expect(attRes.status).toBe(200);
    const attCsv = await readStreamToString(attRes);
    expect(attCsv).toContain('OverstayStatus');

    const stuRes = await exportStudentsGet(
      new Request('http://localhost:3000/api/reports/students/export?status=OVERDUE', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' },
      })
    );
    expect(stuRes.status).toBe(200);
    const stuCsv = await readStreamToString(stuRes);
    expect(stuCsv).toContain('Vikramjit Singh');
    expect(stuCsv).not.toContain('Zenith Confidential Student');

    const badDateRes = await exportAttendanceGet(
      new Request(
        'http://localhost:3000/api/reports/attendance/export?startDate=2026-10-20&endDate=2026-10-01',
        { headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' } }
      )
    );
    expect(badDateRes.status).toBe(400);

    const badStatusRes = await exportStudentsGet(
      new Request('http://localhost:3000/api/reports/students/export?status=INVALID', {
        headers: { 'x-tenant-id': 'tenant-apex', 'x-user-role': 'OWNER' },
      })
    );
    expect(badStatusRes.status).toBe(400);
  });
});
