# Milestone 1 Empirical Adversarial Challenge Report

## 1. Observation

### Test Execution & Results
1. **In-Process High-Concurrency & Stress Tests (`tests/persistence/stress.test.ts`)**:
   - Command: `pnpm exec vitest run tests/persistence/stress.test.ts`
   - Result: 8 passed (8 tests), duration ~350ms.
     - `[Stress-1] 50 Parallel Entity Updates to distinct records without data loss`: Passed (44ms).
     - `[Stress-2] 50 Parallel Appending Updates to payment ledger with 100% preservation`: Passed (42ms).
     - `[Stress-3] Atomic replacement safety: zero JSON corruption during rapid concurrent writes & reads`: Passed (36ms).
     - `[Stress-4] Multi-process cache invalidation: rehydrates when external process modifies disk`: Passed (90ms).
     - `[Stress-5] 25 Concurrent POST requests to /api/data route handler`: Passed (40ms).
     - `[Stress-6] Database reset resilience under concurrent mutation load`: Passed (23ms).
     - `[Stress-7] Write mutex does not deadlock when an updater throws an unhandled error`: Passed (3ms).
     - `[Stress-8] Cold-start recovery from corrupt file with no initial cache`: Passed (77ms).

2. **Sequential Whole-Suite Execution**:
   - Command: `pnpm exec vitest run --no-file-parallelism`
   - Result: 8 test files passed (74 passed out of 74 tests), duration ~6.18s.

3. **Full Parallel Test Suite (`pnpm test`) Execution Failure**:
   - Command: `pnpm test`
   - Result: Exited with code 1. 3 test files failed (`tests/persistence/storage.test.ts`, `tests/persistence/stress.test.ts`, `tests/e2e/e2e_scenarios.test.ts`).
   - Verbatim error log:
     ```
     FAIL tests/persistence/stress.test.ts > Milestone 1 Empirical Adversarial Stress Test Suite > [Stress-1] 50 Parallel Entity Updates to distinct records without data loss
     Error: ENOENT: no such file or directory, rename '/Users/anuraj/Documents/LAB2/data/studyspace-db.json.tmp' -> '/Users/anuraj/Documents/LAB2/data/studyspace-db.json'
      ❯ atomicWriteFile src/lib/db.ts:77:3
          75|   const serialized = JSON.stringify(data, null, 2);
          76|   await fs.writeFile(TMP_FILE, serialized, "utf-8");
          77|   await fs.rename(TMP_FILE, DB_FILE);
            |   ^
          78|   try {
          79|     const stat = await fs.stat(DB_FILE);

     FAIL tests/persistence/storage.test.ts > Tier 1 & 2: Local Storage Engine & Persistence Tests (src/lib/db.ts) > [Tier 2] Atomic Rename Protection: temp file does not remain after save
     AssertionError: expected true to be false

     FAIL tests/persistence/storage.test.ts > Tier 1 & 2: Local Storage Engine & Persistence Tests (src/lib/db.ts) > [Tier 2] Concurrent Write Serialization: multiple parallel updates resolve without data corruption
     AssertionError: expected undefined to be 'Concurrent update 0'

     FAIL tests/e2e/e2e_scenarios.test.ts > Tiers 3 & 4: Cross-Feature Integration & Real-World E2E Scenarios > [Tier 3] Scenario 3.2: Financial Closing Rollup across Multi-Mode Payments
     Error: ENOENT: no such file or directory, rename '/Users/anuraj/Documents/LAB2/data/studyspace-db.json.tmp' -> '/Users/anuraj/Documents/LAB2/data/studyspace-db.json'
     ```

4. **Multi-Process Concurrency Simulation**:
   - Two child processes writing concurrently to `TMP_FILE` using the logic of `src/lib/db.ts`:
     - Result: 10 to 17 writes failed per worker with `ENOENT: no such file or directory, rename ...`.
   - Two child processes writing concurrently using unique temporary file names (`studyspace-db.json.tmp.${process.pid}.${Date.now()}.${Math.random()}`):
     - Result: 0 errors across 60 parallel inter-process atomic writes.

5. **Code Inspection of `src/lib/db.ts`**:
   - Line 19:
     ```typescript
     const TMP_FILE = path.join(DB_DIR, "studyspace-db.json.tmp");
     ```
   - Lines 61-68:
     ```typescript
     // Mutex queue for serializing concurrent database operations
     let writeMutex = Promise.resolve();

     function withMutex<T>(operation: () => Promise<T>): Promise<T> {
       const next = writeMutex.then(operation, operation);
       writeMutex = next.then(() => {}, () => {});
       return next;
     }
     ```
   - Lines 73-77:
     ```typescript
     async function atomicWriteFile(data: StudySpaceDatabase): Promise<void> {
       await fs.mkdir(DB_DIR, { recursive: true });
       const serialized = JSON.stringify(data, null, 2);
       await fs.writeFile(TMP_FILE, serialized, "utf-8");
       await fs.rename(TMP_FILE, DB_FILE);
     ```

---

## 2. Logic Chain

1. **In-Process Protection**: `src/lib/db.ts` implements `withMutex`, which queues database operations sequentially on an in-memory Promise chain (`writeMutex`). In a single Node.js runtime process, this completely serializes operations. Empirical tests confirm that 50 simultaneous parallel entity updates and 50 parallel payment updates succeed with 100% data preservation and 0 syntax corruption when running within a single process.
2. **Process Isolation Boundary**: An in-memory JavaScript variable (`let writeMutex = Promise.resolve()`) exists only within its local process memory. It does not synchronize across separate Node.js processes or worker threads.
3. **Temp File Collision**: `src/lib/db.ts` specifies a fixed, shared temporary filename: `path.join(DB_DIR, "studyspace-db.json.tmp")`.
4. **Race Condition Occurrence**:
   - When Vitest executes test suites in parallel worker threads/processes (or when multiple server processes / CLI jobs run simultaneously), Worker A and Worker B both call `atomicWriteFile`.
   - Worker A writes to `studyspace-db.json.tmp`. Worker B also writes to `studyspace-db.json.tmp`.
   - Worker A calls `fs.rename(TMP_FILE, DB_FILE)`. The OS atomically moves `studyspace-db.json.tmp` to `studyspace-db.json`.
   - Worker B calls `fs.rename(TMP_FILE, DB_FILE)`. Because Worker A already moved `studyspace-db.json.tmp`, the file no longer exists at that path.
   - Worker B throws `ENOENT: no such file or directory, rename '/Users/anuraj/Documents/LAB2/data/studyspace-db.json.tmp' -> '/Users/anuraj/Documents/LAB2/data/studyspace-db.json'`.
5. **Test Suite Instability**: Because Vitest runs by default with parallel workers, running `pnpm test` triggers this collision between `storage.test.ts`, `stress.test.ts`, and `e2e_scenarios.test.ts`, causing 3 test suites to fail and `pnpm test` to exit with code 1.

---

## 3. Caveats

- In a strictly single-process Node.js runtime without external concurrent writers, the in-memory `writeMutex` successfully prevents any in-process race conditions.
- The issue only manifests under multi-process or multi-worker concurrency (e.g. parallel test execution, clustered Next.js deployment, or simultaneous external scripts).
- Testing was conducted on macOS with APFS. The same atomic rename collision is guaranteed to occur on Linux (ext4) and Windows (NTFS) due to the static temp file path.

---

## 4. Conclusion

**Verdict: FAILED** (Data race condition and test suite failure empirically confirmed).

While single-process in-memory concurrency is robust and satisfies basic requirements, the persistence engine fails under parallel multi-process / multi-worker conditions due to the static temporary file path `studyspace-db.json.tmp`.

### Required Fixes:
1. **Dynamic Unique Temp File Path in `src/lib/db.ts`**:
   Replace static `TMP_FILE` with a per-write unique path:
   ```typescript
   async function atomicWriteFile(data: StudySpaceDatabase): Promise<void> {
     await fs.mkdir(DB_DIR, { recursive: true });
     const tmpFile = path.join(
       DB_DIR,
       `studyspace-db.json.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}`
     );
     try {
       const serialized = JSON.stringify(data, null, 2);
       await fs.writeFile(tmpFile, serialized, "utf-8");
       await fs.rename(tmpFile, DB_FILE);
       const stat = await fs.stat(DB_FILE);
       lastLoadedMtimeMs = stat.mtimeMs;
     } finally {
       try {
         await fs.unlink(tmpFile);
       } catch {
         // Temp file was renamed or does not exist
       }
     }
   }
   ```
2. **Vitest File Concurrency Configuration in `vitest.config.mts`**:
   Because all integration and persistence tests interact with the local file system database, add `fileParallelism: false` (or configure isolated test database paths per worker) in `vitest.config.mts` to prevent cross-test state collisions on shared data files.

---

## 5. Verification Method

To independently verify these findings:

1. **Verify Full Parallel Test Failure (Reproduce Bug)**:
   ```bash
   pnpm test
   ```
   *Expected outcome*: Exits with code 1, reporting `ENOENT: no such file or directory, rename '.../studyspace-db.json.tmp' -> '.../studyspace-db.json'` in `stress.test.ts`, `storage.test.ts`, and `e2e_scenarios.test.ts`.

2. **Verify In-Process Stress Test Pass (Isolated Sequential)**:
   ```bash
   pnpm exec vitest run tests/persistence/stress.test.ts
   ```
   *Expected outcome*: All 8 tests pass (in-process mutex works as designed).

3. **Verify Sequential Full Suite Pass**:
   ```bash
   pnpm exec vitest run --no-file-parallelism
   ```
   *Expected outcome*: All 74 tests across 8 test suites pass with code 0.
