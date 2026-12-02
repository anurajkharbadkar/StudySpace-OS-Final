# E2E Test Infra: StudySpace OS

## Test Philosophy
- Opaque-box, requirement-driven. Derived strictly from `ORIGINAL_REQUEST.md` and user-facing requirements.
- Methodology: Category-Partition + Boundary Value Analysis + Pairwise Interactions + Real-World Workload Testing.

## Feature Inventory
| # | Feature | Source (requirement) | Tier 1 | Tier 2 | Tier 3 |
|---|---------|---------------------|:------:|:------:|:------:|
| 1 | TS & ESLint Isolation | Acceptance Criteria | 5 | 5 | ✓ |
| 2 | React 19 Lint Cleanup | Acceptance Criteria | 5 | 5 | ✓ |
| 3 | Local Repo Storage Engine | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 4 | Persistence Route Handlers | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 5 | Test Runner Infrastructure | ORIGINAL_REQUEST §R3 | 5 | 5 | ✓ |
| 6 | Interactive Seat Map Grid | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 7 | Shift-Aware Seat Allocation | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 8 | Seat Status & Maintenance | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 9 | 5-Step Admissions Wizard | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 10 | Auto Student ID Generation | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 11 | Admission Plan & Deposit | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 12 | Instant Seat Locking | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 13 | Universal Attendance Search | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 14 | 1-Click Check-In / Check-Out | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 15 | Live Occupancy & Sessions | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 16 | Shift Overstay Detection | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 17 | Attendance History & Heatmap | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 18 | Multi-Mode Payment Ledger | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 19 | Printable Receipt Modal | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 20 | Dues Tracking & Clear Dues | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 21 | End-of-Day Drawer Closing | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 22 | Searchable Student Directory | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 23 | 360° Student Profile Drawer | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 24 | Student Archiving & Release | ORIGINAL_REQUEST §R1 | 5 | 5 | ✓ |
| 25 | Repository Documentation | ORIGINAL_REQUEST §Acceptance Criteria | 5 | 5 | ✓ |

## Test Architecture
- Test runner: Vitest 5 (`pnpm test` / `vitest run`) with `@vitejs/plugin-react`, `jsdom`, `vite-tsconfig-paths` + Node v26 native test runner.
- Test directory: `tests/`
- Directory layout:
  - `tests/persistence/`: storage engine & atomic sync tests
  - `tests/seats/`: seat grid, status transitions, and shift allocation tests
  - `tests/admissions/`: intake wizard, validation, ID generation, deposit calculation tests
  - `tests/attendance/`: search, 1-click punch, occupancy, overstay alert tests
  - `tests/payments/`: ledger, modes, dues balance, drawer reconciliation tests
  - `tests/students/`: directory, profile drawer, archiving tests
  - `tests/e2e/`: full lifecycle integration scenarios

## Real-World Application Scenarios (Tier 4)
| # | Scenario | Features Exercised | Complexity |
|---|----------|--------------------|------------|
| 1 | Full Student Lifecycle (Admission -> Seat Lock -> Punch In/Out -> Receipt -> Profile) | F9, F10, F11, F12, F14, F18, F19, F23 | High |
| 2 | Shift Turnover & Multi-Occupancy (Morning -> Evening shift transition, overstay detection) | F6, F7, F13, F14, F15, F16 | High |
| 3 | Fee Dues Accumulation & Partial Clearance Workflow | F9, F11, F18, F20, F23 | Medium |
| 4 | Daily Cash Drawer Closing & Variance Audit Trail | F18, F21 | Medium |
| 5 | Repository Storage Crash Recovery & State Rehydration across restarts | F3, F4, F24 | High |

## Coverage Thresholds
- Tier 1: >=5 per feature (isolated unit verification)
- Tier 2: >=5 per feature (boundary and error rejection)
- Tier 3: pairwise coverage of major cross-feature interactions
- Tier 4: >=5 realistic application scenarios
