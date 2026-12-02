# Handoff Report — Business Analyst & Specification Mining Survey

**Agent:** `spec_miner_survey` (Role: `teamwork_spec_miner` / Business Analyst)  
**Recipient:** Team Orchestrator (`56405796-5d6f-4fbf-8173-5e3f967e925e`)  
**Workspace:** `/Users/anuraj/Documents/LAB2/.agents/teamwork/spec_miner_survey/`  
**Deliverable Document:** `/Users/anuraj/Documents/LAB2/.agents/teamwork/spec_miner_survey/requirements_spec.md`  
**Type:** Hard Handoff (Survey Complete)  

---

## 1. Observation

1. **Workspace & Existing Codebase Structure**:
   - The application is a Next.js 16.4.0 (Turbopack) and React 19.3.0 project located at `/Users/anuraj/Documents/LAB2`.
   - Core domain models are defined in `src/types/index.ts` (140 lines), exporting types: `SeatStatus` ('AVAILABLE' | 'OCCUPIED' | 'EXPIRING' | 'BLOCKED'), `SeatingType`, `StudentStatus`, `PaymentMethod`, `AttendanceType`, `Shift`, `Seat`, `MembershipPlan`, `ActiveMembership`, `PastMembership`, `Student`, `PaymentTransaction`, `AttendanceRecord`, `DailyClosing`, and `AdmissionFormData`.
   - Mock data is defined in `src/lib/mock-data.ts` (540 lines), initializing 4 study shifts (`shift-morning`, `shift-afternoon`, `shift-evening`, `shift-fullday`), 5 membership plans (`Monthly`, `Quarterly`, `Half-Yearly`, `Annual Pro`, `15-Day Sprint`), 10 detailed initial students (`stu-1` to `stu-10`), 80 generated seats (`S-001` to `S-080` across Floor 1 and Floor 2), initial attendance logs, 6 initial payment transactions (`APX-2026-081` to `086`), and 2 daily closings (`dc-1`, `dc-2`).
   - Client state and action dispatches are implemented in `src/context/StudySpaceContext.tsx` (637 lines), managing in-memory React state with browser `localStorage` syncing (`STORAGE_KEY = "studyspace_os_state_v1"`).
   - Five interactive page views exist:
     - Dashboard (`src/app/page.tsx`, 490 lines): Live KPI summary, quick check-out, expiring members queue with 1-click renewal drawer.
     - Seat Map (`src/app/seats/page.tsx`, 478 lines): Floor 1/2 switcher, shift tabs, interactive seat cards, seat maintenance blocking/unblocking, seat reassignment.
     - Admissions (`src/app/admissions/new/page.tsx`, 717 lines): 5-step intake wizard (Demographics, Plan & Shift, Seat Grid, Commercials & Deposit, Summary), auto ID generation, printable receipt trigger.
     - Attendance Terminal (`src/app/attendance/page.tsx`, 332 lines): Universal debounced search by name/phone/seat/ID, 1-click Check-In and Check-Out with live count and floor filter.
     - Payments & Ledger (`src/app/payments/page.tsx`, 346 lines): Collection KPIs, searchable transactions, receipt view, end-of-day drawer closing modal with variance tracking.
     - Students Directory (`src/app/students/page.tsx`, 579 lines): Filterable directory table, 360° Profile Drawer with 4 tabs (Overview, Memberships, Ledger & Dues, Attendance Heatmap).
     - Global Receipt Modal (`src/components/ui/ReceiptModal.tsx`, 141 lines): Print-ready receipt with `window.print()` support.

2. **Build and Lint Tool Probe Observations**:
   - Running `pnpm run lint` executed command `eslint` which failed with:
     ```
     ✖ 1815 problems (71 errors, 1744 warnings)
     [ELIFECYCLE] Command failed with exit code 1.
     ```
     Verbatim log snippet reveals:
     `eslint.config.mjs` does not ignore the unrelated `strix/` subfolder:
     `strix/strix/interface/viewer/static/assets/index-B1JzV4Vu.js`
   - Running `pnpm run build` executed `next build` which failed with:
     ```
     strix/strix/interface/viewer/frontend/src/App.tsx(14,59): error TS2307: Cannot find module '@/types/issues' or its corresponding type declarations.
     ...
     Failed to type check.
     [ELIFECYCLE] Command failed with exit code 1.
     ```
     Verbatim inspection of `tsconfig.json` (lines 25-33) reveals:
     ```json
     "include": [
       "next-env.d.ts",
       "**/*.ts",
       "**/*.tsx",
       ".next/types/**/*.ts",
       ".next/dev/types/**/*.ts",
       "**/*.mts"
     ],
     "exclude": ["node_modules"]
     ```
     Because `**/*.ts` and `**/*.tsx` are included without excluding `strix`, TypeScript scans unrelated Vite/Python code in `strix/`, breaking `pnpm run build`.

3. **Persistence Layer Observation**:
   - State persistence currently relies solely on browser `localStorage` in `StudySpaceContext.tsx:88-106`.
   - The user request in `ORIGINAL_REQUEST.md` (R1 & Acceptance Criteria) specifically requires:
     `"Maintain data locally using in-memory or file-based persistence within the repository."` and `"Application state persists locally across user sessions using local repository persistence."`
   - No server-side file persistence (e.g. `data/studyspace_store.json` or API route) is currently implemented.

---

## 2. Logic Chain

1. **Step 1 (Scope Reconciliation)**:
   - The original request mandates a complete, production-ready study space management system with automated tests and local repository persistence.
   - The existing Next.js prototype provides an excellent user interface baseline covering the core screens, but lacks:
     (a) Persistent in-repo file storage (`data/studyspace_store.json` or server storage endpoint),
     (b) Automated test suites (neither unit nor integration tests currently exist in `src/` or `tests/`),
     (c) Formal domain modeling for academic exam tracking, locker allocation, and multi-shift seat slot sharing,
     (d) Clean build/lint passes due to configuration leakage into the `strix/` folder.

2. **Step 2 (Configuration Barrier Isolation)**:
   - Acceptance criteria require `pnpm run build` and `pnpm run lint` to pass cleanly.
   - Observation 2 directly proves that `tsconfig.json` and `eslint.config.mjs` inadvertently include the `strix/` folder.
   - Adding `"strix"` to `tsconfig.json:exclude` (or restricting `include` to `src/**/*`) and adding `"strix/**"` to `eslint.config.mjs:globalIgnores` will isolate the Next.js study space application and allow build and lint commands to evaluate only the actual project code.

3. **Step 3 (Functional Specification Synthesis)**:
   - From probing the 5 core modules in `src/`, all 25 public user features and 20 critical boundary edge cases were discovered, probed, and specified in `requirements_spec.md`.
   - The specification defines:
     - **Seat Management**: 80-seat layout across 2 floors and 4 zones, multi-shift slot sharing matrix (MORN, AFTN, EVEN, NIGHT, FULL), direct allocation, reassignment, maintenance blocking/unblocking.
     - **Admissions**: 5-step intake wizard, automated student ID (`stu-<timestamp>`) and code (`APX-<rand>`) generation, plan & shift selection, seat locking, deposit calculation, receipt generation.
     - **Attendance**: Terminal check-in/out, live scanner, debounced search, elapsed time calculator, shift overstay alerts, 30-day consistency heatmap.
     - **Payments & Dues**: UPI/Cash/Card/NetBanking support, billing cycles, balance clearance, print-ready receipt modal, daily cash drawer reconciliation with variance tracking.
     - **Student Records**: Multi-attribute search, 360° Profile Drawer (Overview, Memberships, Ledger, Attendance Heatmap), academic exam prep categorization, record archiving.
     - **Local Repository Persistence**: In-repo file storage specification (`data/studyspace_store.json`) with atomic read/write synchronization and fallback seeds.

---

## 3. Caveats

1. **Existing Prototype State**: The existing codebase in `src/` contains rich frontend components and client state; the developer does not need to start from scratch, but must integrate repository file persistence, fix configuration excludes, and create automated test suites.
2. **Strix Directory**: `/Users/anuraj/Documents/LAB2/strix/` appears to be a separate penetration testing or security tool repository placed inside `LAB2`. It must remain untouched and strictly excluded from TypeScript compilation and ESLint linting.
3. **No Database Dependencies**: The specification deliberately avoids cloud database dependencies (e.g. Supabase, Firebase, Postgres), strictly honoring the local file-based repository requirement.

---

## 4. Conclusion

The specification mining survey is complete. The exhaustive requirements specification, domain models, entity relationships, state transition diagrams, validation rules, 25 discovered features, and 20 edge cases have been authored and documented in:
`/Users/anuraj/Documents/LAB2/.agents/teamwork/spec_miner_survey/requirements_spec.md`.

Immediate actionable milestones for the orchestrator and development team:
- **Milestone 1 (Config & Persistence Foundation)**: Exclude `strix/` in `tsconfig.json` and `eslint.config.mjs` to achieve immediate clean `pnpm run build` and `pnpm run lint`; implement local file persistence in `data/studyspace_store.json` via Next.js API route or Server Actions.
- **Milestone 2 (Core Functional Hardening)**: Ensure all 5 modules (Seats, Admissions, Attendance, Payments, Student Records) fully adhere to the validation rules and state transitions defined in `requirements_spec.md`.
- **Milestone 3 (Automated Test Suite Execution)**: Implement automated unit and integration tests (using Vitest or Jest) covering admissions, seat reassignment, attendance check-in deduplication, dues clearance, and file persistence.
- **Milestone 4 (Final Verification & Delivery)**: Verify zero build errors, zero lint warnings, and 100% test pass rate.

---

## 5. Verification Method

1. **Verify Requirements Specification Deliverable**:
   - Inspect `/Users/anuraj/Documents/LAB2/.agents/teamwork/spec_miner_survey/requirements_spec.md`.
   - Confirm presence of all required sections: Domain Models, 6 Functional Modules, Features Discovered table (25 items), Edge Cases table (20 items), State Validation Matrix, and Persistence Architecture.
2. **Verify Configuration Issue Reproduction**:
   - Run `pnpm run build` and observe the TS2307 errors in `strix/`.
   - Run `pnpm run lint` and observe the 1815 problems in `strix/`.
   - Confirm that adding `"strix/**"` to `eslint.config.mjs` and `"strix"` to `tsconfig.json:exclude` resolves these issues.
3. **Verify Deliverable Handoff**:
   - Check that this report is saved at `/Users/anuraj/Documents/LAB2/.agents/teamwork/spec_miner_survey/handoff.md`.
