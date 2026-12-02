# StudySpace OS — PRD Pilot-Readiness Sprint Plan (Sprints 5–8)

**Baseline:** Sprints 1–4 Complete (Domain paise engine, 25-cell shift collision, sequential receipts, rotating QR, cash drawer closing, streaming CSV, WhatsApp deep-links, Prisma schema, session signing, `/login`, `/api/settings`, `/api/students/import`).  
**Goal:** Close all remaining `P0` gaps from [docs/PRD.md](file:///Users/anuraj/Documents/LAB2/docs/PRD.md) to reach full pilot readiness.

---

## Sprint 5 — Onboarding Velocity & 8-State Membership Lifecycle
**PRD Scope:** `MEM-01`, `MEM-08`, `MEM-13`, `BR-01`, `BR-02`, `BR-03`

1. **Bulk CSV Import UI (`/students`)**:
   - Upload CSV or paste rows, download sample template, preview valid/error rows (`POST /api/students/import` `preview` mode), and commit atomically.
2. **1-Screen Quick Walk-In Admission (`/admissions/new?mode=quick`)**:
   - Single-screen form (mobile duplicate check, name, plan, shift, seat picker, payment) targeting `< 2 min` walk-in admission alongside the detailed wizard.
3. **8-State Membership Lifecycle & Grace Period**:
   - Extend membership/student states to `ENQUIRY`, `PENDING`, `ACTIVE`, `EXPIRING`, `GRACE`, `EXPIRED`, `FROZEN`, `EXITED`, and `BLOCKED`.
   - Configurable expiring window (`BR-01`: 7d) and grace period (`BR-02`: 3d) in `/api/settings`; allow check-in during `GRACE` with a due warning (`BR-03`); auto-release seat when grace ends.
4. **Verification**: Unit + API integration tests for lifecycle transitions, grace check-in warnings, and quick admission.

---

## Sprint 6 — DPDP Compliance, Guardian Consent, Staff & Platform Admin
**PRD Scope:** `MEM-06`, `MEM-07`, `STU-10`, `STF-01`, `STF-02`, `ADM-01`, `ADM-05`, `ADM-06`

1. **Minor Guardian Consent & DPDP Privacy (`MEM-06`, `MEM-07`, `STU-10`)**:
   - Require guardian name, phone, and consent confirmation whenever DOB indicates age `< 18`.
   - Record versioned rules & privacy notice acceptance (`ConsentRecord` with timestamp).
   - Add member data correction & erasure request endpoint + UI in Student 360° Drawer.
2. **Staff Management (`STF-01`, `STF-02`)**:
   - `GET/POST/PATCH /api/staff`: Invite staff by mobile/email, assign role (`LIBRARY_MANAGER`, `FRONT_DESK_OPERATOR`), revoke access instantly, and manage active sessions.
   - Add Staff Management tab to `/settings`.
3. **Platform Admin Console (`/admin`, `ADM-01`, `ADM-05`, `ADM-06`)**:
   - Guarded by `PLATFORM_ADMIN` role: create/suspend/activate library tenants, inspect `/api/health` telemetry, and execute full tenant JSON/CSV export & verified deletion.
4. **Verification**: RBAC tests for staff revocation, minor consent rejection when guardian missing, and platform admin tenant lifecycle tests.

---

## Sprint 7 — Multilingual UI (EN/MR/HI) & Mobile-First Ergonomics
**PRD Scope:** `NFR-10`, `NFR-11`, Section 10 UX Standards

1. **Multilingual i18n Engine (`NFR-10`)**:
   - Typed translation dictionary (`src/lib/i18n/`) supporting **English**, **Marathi (मराठी)**, and **Hindi (हिन्दी)** with a language selector in `TopNavbar` and `/login`.
   - Translate core daily screens (Home, Admissions, Attendance, Seats, Payments, Students, Settings).
2. **Mobile-First Navigation & Touch Ergonomics**:
   - Add the 5-tab mobile bottom navigation bar (`Home`, `Members`, `Seats`, `Money`, `More`) on `< lg` viewports.
   - Ensure `>= 44px` touch targets and appropriate mobile input modes (`tel`, `numeric`, `email`).
3. **Verification**: UI tests verifying language switching (EN/MR/HI) and mobile navigation rendering.

---

## Sprint 8 — Live PostgreSQL Cutover, Middleware Security & Pilot Gate
**PRD Scope:** Section 11 Integrity Rules, `NFR-05`, `NFR-07`, `NFR-12`, Section 18 Go-Live Acceptance Tests

1. **Route Middleware & Production Auth Enforcement**:
   - Add `src/middleware.ts` verifying `studyspace_session` cookies on protected routes and blocking unauthenticated `/api/data` & `/api/reset` in production.
2. **PostgreSQL Runtime Cutover**:
   - Implement repository adapter switching to `createTenantPrismaClient` when `DATABASE_URL` is configured, backed by `prisma migrate deploy` and `scripts/migrate-json-to-pg.ts`.
3. **PRD Go-Live Acceptance Suite**:
   - Execute all 9 Go-Live Acceptance Tests from [docs/PRD.md](file:///Users/anuraj/Documents/LAB2/docs/PRD.md) (cross-tenant isolation, concurrent booking race, ledger-to-receipt parity, RBAC matrix, lifecycle dates, 500-member import, backup/restore, Marathi flow, minor consent).
   - Final `tsc --noEmit`, `eslint --max-warnings=0`, full `vitest` + E2E suite, and `next build`.
