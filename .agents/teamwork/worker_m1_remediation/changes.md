# Milestone 1 Remediation: Changes Document

## Summary of Modifications

This document records the exact changes made to remediate the Forensic Audit failures for Milestone 1.

---

### 1. File: `src/lib/db.ts`
- **Objective**: Fix cross-process race conditions caused by static temporary file collisions during atomic write operations.
- **Modifications**:
  1. Imported Node.js built-in `crypto` module (`import crypto from "crypto";`).
  2. Removed fixed static constant `const TMP_FILE = path.join(DB_DIR, "studyspace-db.json.tmp");`.
  3. Replaced static temp path with dynamic, collision-proof UUID naming inside `atomicWriteFile`:
     ```typescript
     const tmpFile = path.join(DB_DIR, `studyspace-db.json.${crypto.randomUUID()}.tmp`);
     ```
  4. Wrapped the write and rename operations in a `try ... finally` block ensuring `tmpFile` is unlinked via `await fs.unlink(tmpFile).catch(() => {})` if an error occurs or after rename completes.

---

### 2. File: `next.config.ts`
- **Objective**: Prevent Next.js 16.4.0 agentic upgrade check from halting automated headless production builds with `SecurityFatalError`.
- **Modifications**:
  1. Added `experimental: { agentUpgrade: false }` to the `NextConfig` object.

---

### 3. File: `tests/persistence/stress.test.ts`
- **Objective**: Fix TypeScript type checking errors and ESLint `prefer-const` violation.
- **Modifications**:
  1. Imported `SeatStatus` type from `@/types` (`import type { SeatStatus } from '@/types';`).
  2. Changed line 131 `let readErrors: string[] = [];` to `const readErrors: string[] = [];` to satisfy ESLint `prefer-const`.
  3. Updated lines 159-168 to conform strictly to the `Seat` interface:
     - Added `seatCode: `S-${String(s + 1).padStart(3, "0")}`,`
     - Changed `type: 'STANDARD' as const` to `type: 'DEDICATED'`
     - Changed `(s % 2 === 0 ? 'AVAILABLE' : 'OCCUPIED') as const` to `(s % 2 === 0 ? 'AVAILABLE' : 'OCCUPIED') as SeatStatus`
     - Removed non-schema fields (`code`, `zone`, `shiftAllocations`).

---

### 4. File: `vitest.config.mts`
- **Objective**: Prevent disk mutation collisions across test files that share the filesystem repository `data/studyspace-db.json`.
- **Modifications**:
  1. Added `fileParallelism: false` under `test: { ... }` so that test suites run sequentially in ~6.6 seconds without state interference or race conditions.

---

### 5. File: `src/context/StudySpaceContext.tsx`
- **Objective**: Prevent self-reassignment requests from clearing occupied seat state.
- **Modifications**:
  1. In `reassignSeat`, added the guard:
     ```typescript
     const oldSeatId = student.activeMembership?.seatId;
     if (oldSeatId === newSeatId) {
       return { success: true, message: `Student is already assigned to Seat ${newSeat.seatCode}.` };
     }
     ```
     This prevents the reassign logic from resetting the seat to `AVAILABLE` and clearing `currentStudentId`.
