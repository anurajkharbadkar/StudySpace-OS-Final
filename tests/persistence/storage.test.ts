import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import {
  getDatabase,
  saveDatabase,
  resetDatabase,
  updateEntity,
  createInitialDatabase,
} from '@/lib/db';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'studyspace-db.json');
const TMP_FILE = path.join(DB_DIR, 'studyspace-db.json.tmp');

describe('Tier 1 & 2: Local Storage Engine & Persistence Tests (src/lib/db.ts)', () => {
  beforeEach(async () => {
    // Reset to pristine database before each test
    await resetDatabase();
  });

  afterEach(async () => {
    // Clean up temporary file if left behind
    try {
      await fs.unlink(TMP_FILE);
    } catch {
      // Ignored if tmp file already removed
    }
  });

  // ==========================================
  // TIER 1: CORE STORAGE ENGINE FUNCTIONALITY
  // ==========================================

  it('[Tier 1] Seed Bootstrapping: boots pristine database with 80 seats, students, shifts, plans', async () => {
    const db = await getDatabase();

    expect(db).toBeDefined();
    expect(db.seats).toHaveLength(80);
    expect(db.students.length).toBeGreaterThanOrEqual(10);
    expect(db.shifts).toHaveLength(4);
    expect(db.plans).toHaveLength(5);
    expect(db.attendances.length).toBeGreaterThan(0);
    expect(db.payments.length).toBeGreaterThan(0);
    expect(db.dailyClosings.length).toBeGreaterThan(0);
    expect(db.lastUpdated).toBeDefined();

    // Verify disk file exists
    const fileExists = await fs.stat(DB_FILE).then(() => true).catch(() => false);
    expect(fileExists).toBe(true);
  });

  it('[Tier 1] Atomic Write & Persistence: saves modifications safely to disk', async () => {
    const dbBefore = await getDatabase();
    const updatedSeats = dbBefore.seats.map((seat) =>
      seat.id === 'seat-2'
        ? { ...seat, status: 'BLOCKED' as const, blockedReason: 'Engine test' }
        : seat
    );

    await saveDatabase({ seats: updatedSeats });

    // Read directly from disk to verify atomic persistence
    const rawDisk = await fs.readFile(DB_FILE, 'utf-8');
    const parsed = JSON.parse(rawDisk);

    const targetSeat = parsed.seats.find((s: any) => s.id === 'seat-2');
    expect(targetSeat).toBeDefined();
    expect(targetSeat.status).toBe('BLOCKED');
    expect(targetSeat.blockedReason).toBe('Engine test');
  });

  it('[Tier 1] Entity Updater: updateEntity performs atomic mutations on collections', async () => {
    const updatedDb = await updateEntity('seats', (seats) =>
      seats.map((s) => (s.id === 'seat-15' ? { ...s, blockedReason: 'Light replacement' } : s))
    );

    const seat15 = updatedDb.seats.find((s) => s.id === 'seat-15');
    expect(seat15?.blockedReason).toBe('Light replacement');

    // Confirm persisted to disk
    const diskContent = JSON.parse(await fs.readFile(DB_FILE, 'utf-8'));
    expect(diskContent.seats.find((s: any) => s.id === 'seat-15')?.blockedReason).toBe('Light replacement');
  });

  it('[Tier 1] Reset Database: restores initial pristine seeds and rewrites file', async () => {
    // Mutate state
    await updateEntity('seats', (seats) =>
      seats.map((s) => ({ ...s, status: 'BLOCKED' as const }))
    );

    const mutated = await getDatabase();
    expect(mutated.seats.every((s) => s.status === 'BLOCKED')).toBe(true);

    // Reset database
    const resetDb = await resetDatabase();
    expect(resetDb.seats.some((s) => s.status === 'AVAILABLE')).toBe(true);
    expect(resetDb.seats.some((s) => s.status === 'OCCUPIED')).toBe(true);

    const diskContent = JSON.parse(await fs.readFile(DB_FILE, 'utf-8'));
    expect(diskContent.seats.some((s: any) => s.status === 'AVAILABLE')).toBe(true);
  });

  it('[Tier 1] Partial Updates: saving partial payload merges with existing collections', async () => {
    const dbBefore = await getDatabase();
    const newPayment = {
      id: 'pay-test-unique',
      receiptNo: 'APX-2026-999',
      studentId: 'stu-1',
      studentName: 'Arjun Kumar',
      studentPhone: '+91 98765 43210',
      amount: 1500,
      method: 'UPI' as const,
      date: '2026-10-31 10:00 AM',
      planName: 'Monthly Pass',
      seatCode: 'S-012',
      balanceRemaining: 0,
    };

    await saveDatabase({ payments: [newPayment, ...dbBefore.payments] });

    const dbAfter = await getDatabase();
    expect(dbAfter.payments[0].id).toBe('pay-test-unique');
    // Other collections must remain intact
    expect(dbAfter.seats).toHaveLength(80);
    expect(dbAfter.students.length).toBeGreaterThan(0);
  });

  // ==========================================
  // TIER 2: BOUNDARY & CONCURRENCY
  // ==========================================

  it('[Tier 2] Concurrent Write Serialization: multiple parallel updates resolve without data corruption', async () => {
    // Fire 10 parallel entity updates
    const updates = Array.from({ length: 10 }, (_, i) =>
      updateEntity('seats', (seats) =>
        seats.map((s) => (s.id === `seat-${i + 1}` ? { ...s, blockedReason: `Concurrent update ${i}` } : s))
      )
    );

    await Promise.all(updates);

    const db = await getDatabase();
    // Verify file is valid JSON and no writes were lost or corrupted
    const rawDisk = await fs.readFile(DB_FILE, 'utf-8');
    expect(() => JSON.parse(rawDisk)).not.toThrow();

    // Verify all 10 seats were updated
    for (let i = 0; i < 10; i++) {
      const seat = db.seats.find((s) => s.id === `seat-${i + 1}`);
      expect(seat?.blockedReason).toBe(`Concurrent update ${i}`);
    }
  });

  it('[Tier 2] Corrupt File Recovery: malformed JSON on disk falls back safely to cache without crash', async () => {
    // Ensure memoryCache is populated
    await getDatabase();

    // Corrupt disk file
    await fs.writeFile(DB_FILE, '<<< INVALID CORRUPTED JSON SYNTAX >>>', 'utf-8');

    // getDatabase must not throw
    let recoveredDb: any;
    await expect(
      (async () => {
        recoveredDb = await getDatabase();
      })()
    ).resolves.not.toThrow();

    expect(recoveredDb).toBeDefined();
    expect(recoveredDb.seats).toHaveLength(80);
  });

  it('[Tier 2] Missing File Recovery: deleting db file causes automatic re-bootstrapping', async () => {
    // Delete database file
    await fs.unlink(DB_FILE);

    // Call getDatabase when file is missing
    const db = await getDatabase();
    expect(db).toBeDefined();
    expect(db.seats).toHaveLength(80);

    // File must have been re-created atomically
    const recreated = await fs.stat(DB_FILE).then(() => true).catch(() => false);
    expect(recreated).toBe(true);
  });

  it('[Tier 2] Extreme Unicode & Large Payload Persistence', async () => {
    const unicodeString = 'परीक्षण: पुस्तकालय प्रबंधन एवं डिजिटल उपस्थिति 📚 🪑 ⚡️ 100% Verified';
    await updateEntity('dailyClosings', (closings) => [
      {
        id: 'dc-unicode-test',
        date: '2026-10-31',
        systemCash: 5000,
        countedCash: 5000,
        variance: 0,
        reason: unicodeString,
        closedBy: 'व्यवस्थापक (Manager)',
        timestamp: '10:30 PM',
        status: 'RECONCILED',
      },
      ...closings,
    ]);

    const db = await getDatabase();
    expect(db.dailyClosings[0].reason).toBe(unicodeString);

    const raw = await fs.readFile(DB_FILE, 'utf-8');
    expect(raw).toContain(unicodeString);
  });

  it('[Tier 2] Atomic Rename Protection: temp file does not remain after save', async () => {
    await saveDatabase({ lastUpdated: new Date().toISOString() });

    // TMP_FILE should not exist
    const tmpExists = await fs.stat(TMP_FILE).then(() => true).catch(() => false);
    expect(tmpExists).toBe(false);
  });
});
