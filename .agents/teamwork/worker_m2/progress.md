# Progress - Milestone 2: Core Workflows (Seats & Admissions)

Last visited: 2026-10-31T06:44:00Z

## Current Status
- Seat Management Module completed:
  - Added `toggleSeatMaintenance` and `getSeatForShift` to `StudySpaceContext.tsx`
  - Created modular seat components: `SeatFilterBar.tsx`, `SeatCard.tsx`, `SeatGrid.tsx`, `SeatDetailModal.tsx`, `SeatReassignModal.tsx`, `SeatMaintenanceModal.tsx`
  - Upgraded `src/app/seats/page.tsx` with dynamic status filtering (All, Available, Occupied, Expiring, Maintenance), shift-aware occupancy, maintenance toggle with reason persistence, and seat reassignment modal.
- Next: Implementing modular components for the 5-step Admissions Wizard (`src/components/admissions/` and `src/app/admissions/new/page.tsx`).

## Completed Items
1. [x] Inspect project specs (`PROJECT.md`, `requirements_spec.md`, `ORIGINAL_REQUEST.md`).
2. [x] Run baseline verification (`pnpm test`, `pnpm exec tsc --noEmit`, `pnpm run lint`).
3. [x] Implement `StudySpaceContext.tsx` functions (`toggleSeatMaintenance`, `getSeatForShift`, safe reassignments).
4. [x] Implement Seat Management UI components (`src/components/seats/*`) and `src/app/seats/page.tsx`.

## In Progress
5. [ ] Implement modular Admissions Wizard components (`src/components/admissions/*`):
   - Step 1: Student info & KYC (Full Name, Phone, Email, Guardian name/phone, Academic Goal dropdown).
   - Step 2: Membership plan & shift selection (Plan duration, auto start/expiry calculation).
   - Step 3: Interactive seat selection (Floor toggle, live availability grid, locking selectedSeatId, preventing occupied seat selection).
   - Step 4: Commercials & payments (Base fee + deposit auto-calculation, amount paid, balance dues calculation, payment mode: UPI, Cash, Card/Bank Transfer).
   - Step 5: Review summary & enactment (APX-XXXX student code, APX-2026-XXX receipt, OCCUPIED seat lock, persistence to /api/data, receipt modal / navigation).
6. [ ] Upgrade `src/app/admissions/new/page.tsx`.
7. [ ] Write comprehensive unit and integration tests under `tests/seats/` and `tests/admissions/`.
8. [ ] Run linting, TypeScript typecheck, build, and tests (100% pass required).
9. [ ] Finalize `changes.md`, `handoff.md`, and notify parent agent.
