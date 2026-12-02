# StudySpace OS — Master Development Plan (2026)

**Document Version:** 2.0.0  
**Status:** Approved for Implementation  
**Classification:** Strategic Engineering Master Plan  
**Workspace:** `/Users/anuraj/Documents/LAB2`  
**Target File:** `docs/MASTER_PLAN.md`  
**Date:** November 2026  

---

## Table of Contents
1. [Executive Summary & Architecture Vision](#1-executive-summary--architecture-vision)
   - 1.1 Strategic Mission & Problem Space
   - 1.2 Three-Stage Architectural Evolution Roadmap
   - 1.3 High-Level Target System Architecture
2. [Current Baseline & Preserved Assets](#2-current-baseline--preserved-assets)
   - 2.1 Working Frontend & UI Assets
   - 2.2 Preserved State & Persistence Foundation
   - 2.3 The 104-Test Verification Baseline
   - 2.4 Non-Regression Guarantees
3. [Gap-to-Sprint Implementation Matrix](#3-gap-to-sprint-implementation-matrix)
   - 3.1 Traceability: Modules A through G to Sprints 1–4
   - 3.2 Feature Categorization & Priority Tagging (P0, P1, P2)
4. [Sprint-by-Sprint Execution Roadmap](#4-sprint-by-sprint-execution-roadmap)
   - 4.1 Sprint 1: Core Domain Engine & Financial Precision (P0)
   - 4.2 Sprint 2: Operations Hardening, QR & Reporting (P0/P1)
   - 4.3 Sprint 3: Multi-Tenancy, PostgreSQL/Prisma & Security (P0 Scale)
   - 4.4 Sprint 4: Enterprise Hardening, E2E Verification & Launch Readiness
5. [Team Ownership & Workstream Matrix](#5-team-ownership--workstream-matrix)
   - 5.1 The 5-Person Specialist Organization
   - 5.2 Workstream Boundaries & File Touchpoint Ownership
   - 5.3 Cross-Functional Interface Contracts & PR Protocols
6. [Data Migration & Backward Compatibility Strategy](#6-data-migration--backward-compatibility-strategy)
   - 6.1 Dual-Storage Abstraction Layer
   - 6.2 JSON-to-PostgreSQL Data Migration Pipeline
   - 6.3 Verification Checksums & Zero-Downtime Cutover
7. [Authoritative 20-Point MVP Acceptance Checklist](#7-authoritative-20-point-mvp-acceptance-checklist)
   - 7.1 Direct Traceability to `ORIGINAL_REQUEST.md`
   - 7.2 Verification Methodology & Test Evidence Gate

---

## 1. Executive Summary & Architecture Vision

### 1.1 Strategic Mission & Problem Space
**StudySpace OS** is the purpose-built vertical operating system engineered specifically for commercial study libraries, reading rooms, and competitive examination preparation halls (*abhyasikas*) across India. Unlike Western corporate coworking spaces or book-lending libraries, Indian study hubs operate under hyper-dense conditions where physical seats are multiplexed across discrete time slots (Morning, Afternoon, Evening, Night Owl, and Full Day). 

The primary business vulnerabilities afflicting independent operators are:
1. **The Shift Handover Crisis**: Double-booking desks across overlapping shifts ("two students, one chair"), sparking violent arguments and immediate reputational damage.
2. **Revenue Leakage**: Unenforced membership expiration dates where students continue studying on "grace periods" without paying dues, leaking 10%–18% of monthly collections.
3. **Cash & UPI Reconciliation Void**: Lack of end-of-day drawer balancing between physical cash and system-recorded admissions, obscuring unrecorded petty cash expenses and employee skimming.
4. **Attendance Disconnect**: Zero detection of students overstaying their shifts or churning weeks before renewal dates.

StudySpace OS solves these challenges through mathematical shift collision prevention, integer-minor-unit (paise) financial tracking, zero-hardware dynamic QR attendance, end-of-day double-entry cash drawer closing, and strict multi-tenant data isolation.

---

### 1.2 Three-Stage Architectural Evolution Roadmap

To balance rapid market delivery with architectural integrity, development follows a staged evolution:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   STAGE 1: CURRENT STABLE BASELINE                     │
│  - Next.js 16 (App Router) + React 19 + Tailwind CSS v4               │
│  - Interactive 2-Floor Visual Seat Map & 5-Step Admissions Wizard      │
│  - Client State Context syncing with atomic JSON file persistence     │
│  - 104 Passing Vitest Automated Tests across 9 test suites             │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   STAGE 2: MODULAR SERVER DOMAIN ENGINE                │
│  - Granular Server Route Handlers (/api/admissions, /api/attendance...)│
│  - Server-Side Shift Collision Prevention Engine (Transactional Lock)  │
│  - Integer Minor Units (Paise) Financial Ledger & Sequential Receipts  │
│  - Real-Time Overstay Engine, Dynamic QR Validation & CSV Exports      │
│  - Dual-Storage Adapter maintaining backward compatibility             │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   STAGE 3: ENTERPRISE MULTI-TENANCY                    │
│  - PostgreSQL Database powered by Prisma ORM                           │
│  - Multi-Tenant Row-Level Security Middleware (tenantId isolation)     │
│  - Role-Based Access Control (Platform Admin, Library Owner, Staff)    │
│  - Immutable AuditLog Engine tracking all sensitive mutations          │
│  - Seamless JSON-to-PostgreSQL Data Migration Pipeline                 │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 1.3 High-Level Target System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                       STUDYSPACE OS CLIENT (WEB/PWA)                   │
│   Next.js 16 (React 19) · Tailwind CSS v4 · Lucide Icons · QR Terminal │
│   ┌────────────────────┐ ┌───────────────────┐ ┌─────────────────────┐ │
│   │ Visual Seat Map    │ │ Admissions Wizard │ │ Attendance Terminal │ │
│   │ (Shift-Aware Grid) │ │ (5-Step KYC/Plan) │ │ (Rotating QR/Search)│ │
│   └────────────────────┘ └───────────────────┘ └─────────────────────┘ │
│   ┌────────────────────┐ ┌───────────────────┐ ┌─────────────────────┐ │
│   │ Payments & Dues    │ │ Cash Drawer Close │ │ Student Dossier     │ │
│   │ (Ledger & Receipts)│ │ (Variance Audit)  │ │ (360° View/Heatmap) │ │
│   └────────────────────┘ └───────────────────┘ └─────────────────────┘ │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │ HTTPS / REST JSON (Granular Endpoints)
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   NEXT.JS 16 SERVER ROUTE HANDLERS                     │
│  /api/admissions  /api/seats/*  /api/attendance/*  /api/payments/*     │
│  /api/daily-closing  /api/reports/export/*  /api/auth/*  /api/audit    │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                   DOMAIN ENGINE & VALIDATION LAYER                 │ │
│  │  - Shift Collision Engine (Atomic Time-Slot Overlap Intersect)   │ │
│  │  - Integer Minor Unit (Paise) Accounting & Sequential Receipts    │ │
│  │  - Shift Overstay Calculator & Rotating QR HMAC Verifier          │ │
│  │  - Tenant Isolation Middleware & Session RBAC Guard               │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────┬─────────────────────────────────────┘
                                   │
                                   ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   STORAGE & PERSISTENCE ADAPTER LAYER                  │
│                      src/lib/storage/adapter.ts                        │
│         ┌──────────────────────────────┬─────────────────────────────┐ │
│         │                              │                             │ │
│         ▼                              ▼                             ▼ │
│  ┌─────────────────────────┐   ┌────────────────────────┐   ┌────────┴─┐
│  │ Local JSON Storage      │   │ Prisma ORM Client      │   │ Streaming│
│  │ (data/studyspace-db.json│   │ (@prisma/client)       │   │ CSV      │
│  │ Atomic fs rename mutex) │   │ Multi-tenant queries   │   │ Engine   │
│  └─────────────────────────┘   └───────────┬────────────┘   └──────────┘
└────────────────────────────────────────────┼───────────────────────────┘
                                             │ SQL
                                             ▼
                                 ┌────────────────────────┐
                                 │ PostgreSQL 16 (Docker) │
                                 │ Relational Multi-Tenant│
                                 └────────────────────────┘
```

---

## 2. Current Baseline & Preserved Assets

A fundamental guiding principle of this Master Plan is: **Do NOT rebuild working assets.** The existing codebase possesses a mature, highly responsive presentation layer and a battle-tested test suite.

### 2.1 Working Frontend & UI Assets
The following user interface workflows and components are 100% operational, fully responsive, and preserved without rewrites:
1. **Interactive Visual Seat Map (`src/app/seats/page.tsx`, `src/components/seats/`)**:
   - Two-floor layout (Floor 1 & Floor 2, 80 seats total).
   - Real-time zone visual separation: Silent Study Cabins, Open Reading Hall, Discussion Pods, Cubicles.
   - Shift-aware filtering (Morning, Afternoon, Evening, Night Owl, Full Day).
   - Seat detail side-drawer, seat reassignment modal, and maintenance toggle modal.
2. **5-Step Admissions Wizard (`src/app/admissions/new/page.tsx`, `src/components/admissions/`)**:
   - Step 1: Student Information & KYC (Full Name, Phone, Email, Aadhaar, Emergency Contact).
   - Step 2: Membership Plan Selection (Monthly, Quarterly, Half-Yearly, Annual) and Shift Configuration.
   - Step 3: Interactive Visual Seat Allocation directly on the floor grid.
   - Step 4: Commercial Calculation (Base fee, refundable security deposit, initial payment, balance due).
   - Step 5: Confirmation review and receipt generation.
3. **Attendance Terminal Interface (`src/app/attendance/page.tsx`, `src/components/attendance/`)**:
   - Debounced universal search across student name, mobile number, student code, and seat ID.
   - 1-click Check-In and Check-Out punch action.
   - Real-time occupancy metrics (Current Occupants, Daily Visits, Overstay Count).
4. **Payments Ledger & Cash Drawer Screen (`src/app/payments/page.tsx`, `src/components/payments/`)**:
   - Searchable, filterable transaction ledger (CASH, UPI, CARD, BANK_TRANSFER).
   - Printable receipt modal (`APX-2026-XXX`) with fee breakdown.
   - Outstanding dues collection queue with inline clearance modal.
   - End-of-day cash drawer closing modal with physical note denomination inputs.
5. **Student Directory & 360° Dossier (`src/app/students/page.tsx`, `src/components/students/`)**:
   - Tabular student registry with status filter chips (ACTIVE, EXPIRING, OVERDUE, INACTIVE).
   - 4-tab profile drawer: Overview & KYC, Active & Past Memberships, Financial Ledger, and 30-Day Attendance Heatmap.

---

### 2.2 Preserved State & Persistence Foundation
- **Atomic JSON Storage (`src/lib/db.ts`)**: Thread-safe write engine utilizing unique UUID temporary files and atomic `fs.rename` operations guarded by a promise mutex (`withMutex`).
- **Pristine Seed Hydration (`src/lib/mock-data.ts`)**: Rich default records for 80 seats, 10 realistic students, active memberships, payments, attendance logs, and closing records.

---

### 2.3 The 104-Test Verification Baseline
The existing test suite executes with exit code 0 across 9 test files:

| Test File | Scope | Test Count | Baseline Status |
|---|---|:---:|:---:|
| `tests/persistence/storage.test.ts` | Atomic disk writes, cache hydration, reset | 10 | PASS |
| `tests/persistence/stress.test.ts` | High-frequency concurrent atomic writes | 8 | PASS |
| `tests/seats/seats.test.ts` | Floor filtering, status transitions, reassignment | 16 | PASS |
| `tests/admissions/admissions.test.ts` | 5-step wizard validation, plan calculations | 19 | PASS |
| `tests/admissions/challenger_stress.test.ts` | Edge cases, invalid inputs, boundary checks | 15 | PASS |
| `tests/attendance/attendance.test.ts` | Punch actions, search filtering, session tracking | 10 | PASS |
| `tests/payments/payments.test.ts` | Ledger filtering, dues calculation, cash closing | 10 | PASS |
| `tests/students/students.test.ts` | Search, status filtering, 360° profile drawer | 10 | PASS |
| `tests/e2e/e2e_scenarios.test.ts` | Multi-step cross-workflow lifecycle integration | 6 | PASS |
| **TOTAL** | **Full Regression Safety Net** | **104** | **100% PASS** |

---

### 2.4 Non-Regression Guarantees
- Every pull request and sprint deliverable must execute `pnpm test` and maintain a **100% pass rate** on these 104 baseline tests.
- When monetary fields transition to integer minor units (paise), test assertions will be updated to test paise math while keeping all existing assertions intact.

---

## 3. Gap-to-Sprint Implementation Matrix

### 3.1 Traceability: Modules A through G to Sprints 1–4

The following matrix maps every deficiency identified during the Business Research audit (`docs/BUSINESS_RESEARCH.md`) directly to a planned sprint, sprint epic, owning team member, and exit acceptance criterion:

| Module & Requirement | Identified Gap from Current State | Target Sprint | Sprint Epic | Owner | Exit Acceptance Criterion |
|---|---|:---:|---|:---:|---|
| **Module A: Admissions** | Client-side random student ID (`Math.random()`); no server-side phone/Aadhaar duplicate prevention. | **Sprint 1** | Epic 1.3 | Person 3 | Server rejects duplicate active phone number with HTTP 409; student codes generated sequentially (`APX-1001`+). |
| **Module B: Seat & Shift** | Seat conflict check is client-only (`seatView.status === 'AVAILABLE'`); concurrent admissions cause double-booking. | **Sprint 1** | Epic 1.1 | Person 3 | Server-side atomic shift collision validation rejects overlapping shift bookings with HTTP 409 Conflict. |
| **Module C: Memberships** | No formal membership lifecycle state machine (`DRAFT` → `ACTIVE` → `EXPIRED`/`PAUSED`); past memberships untyped. | **Sprint 1** | Epic 1.3 | Person 3 | Dedicated `Membership` entity with status enum and extension-from-expiry logic verified via server tests. |
| **Module D: Financial Precision** | Money stored as floats (`1200`), violating paise integer mandate; random receipt numbers; no refund tracking. | **Sprint 1** | Epic 1.2 & 1.4 | Person 4 | All financial fields stored as integer paise (`feePaise: 120000`); sequential receipts (`APX-2026-0001`); refund ledger. |
| **Module E: Attendance Overstay** | `isOverstaying` hardcoded `false`; no shift overstay calculation or alert banner on terminal. | **Sprint 2** | Epic 2.1 | Person 3 | Terminal calculates $\Delta t = \text{Now} - \text{ShiftEnd}$; flags students overstaying >15m with amber badge. |
| **Module E: QR Validation** | QR code button in UI is a mock placeholder; no scan decoding or rotating anti-spoofing token. | **Sprint 2** | Epic 2.2 | Person 2 & 3 | Dynamic rotating QR refreshed every 15s with HMAC-SHA256 token; server endpoint validates scan within time window. |
| **Module D: Cash Closing** | Cash drawer closing variance is not permanently audited with immutable justification records. | **Sprint 2** | Epic 2.3 | Person 4 | `DailyClosing` record stores counted cash, system cash, variance in paise, and mandatory reason when variance $\ne 0$. |
| **Module F: CSV Reports** | Zero CSV/Excel export functionality; owners cannot download payment ledgers or student registries. | **Sprint 2** | Epic 2.4 | Person 3 | Server streaming endpoints `/api/reports/*/export` return RFC 4180 compliant CSV downloads with proper headers. |
| **Module D/C: WhatsApp Alerts** | No WhatsApp integration; reminders and receipts must be manually communicated. | **Sprint 2** | Epic 2.5 | Person 2 | One-click `https://wa.me/` link generation with templated receipts, dues recovery notices, and expiry alerts. |
| **Multi-Tenancy** | Single-tenant flat file `data/studyspace-db.json`; no `tenantId` encapsulation. | **Sprint 3** | Epic 3.1 & 3.2 | Person 4 | Prisma schema with PostgreSQL; all tables scoped by `tenantId`; middleware enforces zero cross-tenant leakage. |
| **Module G: Auth & RBAC** | No authentication; no staff user entities; no role gating (`OWNER`, `MANAGER`, `OPERATOR`). | **Sprint 3** | Epic 3.3 | Person 3 & 4 | Session-based authentication with role-based route guards; operators restricted from financial overrides. |
| **Module G: Audit Logging** | No audit log for sensitive operations (seat reassignment, fee waiver, cash closing override). | **Sprint 3** | Epic 3.4 | Person 4 | Append-only `AuditLog` table capturing actor, action, timestamp, entity ID, and before/after JSON diffs. |
| **Data Migration** | Risk of breaking existing tests or losing data when moving from JSON to PostgreSQL. | **Sprint 3** | Epic 3.5 | Person 4 | Automated migration script `scripts/migrate-json-to-pg.ts` hydrates PostgreSQL from JSON with checksum validation. |
| **Launch Verification** | Lack of high-concurrency stress testing, multi-terminal race condition tests, and production runbooks. | **Sprint 4** | Epic 4.1–4.3 | Person 5 | Full 5-tier test execution; zero race condition failures under 50 concurrent simulated requests; launch runbook. |

---

### 3.2 Feature Categorization & Priority Tagging (P0, P1, P2)

- **P0 (Essential for Launch — Non-Negotiable)**:
  - Server-side shift collision prevention engine.
  - Integer minor units (paise) financial ledger.
  - Granular REST route handlers (`/api/admissions`, `/api/attendance/*`, `/api/payments/*`).
  - Sequential unique receipt generator & refund lifecycle.
  - Real-time shift overstay detection engine.
  - End-of-day double-entry cash drawer closing with variance logging.
  - Server-side CSV report export engine.
  - Multi-tenant data model (Prisma/PostgreSQL) with row-level isolation.
- **P1 (High-Impact Operational Wins — Launch Differentiators)**:
  - Dynamic rotating QR code attendance terminal (HMAC-SHA256).
  - One-click WhatsApp notification & receipt deep-links (`https://wa.me/`).
  - Immutable audit logging for sensitive administrative actions.
  - 30-day attendance consistency heatmap and predictive churn flag.
- **P2 (Post-MVP Enhancements)**:
  - Multi-branch consolidated owner analytics.
  - Local biometric machine bridge daemon (eSSL/Realtime optical scanner TCP listener).
  - Student self-service Progressive Web App (PWA) with direct UPI payment gateway.

---

## 4. Sprint-by-Sprint Execution Roadmap

---

### 4.1 Sprint 1: Core Domain Engine & Financial Precision (P0)

**Duration:** 1 Sprint Cycle  
**Primary Objective:** Decouple application logic from browser client state, establish server-side shift collision prevention, enforce integer minor units (paise) across all financial calculations, introduce granular REST APIs, and implement sequential receipts and refund tracking.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        SPRINT 1 ARCHITECTURE FLOW                      │
│                                                                        │
│   Admissions UI ───> POST /api/admissions ───> Shift Collision Engine  │
│                                                    │ (Atomic Check)    │
│                                                    ▼                   │
│   Payment Form  ───> POST /api/payments   ───> Paise Ledger &          │
│                                                Sequential Receipt Gen  │
│                                                    │                   │
│                                                    ▼                   │
│   Seat Action   ───> POST /api/seats/*    ───> Storage Adapter         │
│                                                (data/studyspace-db.json│
└────────────────────────────────────────────────────────────────────────┘
```

#### Epic 1.1: Server-Side Shift Collision Engine
- **Problem**: When two operators admit students or reassign seats concurrently, client-side checks fail, leading to two students booked on the same chair during overlapping hours.
- **Domain Mathematical Model**:
  A physical seat $S$ has a schedule of active memberships $M_1, M_2, \dots, M_k$. A proposed membership $M_{\text{new}}$ with shift $H_{\text{new}}$ and date range $[D_{\text{start}}, D_{\text{end}}]$ is valid if and only if:
  $$\forall M_i \in \text{ActiveMemberships}(S): \Big([D_{\text{start}}, D_{\text{end}}] \cap [M_i.\text{start}, M_i.\text{end}] \neq \emptyset\Big) \implies \text{Overlap}(H_{\text{new}}, M_i.\text{shift}) = \text{False}$$
- **Shift Overlap Truth Table**:
  | Shift A | Shift B | Overlaps? | Conflict Action |
  |---|---|:---:|---|
  | Full Day (06:00–23:00) | ANY Shift (Morn, Aftn, Eve, Night) | **TRUE** | Reject with HTTP 409 Conflict |
  | Morning (06:00–14:00) | Morning (06:00–14:00) | **TRUE** | Reject with HTTP 409 Conflict |
  | Morning (06:00–14:00) | Afternoon (14:00–22:00) | **FALSE** | Allow allocation (Disjoint) |
  | Morning (06:00–14:00) | Night Owl (22:00–06:00) | **FALSE** | Allow allocation (Disjoint) |
  | Afternoon (14:00–22:00) | Night Owl (22:00–06:00) | **FALSE** | Allow allocation (Disjoint) |
  | Afternoon (14:00–22:00) | Afternoon (14:00–22:00) | **TRUE** | Reject with HTTP 409 Conflict |
- **Implementation Touchpoints**:
  - `src/lib/domain/shift-collision.ts`: Pure collision engine implementing shift window intersection algorithms.
  - `src/app/api/admissions/route.ts`: Evaluates `validateSeatShiftAvailability(seatId, shiftId, startDate, endDate)` inside the write mutex before committing student admission.
  - `src/app/api/seats/reassign/route.ts`: Server-side validation before moving a student to a target seat.

#### Epic 1.2: Integer Minor Units (Paise) Financial Data Model & Utilities
- **Problem**: Storing money as floating-point numbers (`fee: 1200`) introduces IEEE 754 precision errors and violates accounting requirements.
- **Specification**:
  - All currency storage fields are strictly renamed and typed as integers representing **paise** (1 INR = 100 paise).
  - ₹1,200.00 is stored as `120000`.
  - ₹200.00 deposit is stored as `20000`.
  - Conversion helper functions in `src/lib/money.ts`:
    ```typescript
    export function rupeesToPaise(rupees: number): number {
      return Math.round(rupees * 100);
    }
    export function paiseToRupees(paise: number): number {
      return paise / 100;
    }
    export function formatPaise(paise: number): string {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
      }).format(paise / 100);
    }
    ```
- **Schema Updates in `src/types/index.ts`**:
  - `MembershipPlan`: `basePricePaise: number`
  - `ActiveMembership`: `feePaise: number`, `paidAmountPaise: number`, `balanceDuePaise: number`
  - `PaymentTransaction`: `amountPaise: number`, `balanceRemainingPaise: number`
  - `DailyClosing`: `systemCashPaise: number`, `countedCashPaise: number`, `variancePaise: number`
  - `AdmissionFormData`: `feePaise: number`, `depositPaise: number`, `paidAmountPaise: number`

#### Epic 1.3: Granular Server-Side REST Route Handlers
Replace monolithic `/api/data` payload dumps with modular REST route handlers:
1. `POST /api/admissions`:
   - Validates student KYC, phone uniqueness, and executes atomic shift collision check.
   - Generates sequential student code (e.g., `APX-1042`).
   - Creates `Student`, `Membership`, locks `Seat` status to `OCCUPIED`, creates initial `PaymentTransaction` and sequential receipt.
2. `POST /api/attendance/check-in`:
   - Validates student membership status (rejects `EXPIRED` or `CANCELLED`).
   - Checks for duplicate active sessions (prevents double check-in without check-out).
   - Creates `AttendanceRecord` and updates `ActiveSession`.
3. `POST /api/attendance/check-out`:
   - Closes active session, computes elapsed session duration in minutes, and logs check-out timestamp.
4. `POST /api/payments`:
   - Records dues payments or plan renewals.
   - Updates student `balanceDuePaise` and generates sequential receipt.
5. `POST /api/seats/reassign`:
   - Validates destination seat availability for student's current shift.
   - Atomically releases source seat to `AVAILABLE` and marks destination seat `OCCUPIED`.
6. `POST /api/seats/maintenance`:
   - Toggles seat status to `BLOCKED` with mandatory `blockedReason`.

#### Epic 1.4: Sequential Unique Receipt Sequence & Refund Lifecycle
- **Receipt Sequence Engine (`src/lib/domain/receipt-sequence.ts`)**:
  - Atomic counter per tenant/year: `APX-${YYYY}-${seq.toString().padStart(4, '0')}` (e.g., `APX-2026-0001`).
  - No random math (`Math.random()`); sequential guarantee stored in database metadata.
- **Deposit Refund Lifecycle**:
  - Security deposits are tracked as liabilities in `Student.depositPaise`.
  - New endpoint: `POST /api/payments/refund`:
    - Validates student vacating status.
    - Records negative payment transaction or `REFUND` type linked to `originalPaymentId`.
    - Releases seat to `AVAILABLE` and marks student membership `COMPLETED`.

#### Epic 1.5: Frontend State Context Refactoring
- Refactor `src/context/StudySpaceContext.tsx`:
  - Replace full-state `fetch('/api/data', { body: JSON.stringify(payload) })` with targeted calls to granular endpoints (`/api/admissions`, `/api/attendance/check-in`, `/api/payments`).
  - Implement optimistic UI updates with automatic rollback if server returns HTTP 4xx/5xx.
  - Expose helper utilities (`formatPaise`) to all child views.

#### Sprint 1 Acceptance Test Suite
- Unit tests: Shift collision matrix covering all 25 shift-pair combinations (`tests/domain/shift-collision.test.ts`).
- Unit tests: Paise math rounding and formatting (`tests/domain/money.test.ts`).
- Integration tests: Concurrency test attempting simultaneous admissions on the same desk (`tests/api/admissions-concurrency.test.ts`).
- Regression gate: All 104 baseline tests passing with updated paise types.

---

### 4.2 Sprint 2: Operations Hardening, QR & Reporting (P0/P1)

**Duration:** 1 Sprint Cycle  
**Primary Objective:** Eliminate front-desk friction by deploying the real-time shift overstay detection engine, dynamic rotating QR attendance verification, double-entry cash drawer closing with variance auditing, server-side streaming CSV report exports, and zero-cost WhatsApp deep-links.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        SPRINT 2 OPERATIONS FLOW                        │
│                                                                        │
│   Tablet Terminal ───> Generates Dynamic QR (HMAC-SHA256, 15s rotate)  │
│   Student Phone   ───> Scans QR ───> POST /api/attendance/qr-scan      │
│                                                                        │
│   Front Desk      ───> Terminal computes Overstay (Now - ShiftEnd)     │
│                   ───> Visual Amber Alerts on Overstaying Seats        │
│                                                                        │
│   End of Day      ───> POST /api/daily-closing (Denominations+Variance)│
│   Reports Menu    ───> GET /api/reports/*/export (Streaming CSV)       │
│   Student Action  ───> https://wa.me/ Direct WhatsApp Deep-Links       │
└────────────────────────────────────────────────────────────────────────┘
```

#### Epic 2.1: Real-Time Shift Overstay Engine & Visual Alerts
- **Problem**: Morning students stay into the afternoon shift, causing incoming afternoon students to find occupied desks.
- **Calculation Algorithm**:
  For every active session in `activeSessions`:
  $$\text{ScheduledEnd} = \text{SessionDate} + \text{Shift.endTime}$$
  $$\Delta t_{\text{overstay}} = \text{CurrentServerTime} - \text{ScheduledEnd}$$
  - If $\Delta t_{\text{overstay}} \le 0$: Status is `ON_TIME`.
  - If $0 < \Delta t_{\text{overstay}} \le 15\text{ min}$: Status is `GRACE_PERIOD`.
  - If $\Delta t_{\text{overstay}} > 15\text{ min}$: Status is `OVERSTAY` (trigger amber badge).
  - If $\Delta t_{\text{overstay}} > 45\text{ min}$: Status is `CRITICAL_OVERSTAY` (trigger red urgent notification banner).
- **Implementation Touchpoints**:
  - `src/lib/domain/overstay.ts`: Domain logic for time delta calculation across midnight-crossing shifts.
  - `src/components/attendance/AttendanceTerminal.tsx`: Visual cards display pulsing amber badge with exact elapsed overstay minutes (e.g., `+34m OVERSTAY`).
  - Terminal filter chip: **"Overstaying (N)"** to isolate violators in 1 click.

#### Epic 2.2: Dynamic Rotating QR Attendance Engine
- **Specification**:
  - Front-desk terminal displays a large, clear QR code for walk-in scanning.
  - To prevent students from photographing the QR code and sharing it via WhatsApp for buddy punching, the QR token rotates every **15 seconds**.
  - **Cryptographic Token Construction**:
    $$\text{Payload} = \text{tenantId} + ":" + \text{Math.floor}(\text{UnixTime} / 15)$$
    $$\text{Signature} = \text{HMAC-SHA256}(\text{Payload}, \text{SECRET\_KEY})$$
    $$\text{QR Token} = \text{Payload} + ":" + \text{Signature}$$
  - **Verification Endpoint (`POST /api/attendance/qr-scan`)**:
    - Accepts student authentication and scanned QR token.
    - Validates signature against current time window or immediate prior 15s window (to accommodate scan latency).
    - Checks active membership validity and records punch.

#### Epic 2.3: End-of-Day Cash Drawer Closing with Double-Entry Variance Auditing
- **Workflow**:
  1. Front-desk operator opens the Daily Closing screen at shift end.
  2. System computes expected cash:
     $$\text{System Cash} = \sum \text{Cash Admissions} + \sum \text{Cash Dues Payments} - \sum \text{Cash Refunds}$$
  3. Operator inputs physical cash note counts:
     - ₹500 × count
     - ₹200 × count
     - ₹100 × count
     - ₹50 × count
     - ₹20 × count
     - ₹10 × count
  4. Interface automatically computes `Counted Cash` and `Variance`:
     $$\text{Variance} = \text{Counted Cash} - \text{System Cash}$$
  5. **Audit Enforcement**: If $\text{Variance} \ne 0$, the `reason` field is strictly required (minimum 10 characters explaining discrepancy).
  6. Submits to `POST /api/daily-closing`. Commits immutable record with operator ID, timestamp, and denomination breakdown.

#### Epic 2.4: Server-Side Streaming CSV Export Engine
- **Problem**: Owners require offline access to accounting records, accountant audits, and local police verification student logs.
- **Specification**:
  - RFC 4180 compliant CSV generator handling quotes, commas, and newlines.
  - Streaming HTTP response with headers:
    - `Content-Type: text/csv; charset=utf-8`
    - `Content-Disposition: attachment; filename="studyspace-[report]-[date].csv"`
  - Three dedicated endpoints:
    1. `GET /api/reports/payments/export`: Date range, receipt number, student name, phone, amount in rupees, method, reference UTR, dues balance.
    2. `GET /api/reports/attendance/export`: Date range, student code, name, seat, shift, check-in time, check-out time, duration minutes, overstay flag.
    3. `GET /api/reports/students/export`: Student registry with Aadhaar/KYC status, joined date, active plan, seat code, emergency contact, dues pending.
  - Export buttons integrated directly into UI pages (`PaymentsTable.tsx`, `AttendanceTerminal.tsx`, `StudentRegistry.tsx`).

#### Epic 2.5: WhatsApp Deep-Link Automation (`https://wa.me/`)
- **Zero-Cost Integration**:
  - Native browser deep-links triggering WhatsApp Web (desktop) or WhatsApp App (mobile) without requiring paid API gateway keys.
  - Dynamic encoded URL generator in `src/lib/whatsapp.ts`:
    1. **Digital Receipt Message**:
       ```
       Namaste Rahul! 🙏
       Thank you for your payment at Apex Study Library.
       Receipt: APX-2026-0042
       Seat: S-014 (Floor 1) | Shift: Morning (06:00 AM - 02:00 PM)
       Amount Paid: ₹1,200 | Balance Due: ₹0
       Valid Until: 15-Dec-2026
       Wi-Fi: Apex_HighSpeed / Pass: studyhard2026
       ```
    2. **Dues Recovery Reminder**:
       ```
       Namaste Priya! Reminder from Apex Study Library.
       Your Morning Shift membership expires in 3 days (12-Nov-2026).
       To reserve Desk S-022 and avoid seat release, kindly renew your pass.
       UPI Payment: apexlibrary@upi
       ```
    3. **Shift Overstay Alert (to Student)**:
       ```
       Dear Student, your scheduled Morning Shift ended at 02:00 PM.
       The next student has arrived for Desk S-014. Kindly clear the desk. Thank you!
       ```

#### Sprint 2 Acceptance Test Suite
- Overstay calculation tests covering on-time, grace period, and midnight rollover (`tests/domain/overstay.test.ts`).
- QR token generation, HMAC verification, and window expiration tests (`tests/domain/qr-token.test.ts`).
- Daily closing variance assertions with denomination math (`tests/api/daily-closing.test.ts`).
- CSV export formatting and HTTP stream header verification (`tests/api/csv-export.test.ts`).

---

### 4.3 Sprint 3: Multi-Tenancy, PostgreSQL/Prisma & Security (P0 Scale)

**Duration:** 1 Sprint Cycle  
**Primary Objective:** Transition from single-tenant flat-file JSON storage to a production-ready PostgreSQL relational database managed by Prisma ORM, enforce row-level tenant isolation, deploy role-based access control (RBAC), implement immutable audit logging, and execute automated data migration.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        SPRINT 3 MULTI-TENANCY FLOW                     │
│                                                                        │
│   Request ───> Next.js Auth Session ───> TenantContextMiddleware       │
│                                                │ Extracts tenantId     │
│                                                ▼                       │
│                Prisma Client Extension ───> Enforces tenantId on       │
│                                             every query automatically  │
│                                                │                       │
│                                                ▼                       │
│                PostgreSQL 16 Database  ───> Tables: Tenant, User,      │
│                                             Seat, Student, Membership, │
│                                             Payment, Attendance,       │
│                                             DailyClosing, AuditLog     │
│                                                ▲                       │
│   Migration Script ────────────────────────────┘                       │
│   (Hydrates PostgreSQL from studyspace-db.json)                        │
└────────────────────────────────────────────────────────────────────────┘
```

#### Epic 3.1: Complete Prisma Relational Schema
Deploy the production-grade schema in `prisma/schema.prisma`:
- **Enums**:
  - `Role`: `PLATFORM_ADMIN`, `LIBRARY_OWNER`, `LIBRARY_MANAGER`, `FRONT_DESK_OPERATOR`
  - `SeatStatus`: `AVAILABLE`, `OCCUPIED`, `EXPIRING`, `BLOCKED`
  - `ShiftCode`: `MORN`, `AFTN`, `EVEN`, `NIGHT`, `FULL`
  - `PaymentMethod`: `CASH`, `UPI`, `CARD`, `BANK_TRANSFER`
  - `AttendanceType`: `CHECK_IN`, `CHECK_OUT`
- **Relational Models**:
  - `Tenant`: Multi-tenant root (name, slug, address, phone, receiptPrefix, activeSubscription).
  - `User`: Staff member accounts with bcrypt-hashed passwords and assigned `Role`.
  - `Seat`: Floor, seatCode, type (`DEDICATED`/`FLEXIBLE`), status, unique per `[tenantId, seatCode]`.
  - `Shift`: Shift configuration with start/end times and midnight flag.
  - `Plan`: Membership tenure plans (durationDays, basePricePaise).
  - `Student`: KYC documents, studentCode, contact details, active flag, unique per `[tenantId, studentCode]`.
  - `Membership`: Linking student, seat, shift, start/end dates, feePaise, depositPaise, paidPaise, balancePaise, status.
  - `Payment`: Financial transaction ledger, receiptNo (unique per `[tenantId, receiptNo]`), amountPaise, method, refund flag.
  - `Attendance`: Check-in/out records with timestamps and session durations.
  - `DailyClosing`: End-of-day drawer closing, denomination JSON, variancePaise, justification reason.
  - `AuditLog`: Immutable change history capturing actor, action, before/after diffs.

#### Epic 3.2: Row-Level Tenant Isolation Middleware
- **Security Rule**: No query may ever execute without an explicit `tenantId` filter. Cross-tenant data leakage is a critical security vulnerability.
- **Prisma Client Extension (`src/lib/db/prisma-tenant.ts`)**:
  Utilize Prisma Client Extensions (`prisma.$extends`) to automatically inject `tenantId` into every `findMany`, `findFirst`, `create`, `update`, and `delete` operation:
  ```typescript
  export function createTenantPrismaClient(tenantId: string) {
    return prisma.$extends({
      query: {
        $allModels: {
          async findMany({ args, query }) {
            args.where = { ...args.where, tenantId };
            return query(args);
          },
          async create({ args, query }) {
            args.data = { ...args.data, tenantId };
            return query(args);
          },
        },
      },
    });
  }
  ```

#### Epic 3.3: Authentication & Role-Based Access Control (RBAC)
- **Role Hierarchy & Permissions**:
  | Role | Seat Allocations | Admissions & Check-in | Collect Payments | View Daily Cash Total | Override Dues / Waivers | Modify Shift Tariffs & Settings |
  |---|:---:|:---:|:---:|:---:|:---:|:---:|
  | **PLATFORM_ADMIN** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (All Tenants) |
  | **LIBRARY_OWNER** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ (Own Tenant) |
  | **LIBRARY_MANAGER**| ✅ | ✅ | ✅ | ✅ | ⚠️ Approval required | ❌ Read Only |
  | **FRONT_DESK_OPERATOR**| ✅ | ✅ | ✅ | ❌ Blind Closing only | ❌ Forbidden | ❌ Forbidden |
- **Session Handling**:
  - Secure HTTP-only JWT cookies containing `userId`, `tenantId`, and `role`.
  - Route middleware `src/middleware.ts` guarding `/api/settings/*`, `/api/audit/*`, and sensitive financial overrides.

#### Epic 3.4: Immutable `AuditLog` Engine
- Any sensitive operational mutation must write an append-only entry to `AuditLog`:
  - Actions logged: `SEAT_REASSIGNED`, `SEAT_BLOCKED`, `PAYMENT_RECORDED`, `REFUND_ISSUED`, `DUE_WAIVED`, `DAILY_CLOSING_COMMITTED`, `STUDENT_DEACTIVATED`.
  - Fields recorded: `id`, `tenantId`, `userId`, `action`, `entityName`, `entityId`, `beforeState` (JSON), `afterState` (JSON), `ipAddress`, `timestamp`.

#### Epic 3.5: JSON-to-PostgreSQL Data Migration Pipeline
- Script: `scripts/migrate-json-to-pg.ts`:
  1. Reads `data/studyspace-db.json`.
  2. Creates default tenant ("Apex Study Library").
  3. Transforms float currency fields to integer paise (`rupeesToPaise`).
  4. Upserts shifts, plans, seats, students, active memberships, payments, attendance records, and daily closings.
  5. Computes verification checksums (count of rows, total paise collected, total active sessions) and verifies exact parity between JSON and PostgreSQL.

#### Sprint 3 Acceptance Test Suite
- Tenant isolation penetration tests: Attempting cross-tenant record retrieval via spoofed IDs (`tests/security/tenant-isolation.test.ts`).
- RBAC permissions tests: Operator attempting dues waiver or tariff adjustment (`tests/security/rbac.test.ts`).
- Migration validation test: Ensuring 100% data parity and checksum matches post-migration (`tests/migration/data-parity.test.ts`).

---

### 4.4 Sprint 4: Enterprise Hardening, E2E Verification & Launch Readiness

**Duration:** 1 Sprint Cycle  
**Primary Objective:** Conduct comprehensive 5-tier test suite execution, perform multi-terminal concurrency stress testing, verify zero race condition failures, harden security headers, and deliver the production deployment runbook.

#### Epic 4.1: Comprehensive 5-Tier Test Suite Execution
- **Tier 1: Domain Unit Tests** (paise math, shift collision matrix, overstay calculations, receipt sequence).
- **Tier 2: Persistence & Storage Tests** (Prisma client queries, tenant isolation middleware, JSON fallback engine).
- **Tier 3: Route Handler Integration Tests** (HTTP status codes, payload validation, error responses for `/api/*`).
- **Tier 4: Cross-Workflow E2E Scenarios** (Walk-in inquiry → 5-step admission → seat lock → receipt issuance → terminal check-in → overstay detection → terminal check-out → daily drawer closing).
- **Tier 5: Adversarial Stress & Chaos Tests** (White-box boundary tests, corrupted inputs, rapid-fire simultaneous punches).

#### Epic 4.2: High-Concurrency & Race Condition Verification
- Simulate 50 concurrent simulated client requests targeting a single available seat across competing shifts.
- Assert that exactly **one** request receives HTTP 200/201 and all remaining 49 requests receive HTTP 409 Conflict with zero database corruption.
- Simulate 100 concurrent attendance punch requests to verify lock contention behavior and response latency (<150ms p95).

#### Epic 4.3: Production Deployment Configuration & Operations Runbook
- `Dockerfile` optimized for Next.js standalone production build.
- Environment configuration matrix (`.env.production` documentation).
- Automated database migration strategy (`npx prisma migrate deploy`).
- Backup and disaster recovery runbook (daily PostgreSQL dump to secure object storage).
- Health check endpoints: `GET /api/health` returning database connectivity and memory metrics.

---

## 5. Team Ownership & Workstream Matrix

### 5.1 The 5-Person Specialist Organization

To achieve peak velocity and eliminate responsibility overlap, execution is structured around the user-approved 5-person specialist team:

```
                           PROJECT LEAD (Person 1)
                      Roadmap, Review, Quality Gates
                                    │
       ┌────────────────────────────┼────────────────────────────┐
       ▼                            ▼                            ▼
UI/UX & FRONTEND            BACKEND & LOGIC             DATABASE & FINANCE
   (Person 2)                 (Person 3)                    (Person 4)
Next.js 16, Tailwind,       APIs, Validation,           PostgreSQL, Prisma,
Seat Maps, QR Display       Collision Guard, Export     Paise Math, Cash Drawer
       │                            │                            │
       └────────────────────────────┼────────────────────────────┘
                                    ▼
                             QA & INTEGRATION
                                (Person 5)
                     Vitest, E2E Scenarios, Hardening
```

---

### 5.2 Workstream Boundaries & File Touchpoint Ownership

| Team Role | Core Responsibilities | Primary File & Directory Touchpoints | Key Deliverables per Sprint |
|---|---|---|---|
| **Person 1: Project Lead & Product Manager** | Product requirements, sprint backlog, architecture review, acceptance sign-off, risk management. | `docs/*`, `PROJECT.md`, `README.md` | Sprint gate reviews, acceptance sign-offs, stakeholder briefs. |
| **Person 2: UI/UX & Frontend Developer** | Next.js 16 App Router pages, React 19 UI components, Tailwind CSS styling, visual seat map, attendance terminal, receipt modal, WhatsApp triggers. | `src/app/*`, `src/components/*`, `src/context/StudySpaceContext.tsx` | Responsive UI components, overstay visual badges, rotating QR display, printable receipts, WhatsApp link generation. |
| **Person 3: Backend Developer** | Granular REST route handlers, server-side shift collision engine, attendance validation, streaming CSV exports, input schema validation. | `src/app/api/*`, `src/lib/domain/*`, `src/lib/validation/*` | `/api/admissions`, `/api/attendance/*`, `/api/seats/*`, `/api/reports/*/export`, shift overlap validation algorithms. |
| **Person 4: Database & Financial Backend** | PostgreSQL & Prisma schema, tenant isolation middleware, paise money math, sequential receipts, refund ledger, cash drawer variance audit, migration script. | `prisma/*`, `src/lib/db/*`, `src/lib/money.ts`, `scripts/*` | Prisma migrations, tenant extension, paise math refactor, `/api/daily-closing`, `/api/payments/refund`, migration script. |
| **Person 5: QA, Integration & Deployment** | Vitest automated test suites (Tiers 1–5), concurrency assertions, adversarial hardening, Docker deployment, CI/CD pipelines. | `tests/*`, `vitest.config.mts`, `Dockerfile`, `.github/*` | Shift collision test matrix, concurrency stress tests, tenant penetration tests, 100% test pass verification. |

---

### 5.3 Cross-Functional Interface Contracts & PR Protocols
1. **Contract Freeze**: Data transfer contracts (`src/types/index.ts`) must be agreed upon by Person 2, Person 3, and Person 4 before coding starts for any sprint.
2. **Pull Request Protocol**:
   - Every feature branch requires approval from the relevant domain owner and Person 1.
   - Every PR must execute `pnpm test` and pass with 0 failures before merging.
   - No direct pushes to `main`.
3. **Zero-Code Policy for Planning**: No code is created or modified until the Master Plan is signed off.

---

## 6. Data Migration & Backward Compatibility Strategy

### 6.1 Dual-Storage Abstraction Layer
To guarantee that the 104 existing automated tests and current UI workflows never break during the migration to PostgreSQL, the application introduces a unified storage adapter:

```typescript
// src/lib/storage/adapter.ts
export interface StorageAdapter {
  getSeats(tenantId: string): Promise<Seat[]>;
  getStudents(tenantId: string): Promise<Student[]>;
  admitStudent(tenantId: string, data: AdmissionPayload): Promise<AdmissionResult>;
  recordAttendance(tenantId: string, data: AttendancePayload): Promise<AttendanceResult>;
  recordPayment(tenantId: string, data: PaymentPayload): Promise<PaymentResult>;
  closeDailyDrawer(tenantId: string, data: DailyClosingPayload): Promise<DailyClosingResult>;
}
```

- In **Sprint 1 & 2**, `JsonStorageAdapter` fulfills this contract using the atomic `studyspace-db.json` engine.
- In **Sprint 3**, `PrismaStorageAdapter` fulfills this contract using PostgreSQL.
- Switching between engines requires changing only a single environment variable: `STORAGE_DRIVER=postgres` (or `STORAGE_DRIVER=json`).

---

### 6.2 JSON-to-PostgreSQL Data Migration Pipeline
The automated migration script `scripts/migrate-json-to-pg.ts` operates in four strict phases:
1. **Extraction**: Reads `data/studyspace-db.json` and verifies JSON schema validity.
2. **Transformation**:
   - Maps float rupee numbers to integer paise (`Math.round(val * 100)`).
   - Generates UUIDs for entities lacking relational primary keys.
   - Establishes relational foreign key links between Students, Seats, and Memberships.
3. **Loading**:
   - Executes inside a single atomic PostgreSQL transaction (`prisma.$transaction`).
   - Seeds default `Tenant` ("Apex Study Library") and default staff `User`.
   - Inserts 80 Seats, all Students, Active Memberships, Payment records, Attendance logs, and Daily Closings.
4. **Verification**:
   - Computes checksums: total student count, total historical collections in paise, seat occupancy count.
   - Aborts and rolls back the transaction if any mismatch occurs.

---

### 6.3 Verification Checksums & Zero-Downtime Cutover
- Before running the migration in production, an automated snapshot of `data/studyspace-db.json` is archived with a SHA-256 hash.
- Post-migration, a dual-read verification test confirms that `PrismaStorageAdapter` returns identical query outputs as `JsonStorageAdapter`.

---

## 7. Authoritative 20-Point MVP Acceptance Checklist

The following 20 verification gates are derived directly from `ORIGINAL_REQUEST.md` and define the mandatory criteria for final production sign-off:

| # | Acceptance Criterion | Verification Method & Target Test | Status / Gate |
|---|---|---|:---:|
| 1 | **Independent Library Setup** | Library profile configuration (name, address, shift hours, receipt prefix) stored per tenant. | Sprint 3 Gate |
| 2 | **Staff Role Gating** | Distinct roles (`OWNER`, `MANAGER`, `OPERATOR`) enforced via route middleware; operators blocked from financial overrides. | Sprint 3 Gate |
| 3 | **Strict Tenant Isolation** | Zero cross-tenant data traversal; queries for Tenant B using Tenant A session return HTTP 403/404. | Sprint 3 Gate |
| 4 | **Duplicate Student Detection** | Admission engine rejects duplicate active phone number or Aadhaar number with HTTP 409 Conflict. | Sprint 1 Gate |
| 5 | **Server-Side Shift Collision Prevention** | Server-side atomic validation blocks overlapping shift allocations on the same physical chair. | Sprint 1 Gate |
| 6 | **Integer Minor Units (Paise) Precision** | All fees, payments, dues, deposits, and cash counts stored as integer paise; zero floating-point math. | Sprint 1 Gate |
| 7 | **Sequential Unique Receipt Numbers** | Receipt numbers strictly increment per library (`APX-2026-0001`); zero random numbers; duplicate receipts impossible. | Sprint 1 Gate |
| 8 | **Refund & Deposit Tracking** | Security deposits tracked as liabilities; refunds reference original payment ID and release seat. | Sprint 1 Gate |
| 9 | **Renewal Extension Logic** | Renewals extend expiration date from existing end date (not current date) unless membership is already expired. | Sprint 1 Gate |
| 10 | **Universal Attendance Search** | Fast terminal search (<100ms debounce) filters across student name, mobile, student code, and seat ID. | Preserved / Baseline |
| 11 | **Duplicate Punch Prevention** | Server prevents duplicate check-in if student is already in an active open session. | Sprint 1 Gate |
| 12 | **Real-Time Shift Overstay Alerts** | Visual amber badge and overstay duration display when student exceeds shift scheduled end time by >15 min. | Sprint 2 Gate |
| 13 | **Dynamic Rotating QR Attendance** | HMAC-SHA256 rotating QR refreshed every 15s; server validates token within time-drift window. | Sprint 2 Gate |
| 14 | **End-of-Day Cash Drawer Closing** | Physical cash note denomination entry; automated variance calculation against system cash ledger. | Sprint 2 Gate |
| 15 | **Mandatory Variance Justification** | Closing submission strictly rejected if variance $\ne 0$ and justification reason is empty. | Sprint 2 Gate |
| 16 | **Server-Side CSV Report Export** | Streaming RFC 4180 CSV exports for payments, attendance, and student registry with correct headers. | Sprint 2 Gate |
| 17 | **360° Student Profile Dossier** | Comprehensive view combining KYC details, active/past memberships, payment ledger, and 30-day heatmap. | Preserved / Baseline |
| 18 | **Immutable Sensitive Action Audit Log** | Append-only audit trail capturing seat reassignments, dues waivers, refunds, and cash closing overrides. | Sprint 3 Gate |
| 19 | **High-Concurrency Race Condition Safety** | Under 50 simultaneous competing admission requests, exactly one succeeds and 49 fail with HTTP 409. | Sprint 4 Gate |
| 20 | **100% Automated Test Suite Execution** | Complete 5-tier test suite passes with exit code 0; zero test regressions from the 104 baseline. | Sprint 4 Gate |

---

*Master Plan authored and finalized for StudySpace OS. Ready for stakeholder review and Phase 3 development kickoff.*
