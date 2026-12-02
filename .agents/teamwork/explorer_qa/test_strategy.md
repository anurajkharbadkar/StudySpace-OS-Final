# StudySpace QA & Automated Test Architecture Strategy

## 1. Executive Summary & Verification Objectives

This document establishes the authoritative Quality Assurance (QA) and Automated Test Strategy for the **StudySpace** web application (Next.js 16.4.0, React 19.3.0, TypeScript 5, Tailwind CSS v4, pnpm 11.21.0 on Node v26.7.0).

The objective is to deliver a robust, regression-free, and production-ready system meeting the following four mandatory acceptance criteria:
1. **Clean Compilation & Build**: `pnpm run build` succeeds with zero errors.
2. **Clean Lint Checks**: `pnpm run lint` succeeds with zero errors and zero unhandled warnings.
3. **Comprehensive Automated Test Suite**: Full automated test coverage across all 5 core functional workflows plus the local repository persistence layer.
4. **Transparent Verification Reporting**: Structured test verification reports documented and tracked directly within the repository.

---

## 2. Workspace Audit & Current Failure Root Cause Analysis

Our investigation executed the existing build and lint commands and diagnosed the exact failure points:

### 2.1. Compilation Failure (`pnpm run build` exits with code 1)
- **Direct Cause**: During `next build`, the TypeScript compiler (`tsc`) type checks all files included by `tsconfig.json`.
- **Root Cause**: In `tsconfig.json`, the `"include"` array contains:
  ```json
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "**/*.mts"
  ]
  ```
  The `"exclude"` array only has `["node_modules"]`. Consequently, the external subfolder `strix/strix/interface/viewer/frontend/` (an unrelated Vite frontend in the repo) is scanned. Because its Vite and Tailwind-merge packages are not in the root `node_modules`, `tsc` emits dozens of TS2307 and TS7006 errors (e.g. `Cannot find module 'clsx'`, `Cannot find module 'vite'`).
- **Required Fix**:
  1. Update `tsconfig.json` to exclude `"strix"` and `.agents` (or restrict `"include"` to `["src/**/*", "tests/**/*", "next-env.d.ts"]`).

### 2.2. Lint Failure (`pnpm run lint` reports 1815 problems: 71 errors, 1744 warnings)
- **Root Cause 1 (External Directory Leakage)**: `eslint.config.mjs` only ignores `[".next/**", "out/**", "build/**", "next-env.d.ts"]`. It does not ignore `strix/**`. ESLint attempts to parse the 500KB+ bundled files in `strix/strix/interface/viewer/static/assets/`, generating 1700+ warnings and errors.
- **Root Cause 2 (React 19 Hooks Violations in `src/`)**: Next.js 16 includes ESLint rules enforcing React 19 guidelines:
  - `src/context/StudySpaceContext.tsx` (line 91): Synchronous `setStudents(parsed.students)` inside `useEffect` on mount triggers `react-hooks/set-state-in-effect`.
  - `src/app/admissions/new/page.tsx` (lines 57 & 70): Synchronous `setSelectedSeatId` and `setPaidAmount` calls directly within `useEffect` bodies trigger `react-hooks/set-state-in-effect`.
- **Root Cause 3 (Code Syntax / Unused Variables)**:
  - `src/app/seats/page.tsx` (line 196): `let textColor = "text-[#0D2137]";` triggers `prefer-const` (and unused variable warning).
  - Unused icons (`Sparkles`, `Phone`, `Mail`, `Calendar`, etc.) imported across pages.
- **Required Fix**:
  1. Add `globalIgnores(["strix/**", ".agents/**", ...])` in `eslint.config.mjs`.
  2. Refactor state initialization in `StudySpaceContext.tsx` (e.g., initialize state with lazy initializer `useState(() => loadInitialData())` rather than calling `setState` inside `useEffect`).
  3. Compute derived state or handle seat preselection during initial state or event transitions in `admissions/new/page.tsx`.
  4. Fix `prefer-const` and prune unused imports.

### 2.3. Test Runner Gap
- Currently `package.json` contains no `"test"` script and no testing dependencies (`vitest` or `jest` are not installed).

---

## 3. Recommended Test Harness Architecture: Vitest 5 + Node v26 Native Runner

### 3.1. Primary Harness: Vitest 5 + jsdom
Next.js 16 explicitly documents and recommends **Vitest** with `@vitejs/plugin-react` and `vite-tsconfig-paths` (`node_modules/next/dist/docs/01-app/02-guides/testing/vitest.md`).

#### Advantages for StudySpace:
- Native ESM and TypeScript support with near-instant execution speed.
- Seamless `@/` path alias resolution via `vite-tsconfig-paths`.
- Full compatibility with React 19 client components and custom React hooks (`renderHook`).
- Supports both headless DOM testing (`jsdom` for UI and context) and pure Node testing (for file persistence and pure business logic).
- Rich built-in assertions, mocks (`vi.fn()`, `vi.useFakeTimers()`), and coverage reporting.

#### Required Dependencies to Install:
```bash
pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom @testing-library/user-event vite-tsconfig-paths
```

#### Standard Configuration (`vitest.config.mts`):
```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'strix/**', '.next/**', '.agents/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'strix/', '.next/', 'tests/'],
    },
  },
});
```

#### Package.json Test Scripts:
```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "test:verify": "node tests/verify-all.mjs"
  }
}
```

### 3.2. Complementary Zero-Dependency CLI Runner (`node:test`)
Because the environment runs **Node v26.7.0**, which has native TypeScript stripping enabled by default, backend integration tests for the file persistence layer (`src/lib/storage.ts`) can also execute directly via `node --test` without any compilation step. This provides a zero-dependency safety net for standalone repository verification.

---

## 4. Test Coverage for the 5 Core Functional Workflows & Persistence Layer

The test suite must provide comprehensive validation across the 5 domains and the repository persistence layer:

### Workflow 1: Seat Management
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W1.1 | Inventory | Floor & Shift querying | Returns correct seats for Floor 1 (1–30) and Floor 2 (31–60) filtered by shift. |
| W1.2 | Allocation | Student admission seat assignment | Seat status transitions from `AVAILABLE` to `OCCUPIED`, recording student ID, name, phone, shift, expiry date, balance due. |
| W1.3 | Reassignment | Moving student from Seat A to Seat B | Seat A returns to `AVAILABLE` (student fields cleared); Seat B transitions to `OCCUPIED` with student metadata preserved. |
| W1.4 | Maintenance | Blocking seat with reason | Seat status transitions to `BLOCKED` with `blockedReason`; blocked seat cannot be assigned during admissions. |
| W1.5 | Unblocking | Restoring blocked seat | Seat status transitions from `BLOCKED` back to `AVAILABLE`, clearing `blockedReason`. |
| W1.6 | Status Sync | Expiring seat trigger | Seats occupied by students whose membership has expired transition to `EXPIRING` status. |

### Workflow 2: Admissions
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W2.1 | Validation | Form data validation | Rejects empty name, invalid phone (< 10 digits), unselected plan or seat. |
| W2.2 | ID Generation | Unique code issuance | Generates unique `studentCode` (format `APX-XXXX`) and `receiptNo` (format `APX-2026-XXX`). |
| W2.3 | Date Calc | Membership duration computation | Computes `endDate` accurately based on `startDate` + `plan.durationDays` (e.g. 30 days for Monthly, 90 for Quarterly). |
| W2.4 | Ledger | Financial enrollment transaction | Computes `balanceDue = max(0, fee + deposit - paidAmount)`; records initial payment receipt. |
| W2.5 | Roster Sync | Active student creation | Student record is added to roster with `ACTIVE` (if paid in full) or `EXPIRING` (if balance remains). |

### Workflow 3: Attendance Tracking
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W3.1 | Check-In | Eligible student check-in | Creates `CHECK_IN` record with current timestamp, seat code, and shift; increments `currentlyInsideCount`. |
| W3.2 | Duplicate Guard | Double check-in prevention | Check-in rejected with informative error if student already checked in on the current date. |
| W3.3 | Inactive Guard | Check-in without active membership | Rejects check-in if student has no active membership or membership has expired. |
| W3.4 | Check-Out | Student check-out | Creates `CHECK_OUT` record with timestamp; decrements `currentlyInsideCount`; clears active check-in flag. |
| W3.5 | Audit Log | Daily attendance roster | Allows filtering logs by date, floor, shift, and searching by student name/code. |

### Workflow 4: Payments & Billing
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W4.1 | Dues Payment | Partial / Full balance clearance | Reduces `balanceDue`; updates student status to `ACTIVE` when `balanceDue == 0`; updates seat balance. |
| W4.2 | Renewal | 1-Click Membership renewal | Extends `endDate` by plan duration (from current expiry if future, or today if past); archives previous membership to `pastMemberships`; issues receipt. |
| W4.3 | Payment Modes | Multi-rail payment recording | Records payments via `CASH`, `UPI` (with reference ID), and `BANK_TRANSFER`. |
| W4.4 | Daily Closing | Cash drawer reconciliation | Calculates total cash collected for today; compares against counted cash; calculates variance (`countedCash - systemCash`). |
| W4.5 | Audit Flags | Variance tracking | Closing marked `RECONCILED` if variance is 0, or `VARIANCE_FLAGGED` with mandatory explanation if non-zero. |

### Workflow 5: Student Records
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W5.1 | Search & Filter | Multi-parameter search | Querying by name, mobile, student code, or seat code returns matching students. |
| W5.2 | Status Filter | Directory filtering by status | Correctly filters roster by `ACTIVE`, `EXPIRING`, `OVERDUE`, `INACTIVE`. |
| W5.3 | Profile Detail | Complete dossier display | Shows KYC document info, emergency contact, counselor notes, and active membership details. |
| W5.4 | Member History | Chronological pass tracking | Displays active membership plus chronological past memberships with fee and completion status. |
| W5.5 | Ledger History | Student payment receipts | Lists all receipts associated with the student with receipt numbers, amounts, dates, and modes. |

### Workflow 6: Repository Persistence Layer
| ID | Area | Functional Capability Tested | Expected Behavior |
|:---|:-----|:-----------------------------|:-------------------|
| W6.1 | File Storage | JSON repository persistence | Reads and writes state to a repository file (e.g. `data/studyspace_store.json`). |
| W6.2 | Atomic Writes | Safe writes | Writes to temp file and renames (`fs.rename`) to avoid partial writes or corruption on crash. |
| W6.3 | Seed Fallback | Initial startup bootstrap | If storage file does not exist, bootstraps cleanly from default seed data (`INITIAL_STUDENTS`, `INITIAL_SEATS`, etc.). |
| W6.4 | Corruption Recovery | Corrupted JSON recovery | Gracefully handles malformed JSON file by backing it up and falling back safely without unhandled exception. |
| W6.5 | Session Recovery | Cross-session state retention | Data written in Session 1 is perfectly reloaded in a fresh process instance in Session 2. |

---

## 5. Tier 1 to Tier 4 Test Suite Matrix

To guarantee robust quality, tests must be organized into four progressive tiers:

```
+-------------------------------------------------------------------------+
| Tier 4: Real-World End-to-End Operational Scenarios                     |
|         (Multi-day simulation, exam rush, cash audit, crash recovery)   |
+-------------------------------------------------------------------------+
| Tier 3: Cross-Feature Integration Flows                                 |
|         (Admit -> Assign -> Check-In -> Reassign -> Renew -> Reconcile) |
+-------------------------------------------------------------------------+
| Tier 2: Boundary, Negative & Edge Case Validation                       |
|         (Zero/negative amounts, duplicate check-in, seat collisions)    |
+-------------------------------------------------------------------------+
| Tier 1: Unit & Feature Coverage (Isolated Happy Path)                   |
|         (Individual CRUD, calculations, state transitions)              |
+-------------------------------------------------------------------------+
```

### 5.1. Tier 1: Feature Coverage (Core Functional Happy Paths)
- **Scope**: Direct invocation of single actions with valid data.
- **Test Cases**:
  - `T1.1`: Admit new student with 100% payment -> Student created, seat marked OCCUPIED, receipt generated.
  - `T1.2`: Check-in student with active membership -> Attendance record created, student in active roster.
  - `T1.3`: Check-out checked-in student -> Check-out record added, removed from active inside list.
  - `T1.4`: Reassign seat to available seat -> Source seat AVAILABLE, target seat OCCUPIED.
  - `T1.5`: Record payment for student with balance -> Balance reduced, receipt generated.
  - `T1.6`: Submit daily closing with exact counted cash -> Closing status `RECONCILED`.
  - `T1.7`: Block available seat -> Seat status `BLOCKED`. Unblock -> Seat status `AVAILABLE`.
  - `T1.8`: Filter directory by status (`ACTIVE`, `EXPIRING`) -> Correct subsets returned.

### 5.2. Tier 2: Boundary & Corner Cases (Negative & Edge Testing)
- **Scope**: Boundary values, invalid inputs, conflicting states, and constraint violations.
- **Test Cases**:
  - `T2.1`: Admission with zero down payment (`paidAmount = 0`) -> Student status is `EXPIRING` / balance equals total fee.
  - `T2.2`: Attempt to assign an already `OCCUPIED` seat during admission -> Rejection error returned.
  - `T2.3`: Attempt to assign a `BLOCKED` seat during admission -> Rejection error returned.
  - `T2.4`: Check-in student who is already inside -> Rejected with "already checked in" message.
  - `T2.5`: Check-in student whose membership is expired or missing -> Rejected with "No active membership".
  - `T2.6`: Check-out student who is not currently inside -> Handled safely without crash.
  - `T2.7`: Reassign student to the same seat they currently hold -> No-op or clean validation message.
  - `T2.8`: Record payment exceeding balance due -> Overpayment prevented or balance clamped to 0.
  - `T2.9`: Daily closing where counted cash < system cash (shortage) -> Status `VARIANCE_FLAGGED`, variance negative.
  - `T2.10`: Daily closing where counted cash > system cash (excess) -> Status `VARIANCE_FLAGGED`, variance positive.
  - `T2.11`: Membership renewal for student whose membership ended 30 days ago vs student expiring in 5 days -> End dates computed accurately from respective baselines.
  - `T2.12`: Corrupted JSON in persistence store -> Fallback to initial seeds without unhandled crash.

### 5.3. Tier 3: Cross-Feature Interactions
- **Scope**: Sequences spanning multiple functional domains modifying shared state.
- **Test Cases**:
  - `T3.1: Complete Lifecycle Flow`:
    1. Admit student with partial payment on Seat S-004.
    2. Verify Seat S-004 is OCCUPIED with student info and balance due.
    3. Check-in student at Seat S-004 -> currentlyInsideCount increments by 1.
    4. Reassign student from S-004 to S-018 -> S-004 becomes AVAILABLE; S-018 becomes OCCUPIED; attendance shows updated seat.
    5. Check-out student -> currentlyInsideCount decrements by 1.
    6. Record dues clearance payment -> balanceDue drops to 0; student status becomes ACTIVE; seat balance becomes 0.
    7. Renew membership for next cycle -> pastMemberships contains 1 entry; activeMembership has extended endDate; new renewal receipt issued.
    8. Verify student profile ledger contains both receipts (Admission + Dues Clearance + Renewal).
  - `T3.2: Seat & Attendance Synchronization`:
    1. Block Seat S-010.
    2. Student previously assigned to S-010 cannot check in until reallocated or unblocked.
  - `T3.3: Financial Closing Rollup`:
    1. Perform 2 admissions with cash (₹1400 + ₹1200).
    2. Perform 1 dues payment with cash (₹300).
    3. Perform 1 renewal with UPI (₹1200).
    4. Assert `todayCollectionTotal` = ₹4100.
    5. Assert `todayCashTotal` = ₹2900.
    6. Assert `todayUpiTotal` = ₹1200.
    7. Submit daily closing with ₹2900 -> Status `RECONCILED`.

### 5.4. Tier 4: Real-World End-to-End Scenarios
- **Scope**: Realistic operational simulations mimicking daily study space management.
- **Scenario 1: "Morning Rush Hour Simulation"**:
  - 15 students check in within minutes across Floor 1 and Floor 2.
  - System processes check-ins rapidly, accurately updates live metrics, and rejects any accidental double-scans without locking up.
- **Scenario 2: "Shift Turnover & Shared Seating"**:
  - Morning shift ends at 02:00 PM: 10 morning students check out.
  - Afternoon shift begins: 8 afternoon students check in.
  - Live occupancy and active rosters accurately track the turnover.
- **Scenario 3: "Daily Audit & Discrepancy Resolution"**:
  - Operations staff closes the cash drawer at end of day.
  - Physical count is ₹2700 vs system expected ₹2900 (₹200 shortage).
  - System captures reason "₹200 reimbursed for stationery purchase", flags variance, logs audit record, and allows manager sign-off.
- **Scenario 4: "Persistence Crash & Session Recovery"**:
  - Simulate comprehensive day of operations (3 new admissions, 5 attendance logs, 2 payments).
  - Save to repository persistence file.
  - Completely destroy memory context / reload storage module from disk.
  - Assert 100% data recovery: all student codes, receipts, seat allocations, and attendance logs match pre-crash state bit-for-bit.

---

## 6. Directory Layout & Test File Conventions

The automated test suite should be organized in a top-level `tests/` directory co-located with test helpers and fixtures:

```
/Users/anuraj/Documents/LAB2/
├── tests/
│   ├── setup.ts                      # Vitest setup (jsdom environment, matchers, cleanups)
│   ├── unit/                         # Tier 1 & Tier 2: Unit and Domain Tests
│   │   ├── seats.test.ts             # Seat allocation, blocking, filtering, reassign
│   │   ├── admissions.test.ts        # Validation, ID generation, calculation
│   │   ├── attendance.test.ts        # Check-in, check-out, duplicate guard
│   │   ├── payments.test.ts          # Payment methods, balance, daily closing
│   │   └── students.test.ts          # Search, filters, history, status lifecycle
│   ├── integration/                  # Tier 3: Cross-Feature Interactions
│   │   ├── lifecycle.test.ts         # Full student lifecycle from intake to renewal
│   │   ├── financial-rollup.test.ts  # Ledger, cash drawer, and reconciliation
│   │   └── seat-attendance.test.ts   # Spatial mapping and occupancy sync
│   ├── e2e/                          # Tier 4: Real-World Scenarios
│   │   ├── exam-rush.test.ts         # High volume rapid check-ins
│   │   ├── shift-turnover.test.ts    # Shift transition and seating turnover
│   │   └── persistence-recovery.test.ts # File persistence, atomicity, crash recovery
│   ├── fixtures/                     # Test data seeds and mock factories
│   │   └── test-seeds.ts
│   └── helpers/                      # Custom assertions, context wrappers, storage mocks
│       ├── test-context.tsx
│       └── storage-harness.ts
├── docs/
│   └── verification/                 # Verification Reports (Tracked in Git)
│       ├── test_execution_report.md  # Detailed automated test results report
│       └── quality_summary.md        # Quality assurance compliance summary
├── vitest.config.mts                 # Vitest configuration file
```

---

## 7. Test Results Output & Repository Reporting Architecture

The acceptance criteria explicitly require:
> "Automated test suite covering the key functional workflows passes successfully."
> "Requirements specification, architecture summary, and test verification reports are documented in the repository."

### 7.1. Verification Report Format (`docs/verification/test_execution_report.md`)
To provide irrefutable proof of quality, an automated reporting script should generate a comprehensive Markdown report whenever the test suite runs.

The report should include:
1. **Header & Metadata**: Execution timestamp, Node.js version, platform OS, test framework version.
2. **Build & Lint Status**:
   - `pnpm run build` status and compilation duration.
   - `pnpm run lint` status (errors count, warnings count).
3. **Executive Summary Table**:
   - Total Tests Executed
   - Passed Tests
   - Failed Tests
   - Skipped Tests
   - Total Execution Duration
4. **Functional Workflow Coverage Table**:
   - Seat Management: Total / Passed
   - Admissions: Total / Passed
   - Attendance Tracking: Total / Passed
   - Payments & Billing: Total / Passed
   - Student Records: Total / Passed
   - Local Repository Persistence: Total / Passed
5. **Tier Breakdown Table (Tier 1 to Tier 4)**:
   - Tier 1: Feature Coverage
   - Tier 2: Boundary & Corner Cases
   - Tier 3: Cross-Feature Interactions
   - Tier 4: Real-World Scenarios
6. **Detailed Test Case Ledger**: Full listing of all test cases with execution status (`PASS` / `FAIL`) and runtime in milliseconds.

---

## 8. Step-by-Step Implementation Guidance for Developer & Tester

### Step 1: Fix Workspace Configs (Developer)
1. In `tsconfig.json`, add `"strix"` and `".agents"` to `"exclude"`.
2. In `eslint.config.mjs`, add `"strix/**"` and `".agents/**"` to `globalIgnores`.
3. In `src/app/seats/page.tsx`, fix `let textColor` -> `const` or remove if unused.
4. In `src/app/admissions/new/page.tsx` and `src/context/StudySpaceContext.tsx`, refactor synchronous `setState` in `useEffect` to satisfy React 19 / Next.js 16 lint rules.

### Step 2: Establish Repository Persistence Engine (Developer)
1. Create `src/lib/storage.ts` providing atomic read/write functions to `data/studyspace_data.json` with fallback to `INITIAL_*` seeds.
2. Provide API routes or server actions (`/api/data` or `src/app/actions.ts`) or hybrid client/server syncing so changes persist across sessions on disk.

### Step 3: Install Test Harness & Setup (Tester / Developer)
1. Run `pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom vite-tsconfig-paths`.
2. Add `vitest.config.mts`.
3. Add `"test": "vitest run"` and `"test:watch": "vitest"` to `package.json`.

### Step 4: Implement Tier 1 to Tier 4 Tests (Tester)
1. Author unit tests for each domain under `tests/unit/`.
2. Author cross-feature integration tests under `tests/integration/`.
3. Author real-world operational and persistence recovery scenarios under `tests/e2e/`.

### Step 5: Verification & Documentation (Tester / QA)
1. Run `pnpm run lint` and verify 0 errors, 0 warnings.
2. Run `pnpm run build` and verify clean build.
3. Run `pnpm test` and verify 100% test pass rate.
4. Generate and commit `docs/verification/test_execution_report.md`.
