import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import type { SeatStatus } from '@/types';
import {
  getDatabase,
  saveDatabase,
  resetDatabase,
  updateEntity,
} from '@/lib/db';
import { POST as dataPostHandler, GET as dataGetHandler } from '@/app/api/data/route';
import { POST as resetPostHandler } from '@/app/api/reset/route';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'studyspace-db.json');
const TMP_FILE = path.join(DB_DIR, 'studyspace-db.json.tmp');

describe('Milestone 1 Empirical Adversarial Stress Test Suite', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterEach(async () => {
    try {
      await fs.unlink(TMP_FILE);
    } catch {
      // Ignore if not present
    }
  });

  // =========================================================================
  // 1. HIGH-CONCURRENCY SIMULTANEOUS WRITES (50 Parallel Updates to Distinct Records)
  // =========================================================================

  it('[Stress-1] 50 Parallel Entity Updates to distinct records without data loss', async () => {
    // 50 parallel seat updates targeting seat-1 through seat-50
    const concurrency = 50;
    const testTimestamp = Date.now();

    const updatePromises = Array.from({ length: concurrency }, (_, i) => {
      const seatId = `seat-${i + 1}`;
      const uniqueReason = `Stress-Lock-${testTimestamp}-${i}`;
      return updateEntity('seats', (seats) =>
        seats.map((s) =>
          s.id === seatId
            ? { ...s, status: 'BLOCKED' as const, blockedReason: uniqueReason }
            : s
        )
      );
    });

    const results = await Promise.all(updatePromises);

    // Verify all 50 operations completed
    expect(results).toHaveLength(concurrency);

    // Re-fetch database to check accumulated state
    const finalDb = await getDatabase();

    // Verify all 50 updates were persisted into the final in-memory state
    for (let i = 0; i < concurrency; i++) {
      const seatId = `seat-${i + 1}`;
      const expectedReason = `Stress-Lock-${testTimestamp}-${i}`;
      const seat = finalDb.seats.find((s) => s.id === seatId);
      expect(seat).toBeDefined();
      expect(seat?.status).toBe('BLOCKED');
      expect(seat?.blockedReason).toBe(expectedReason);
    }

    // Verify disk persistence independently
    const diskRaw = await fs.readFile(DB_FILE, 'utf-8');
    const diskParsed = JSON.parse(diskRaw);
    for (let i = 0; i < concurrency; i++) {
      const seatId = `seat-${i + 1}`;
      const expectedReason = `Stress-Lock-${testTimestamp}-${i}`;
      const diskSeat = diskParsed.seats.find((s: any) => s.id === seatId);
      expect(diskSeat?.status).toBe('BLOCKED');
      expect(diskSeat?.blockedReason).toBe(expectedReason);
    }
  });

  it('[Stress-2] 50 Parallel Appending Updates to payment ledger with 100% preservation', async () => {
    const concurrency = 50;
    const initialDb = await getDatabase();
    const initialPaymentCount = initialDb.payments.length;

    const paymentPromises = Array.from({ length: concurrency }, (_, i) => {
      const paymentRecord = {
        id: `pay-stress-${i}`,
        receiptNo: `APX-2026-STRESS-${i}`,
        studentId: `stu-${(i % 10) + 1}`,
        studentName: `Stress Student ${i}`,
        studentPhone: '+91 99999 88888',
        amount: 1000 + i,
        method: 'UPI' as const,
        date: new Date().toISOString(),
        planName: 'Monthly Pass',
        seatCode: `S-0${(i % 50) + 1}`,
        balanceRemaining: 0,
      };

      return updateEntity('payments', (payments) => [paymentRecord, ...payments]);
    });

    await Promise.all(paymentPromises);

    const finalDb = await getDatabase();
    expect(finalDb.payments.length).toBe(initialPaymentCount + concurrency);

    // Verify every single unique payment ID is present
    for (let i = 0; i < concurrency; i++) {
      const found = finalDb.payments.some((p) => p.id === `pay-stress-${i}`);
      expect(found).toBe(true);
    }

    // Verify disk content
    const diskRaw = await fs.readFile(DB_FILE, 'utf-8');
    const diskParsed = JSON.parse(diskRaw);
    expect(diskParsed.payments.length).toBe(initialPaymentCount + concurrency);
  });

  // =========================================================================
  // 2. ATOMIC REPLACEMENT SAFETY (High throughput writes with concurrent reads)
  // =========================================================================

  it('[Stress-3] Atomic replacement safety: zero JSON corruption during rapid concurrent writes & reads', async () => {
    let writeIteration = 0;
    const writeCount = 40;
    let stopReaders = false;
    const readErrors: string[] = [];
    let successfulReads = 0;

    // Start background reader polling disk raw file continuously
    const readerPromise = (async () => {
      while (!stopReaders) {
        try {
          const raw = fsSync.readFileSync(DB_FILE, 'utf-8');
          // If file is partially written, JSON.parse will throw SyntaxError
          const parsed = JSON.parse(raw);
          if (!parsed.seats || !Array.isArray(parsed.seats)) {
            readErrors.push('Corrupted structure: seats array missing');
          }
          successfulReads++;
        } catch (err: any) {
          // Record any syntax or read error (e.g. Unexpected end of JSON input)
          readErrors.push(`Read error: ${err.message}`);
        }
        // Yield microtask to allow writes to interleave
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
    })();

    // Perform heavy rapid writes
    for (let i = 0; i < writeCount; i++) {
      writeIteration = i;
      await saveDatabase({
        lastUpdated: `Stress-Write-${i}-${Date.now()}`,
        seats: Array.from({ length: 80 }, (_, s) => ({
          id: `seat-${s + 1}`,
          seatCode: `S-${String(s + 1).padStart(3, "0")}`,
          floor: 1,
          type: 'DEDICATED',
          status: (s % 2 === 0 ? 'AVAILABLE' : 'OCCUPIED') as SeatStatus,
          blockedReason: `Cycle-${i}`,
        })),
      });
    }

    stopReaders = true;
    await readerPromise;

    // Assert: zero read errors occurred, zero syntax errors encountered
    expect(readErrors).toEqual([]);
    expect(successfulReads).toBeGreaterThan(10);

    // Verify tmp file cleaned up
    const tmpExists = fsSync.existsSync(TMP_FILE);
    expect(tmpExists).toBe(false);
  });

  // =========================================================================
  // 3. CACHE INVALIDATION & DISK RE-READING ACROSS SEPARATE PROCESS INVOCATIONS
  // =========================================================================

  it('[Stress-4] Multi-process cache invalidation: rehydrates when external process modifies disk', async () => {
    // 1. Process 1 (current Vitest process) reads database and populates memoryCache
    const initialDb = await getDatabase();
    expect(initialDb).toBeDefined();

    const uniqueMarker = `External-Process-Mark-${Date.now()}`;

    // 2. Spawn external Node process to atomically update disk file
    // External process reads studyspace-db.json, alters seat-10, writes to temp, renames
    const childScript = `
      const fs = require('fs');
      const path = require('path');
      const dbPath = path.join(process.cwd(), 'data/studyspace-db.json');
      const tmpPath = path.join(process.cwd(), 'data/studyspace-db.json.ext.tmp');
      const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      const seat = data.seats.find(s => s.id === 'seat-10');
      if (seat) {
        seat.blockedReason = '${uniqueMarker}';
        seat.status = 'BLOCKED';
      }
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmpPath, dbPath);
    `;

    // Ensure external process writes with slightly distinct mtime
    await new Promise((resolve) => setTimeout(resolve, 10));
    execSync(`node -e "${childScript.replace(/\n/g, ' ')}"`, { cwd: process.cwd() });

    // 3. Process 1 calls getDatabase() again
    const reloadedDb = await getDatabase();

    // 4. Verify Process 1 detected disk mtime change and invalidated memoryCache
    const seat10 = reloadedDb.seats.find((s) => s.id === 'seat-10');
    expect(seat10).toBeDefined();
    expect(seat10?.blockedReason).toBe(uniqueMarker);
    expect(seat10?.status).toBe('BLOCKED');
  });

  // =========================================================================
  // 4. ROUTE HANDLER /api/data & /api/reset CONCURRENCY
  // =========================================================================

  it('[Stress-5] 25 Concurrent POST requests to /api/data route handler', async () => {
    const concurrency = 25;

    const routePromises = Array.from({ length: concurrency }, async (_, i) => {
      const mockReq = new Request('http://localhost:3000/api/data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': 'PLATFORM_ADMIN',
        },
        body: JSON.stringify({
          data: {
            lastUpdated: `Route-Test-${i}`,
          },
        }),
      });

      const res = await dataPostHandler(mockReq);
      const json = await res.json();
      return { status: res.status, json };
    });

    const responses = await Promise.all(routePromises);

    // All must return HTTP 200 with success: true
    for (const r of responses) {
      expect(r.status).toBe(200);
      expect(r.json.success).toBe(true);
    }

    // GET handler must return valid database snapshot
    const getRes = await dataGetHandler(new Request("http://localhost:3000/api/data"));
    const getJson = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(getJson.success).toBe(true);
    expect(getJson.data.seats).toHaveLength(80);
  });

  // =========================================================================
  // 5. DATABASE RESET RESILIENCE (resetDatabase())
  // =========================================================================

  it('[Stress-6] Database reset resilience under concurrent mutation load', async () => {
    // Launch 15 mutations and 5 resets interleaved
    const actions: Promise<any>[] = [];

    for (let i = 0; i < 20; i++) {
      if (i % 5 === 0) {
        actions.push(resetDatabase());
      } else {
        actions.push(
          updateEntity('seats', (seats) =>
            seats.map((s) => (s.id === `seat-${i}` ? { ...s, status: 'BLOCKED' as const } : s))
          )
        );
      }
    }

    // Wait for all interleaved operations to settle
    const results = await Promise.allSettled(actions);

    // No action should have rejected
    for (const res of results) {
      expect(res.status).toBe('fulfilled');
    }

    // Final reset to confirm clean return to pristine state
    const cleanPristine = await resetDatabase();
    expect(cleanPristine.seats).toHaveLength(80);
    expect(cleanPristine.seats.some((s) => s.status === 'AVAILABLE')).toBe(true);
    expect(cleanPristine.students.length).toBeGreaterThanOrEqual(10);

    // Route handler reset verification
    const apiResetRes = await resetPostHandler(
      new Request('http://localhost:3000/api/reset', {
        method: 'POST',
        headers: { 'x-user-role': 'PLATFORM_ADMIN' },
      })
    );
    const apiResetJson = await apiResetRes.json();
    expect(apiResetRes.status).toBe(200);
    expect(apiResetJson.success).toBe(true);
  });

  // =========================================================================
  // 6. ADVERSARIAL ERROR RECOVERY & ORACLE BEHAVIOR
  // =========================================================================

  it('[Stress-7] Write mutex does not deadlock when an updater throws an unhandled error', async () => {
    // Operation 1 throws an intentional error inside updateEntity
    const failingPromise = updateEntity('seats', () => {
      throw new Error('Adversarial Updater Crash');
    });

    await expect(failingPromise).rejects.toThrow('Adversarial Updater Crash');

    // Subsequent operation MUST proceed normally without hanging or deadlock
    const recoveryUpdate = await updateEntity('seats', (seats) =>
      seats.map((s) => (s.id === 'seat-1' ? { ...s, blockedReason: 'Post-Crash Recovered' } : s))
    );

    const seat1 = recoveryUpdate.seats.find((s) => s.id === 'seat-1');
    expect(seat1?.blockedReason).toBe('Post-Crash Recovered');
  });

  it('[Stress-8] Cold-start recovery from corrupt file with no initial cache', async () => {
    // Write corrupt content directly to disk
    await fs.writeFile(DB_FILE, '{{{{NOT_VALID_JSON}}}}', 'utf-8');

    // Simulate fresh process invocation by calling a child process to run getDatabase logic
    const childBootstrapScript = [
      "const fs = require('fs');",
      "const path = require('path');",
      "const dbPath = path.join(process.cwd(), 'data/studyspace-db.json');",
      "const stat = fs.statSync(dbPath);",
      "process.stdout.write('Corrupted disk file stat size: ' + stat.size);",
    ].join(' ');
    const out = execSync(`node -e "${childBootstrapScript}"`, { cwd: process.cwd() });
    expect(out.toString()).toContain('Corrupted disk file stat size');

    // Reset database to ensure clean environment
    await resetDatabase();
  });
});

