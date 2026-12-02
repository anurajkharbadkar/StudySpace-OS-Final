# Project: StudySpace OS

## Architecture

StudySpace OS is a full-featured study space and library operating system built with Next.js 16 (App Router), React 19, TypeScript, and Tailwind CSS v4.

### Team Structure & Ownership (Per Approved User Guidance)

```text
              Project Lead (Person 1)
                        │
       ─────────────────┼─────────────────
       │                │                │
UI/UX & Frontend   Backend (Person 3)  QA & Testing
   (Person 2)           │               (Person 5)
       │           Database & Backend
       │               (Person 4)
       │                │
       └────────────────┴─────────────────
                 Collaboration
```

1. **Person 1 — Project Lead & Product Manager**: Product requirements, feature priorities, roadmap, cross-functional coordination, review against requirements, final product decisions.
2. **Person 2 — UI/UX Designer & Frontend Developer** (`Next.js`, `TypeScript`, `Tailwind CSS`): Application interface, user workflows, dashboards, seat maps, student records, admissions wizard, responsive design.
3. **Person 3 — Backend Developer** (`REST APIs`, `Next.js Route Handlers / Services`): Core application logic, student & membership business logic, shift allocation, attendance terminal validations, API documentation.
4. **Person 4 — Database & Backend Developer** (`Persistence Models`, `Payments & Financial Logic`): Data architecture, local repository database schema (`data/studyspace-db.json` & `src/lib/db.ts`), payment & receipt management, dues, cash drawer reconciliation, financial audit trails.
5. **Person 5 — QA, Integration & Deployment Engineer** (`Vitest`, `Integration & E2E Testing`): Test suites (Tiers 1–4), workflow verification, frontend-backend integration, bug tracking, release validation.

### Workstream Breakdown
1. **Foundation**: Persistence engine, database schema, route handlers, application layout, build/lint configuration.
2. **Core Operations**: Students, visual seat map, shifts, memberships, 5-step admissions wizard.
3. **Financial Operations**: Payments, multi-mode ledger, receipts, dues queue, cash drawer closing.
4. **Management**: Attendance terminal, live occupancy, overstay detection, dashboard, student profile dossiers.
5. **Stabilisation**: E2E integration testing, adversarial hardening, build verification, repository documentation.


### High-Level Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Next.js 16 App Router                           │
│   src/app/seats, src/app/admissions, src/app/attendance,               │
│   src/app/payments, src/app/students, src/components/*                 │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       Client State & Context                           │
│                 src/context/StudySpaceContext.tsx                      │
│     - In-memory reactive state (React 19)                              │
│     - Optimistic UI updates                                            │
│     - Bi-directional sync with Local Repository Storage API            │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ HTTP fetch (GET / POST / PUT)
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     Route Handlers (Server API)                        │
│                 src/app/api/data/route.ts                              │
│                 src/app/api/reset/route.ts                             │
│     - Next.js 16 Route Handlers (async params, server-side I/O)        │
│     - Input validation and schema assertions                           │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ Direct module invocation
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│               Local Repository Persistence Engine                      │
│                       src/lib/db.ts                                    │
│     - In-repo file storage: `data/studyspace-db.json`                  │
│     - Thread-safe / process-safe atomic file writes (temp file + rename)│
│     - In-memory cache + disk rehydration across restarts               │
│     - Initial seed hydration from `src/lib/mock-data.ts`               │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ fs/promises atomic write
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                 Local Repository Persistent File                       │
│                   data/studyspace-db.json                              │
└────────────────────────────────────────────────────────────────────────┘
```

### Module Boundaries
1. **Foundation & Persistence (`src/lib/db.ts`, `data/studyspace-db.json`, `src/app/api/`)**:
   - Manages atomic read/write, seed bootstrapping, error recovery, and HTTP data transport.
2. **State Management (`src/context/StudySpaceContext.tsx`, `src/types/index.ts`)**:
   - Centralizes state for seats, students, admissions, attendance sessions, payment ledger, daily drawer closing, and active filters.
   - Synchronizes changes to `data/studyspace-db.json` via `/api/data`.
3. **Seat Management (`src/app/seats/`, `src/components/seats/`)**:
   - Visual floor plan (Floor 1 & 2), zones (Silent, Discussion, Reading, Cubicle), slot allocations, status lifecycle (Available, Occupied, Reserved, Maintenance).
4. **Admissions Workflow (`src/app/admissions/new/`)**:
   - 5-step onboarding wizard: Student info & KYC, Plan selection, Visual seat locking, Payment & deposit calculation, Confirmation & receipt generation.
5. **Attendance Tracking (`src/app/attendance/`, `src/components/attendance/`)**:
   - Front-desk terminal: real-time barcode/ID/name search, 1-click punch in/out, occupancy counters, overstay alerts, 30-day heatmap.
6. **Payments & Dues (`src/app/payments/`, `src/components/payments/`)**:
   - Transaction ledger, multi-mode payments (UPI, Cash, Card, Bank Transfer), printable receipt modal, dues aging queue, end-of-day drawer cash reconciliation with variance audit.
7. **Student Records (`src/app/students/`, `src/components/students/`)**:
   - 360° profile drawer (Overview, Memberships, Ledger & Dues, Attendance Heatmap), search & filtering, exam goals, student archiving.
8. **Automated Testing Suite (`tests/`, `vitest.config.mts`)**:
   - Comprehensive Tier 1–4 automated tests executed via `pnpm test` (Vitest + Node 26 test runner).

---

## Feature Inventory

Every feature discovered during the survey phase is enumerated below with its assigned milestone:

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | TS & ESLint Scope Isolation | Exclude `strix/` and `.agents/` in `tsconfig.json` and `eslint.config.mjs` to unblock build and lint | M1 | Survey (QA/Codebase) |
| 2 | React 19 Lint Cleanup | Fix `react-hooks/set-state-in-effect` and `prefer-const` violations in components and context | M1 | Survey (QA/Codebase) |
| 3 | Local Repository Storage Engine | Implement `src/lib/db.ts` with atomic JSON persistence to `data/studyspace-db.json` | M1 | Survey (All) |
| 4 | Persistence Route Handlers | Next.js 16 Route Handlers (`/api/data`, `/api/reset`) for server-side repository persistence | M1 | Survey (Codebase) |
| 5 | Test Runner Infrastructure | Configure Vitest (`vitest.config.mts`) and `"test": "vitest run"` script in `package.json` | M1 | Survey (QA) |
| 6 | Interactive Seat Map Grid | Visual 2-floor layout (80 seats) with zone badges and status color indicators | M2 | Survey (Spec Miner) |
| 7 | Shift-Aware Seat Allocation | Support shift slot sharing (Morning, Afternoon, Evening, Full Day) and conflict prevention | M2 | Survey (Spec Miner) |
| 8 | Seat Status & Maintenance | Real-time seat status toggling (Available, Occupied, Reserved, Maintenance) | M2 | Survey (Spec Miner) |
| 9 | 5-Step Admissions Wizard | Guided onboarding wizard (Student Details -> Plan -> Seat -> Payment -> Review) | M2 | Survey (Spec Miner) |
| 10 | Auto Student ID Generation | Automatic generation of unique student codes (`APX-XXXX`) and internal IDs | M2 | Survey (Spec Miner) |
| 11 | Admission Plan & Deposit Calculation | Automatic computation of plan duration, expiry date, deposit, and balance dues | M2 | Survey (Spec Miner) |
| 12 | Instant Seat Locking on Admission | Automatic transition of selected seat to `OCCUPIED` upon admission confirmation | M2 | Survey (Spec Miner) |
| 13 | Universal Attendance Search | Real-time debounced fast search across name, phone, student ID, and seat code | M3 | Survey (Spec Miner) |
| 14 | 1-Click Check-In / Check-Out | Instant front-desk terminal punch with dynamic toggle action based on current state | M3 | Survey (Spec Miner) |
| 15 | Live Occupancy & Active Sessions | Real-time counter and active occupant roster showing elapsed session time | M3 | Survey (Spec Miner) |
| 16 | Shift Overstay Detection | Automatic visual alerts for occupants exceeding scheduled shift hours | M3 | Survey (Spec Miner) |
| 17 | Attendance History & Heatmap | Longitudinal attendance logging and 30-day consistency heatmap per student | M3 | Survey (Spec Miner) |
| 18 | Multi-Mode Payment Ledger | Financial ledger tracking UPI, Cash, Card, and Bank Transfer with search & filter | M3 | Survey (Spec Miner) |
| 19 | Printable Receipt Modal | Thermal/desktop receipt popup (`APX-2026-XXX`) with fee breakdown and print action | M3 | Survey (Spec Miner) |
| 20 | Dues Tracking & Clear Dues Action | Outstanding dues queue and inline payment collection with dues clearance receipt | M3 | Survey (Spec Miner) |
| 21 | End-of-Day Cash Drawer Closing | Cash reconciliation screen with physical count, variance calculation, and audit trail | M3 | Survey (Spec Miner) |
| 22 | Searchable Student Directory | Tabular student registry with status filter chips and multi-attribute search | M3 | Survey (Spec Miner) |
| 23 | 360° Student Profile Drawer | 4-tab drawer: Overview & KYC, Memberships, Ledger & Dues, Attendance Heatmap | M3 | Survey (Spec Miner) |
| 24 | Student Archiving & Seat Release | Inactive/archive lifecycle releasing seat to `AVAILABLE` while preserving history | M3 | Survey (Spec Miner) |
| 25 | Repository Documentation | Deliver `docs/REQUIREMENTS_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/TEST_VERIFICATION_REPORT.md` | M4 | Survey (All) |
| 26 | 100% E2E Automated Test Suite | Comprehensive 4-tier automated test suite passing with exit code 0 | M5 | Survey (QA) |
| 27 | Adversarial Hardening (Tier 5) | White-box stress testing, boundary condition verification, and forensic audit | M5 | Survey (QA/Audit) |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Foundation, Build & Persistence | Fix build/lint configs (`tsconfig.json`, `eslint.config.mjs`, hook lints), implement atomic local repository storage (`src/lib/db.ts`, `data/studyspace-db.json`), create Route Handlers (`/api/data`), configure Vitest test runner | none | DONE |
| M2 | Core Workflows: Seats & Admissions | Connect visual seat map and 5-step admission wizard to repository persistence; verify seat allocation, locking, ID generation, fee computation | M1 | IN_PROGRESS |
| M3 | Operations Workflows: Attendance, Payments & Students | Connect attendance terminal (1-click punch, live occupancy, overstay alerts), payments ledger (receipts, dues, cash drawer reconciliation), and 360° student records to repository persistence | M2 | PLANNED |
| M4 | Repository Documentation Deliverables | Create authoritative documentation in repository: `docs/REQUIREMENTS_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/TEST_VERIFICATION_REPORT.md` | M3 | PLANNED |
| M5 | Final Milestone: 100% E2E Test Suite Pass & Adversarial Hardening | Phase 1: Verify 100% pass of E2E test suite (Tiers 1–4) against all requirements; Phase 2: Tier 5 adversarial stress testing and forensic audit | M4, E2E Track | PLANNED |

In parallel:
- **E2E Testing Track**: Dispatched concurrently to build the comprehensive 4-tier opaque-box test suite (`tests/e2e/`, `tests/integration/`, `tests/persistence/`) and generate `TEST_READY.md`.

---

## Interface Contracts

### Local Storage Engine (`src/lib/db.ts`)
```typescript
export interface StudySpaceDatabase {
  seats: Seat[];
  students: Student[];
  memberships: Membership[];
  attendances: AttendanceLog[];
  payments: PaymentRecord[];
  activeSessions: ActiveSession[];
  dailyClosings: DailyClosingRecord[];
  lastUpdated: string;
}

export function getDatabase(): Promise<StudySpaceDatabase>;
export function saveDatabase(data: StudySpaceDatabase): Promise<void>;
export function resetDatabase(): Promise<StudySpaceDatabase>;
export function updateEntity<K extends keyof StudySpaceDatabase>(
  collection: K,
  updater: (items: StudySpaceDatabase[K]) => StudySpaceDatabase[K]
): Promise<StudySpaceDatabase>;
```

### Route Handlers
- `GET /api/data`: Returns full database JSON payload.
- `POST /api/data`: Accepts full or partial database update and persists atomically to `data/studyspace-db.json`.
- `POST /api/reset`: Resets database to initial seed data from `src/lib/mock-data.ts`.

---

## Code Layout

- `data/`:
  - `data/studyspace-db.json`: Persistent repository database file.
- `src/lib/`:
  - `src/lib/db.ts`: Repository persistence engine (atomic file writes with locking/temp file).
  - `src/lib/mock-data.ts`: Pristine initial seed records.
- `src/app/api/`:
  - `src/app/api/data/route.ts`: Persistence Route Handler.
  - `src/app/api/reset/route.ts`: Database Reset Route Handler.
- `src/context/`:
  - `src/context/StudySpaceContext.tsx`: React 19 State Context syncing with `/api/data`.
- `src/app/`:
  - `src/app/seats/page.tsx`: Seat Management page.
  - `src/app/admissions/new/page.tsx`: Admissions wizard page.
  - `src/app/attendance/page.tsx`: Attendance terminal page.
  - `src/app/payments/page.tsx`: Payments & Cash Drawer page.
  - `src/app/students/page.tsx`: Student Records registry page.
- `tests/`:
  - `tests/persistence/`: Local storage engine and API route tests.
  - `tests/seats/`: Seat management unit/integration tests.
  - `tests/admissions/`: Admissions workflow tests.
  - `tests/attendance/`: Attendance tracking tests.
  - `tests/payments/`: Payments, dues, and cash drawer tests.
  - `tests/students/`: Student records tests.
  - `tests/e2e/`: Real-world end-to-end multi-workflow tests.
- `docs/`:
  - `docs/REQUIREMENTS_SPEC.md`: Requirements specification document.
  - `docs/ARCHITECTURE.md`: Architecture summary.
  - `docs/TEST_VERIFICATION_REPORT.md`: Test execution and verification report.
