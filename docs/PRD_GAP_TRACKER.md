# StudySpace OS (`lab2/`) — PRD Master v0.1 Gap Tracker & Foundation Audit

**Reference Spec:** [PRD_MASTER_V0_1.md](file:///Users/anuraj/Documents/Projects/StudySpace_OS/lab2/docs/PRD_MASTER_V0_1.md)  
**Audit Date:** 2026-12-02 (Updated after Steps 1, 2 & 3 implementation)  
**Evidence Inspected:** `prisma/schema.prisma`, `src/app/api/**` (34 routes), `src/app/**/page.tsx` (12 pages), `src/lib/auth.ts`, `src/lib/db/adapter.ts`, `src/lib/db/prisma-tenant.ts`, `src/lib/domain/*`, `src/lib/i18n/translations.ts`.

---

## 1. Five Foundation Checks (Verify Before Features)

| # | Foundation Control | Current Status | Evidence | Risk & Recommended Fix |
| :--- | :--- | :--- | :--- | :--- |
| **F1** | **Tenant Isolation & Server RBAC** | **Partial (Risk)** | `src/lib/db/prisma-tenant.ts` injects `tenantId` on 11 models, and `src/middleware.ts` checks `studyspace_session` in prod. However, `src/lib/auth.ts` falls back to `x-tenant-id`/`x-user-role` (defaulting to `OWNER`) when no cookie is present, and most API routes still read `getDatabase()` (JSON) instead of `prismaTenant`. | **High:** Disable header fallback outside `NODE_ENV === "test"`, complete API cutover to `createTenantPrismaClient`, and enforce full Permission Matrix (Section 3) on every route. |
| **F2** | **Money in Integer Paise, Immutable Payments, Reversals Keep Original** | **Partial** | `src/lib/money.ts`, `schema.prisma` (`amountPaise`, `feePaise`, `depositPaise`), and `/api/payments/refund` keep original `Payment` and record `isRefund: true` + `originalPaymentId`. | **Medium:** Add DB-level immutability/append-only guard on confirmed `Payment` rows, add `Adjustment` & `DepositLedger` models, and implement `BR-11` nearest-rupee rounding line on receipts. |
| **F3** | **Idempotent Payments & Receipts** | **Partial (Risk)** | `/api/payments`, `/api/payments/refund`, and `/api/admissions` check `extractIdempotencyKey` via `findIdempotencyRecord(db, ...)` in the JSON store (`src/lib/db.ts`). | **High on Serverless:** In-memory/JSON idempotency is lost across Vercel cold starts and is not in `prisma/schema.prisma`. Move `IdempotencyRecord` (and `gatewayEventId` unique constraint) into PostgreSQL. |
| **F4** | **DB-Level Double-Booking Prevention** | **Missing at DB Level** | `validateSeatShiftAvailability` (`src/lib/domain/shift-collision.ts`) + in-memory `withRouteMutex` check overlaps in app code. `prisma/schema.prisma` has `@@index([tenantId, seatId, status])` only—no `EXCLUDE USING gist` or unique active slot constraint. | **Critical:** In-memory `withRouteMutex` does not protect concurrent serverless requests. Add PostgreSQL `btree_gist` `EXCLUDE USING gist` constraint on seat allocations (splitting overnight shifts into two ranges per Section 11). |
| **F5** | **Audit Log & DPDP Consent Records (incl. Minors)** | **Partial** | `AuditLog` exists in `prisma/schema.prisma` and `/api/audit/route.ts`. **No `ConsentRecord` table** exists, and there is no DOB `< 18` minor guardian consent gate (`MEM-06`) or versioned privacy notice acceptance (`MEM-07`). | **High (DPDP 2025):** Add append-only `ConsentRecord` table, `dateOfBirth` + `isMinor` + guardian consent verification in admissions/self-reg, and versioned rules/privacy acceptance. |
| **F6** | **Seat Occupancy Derived Per Shift (Not Static `Seat.status`)** | **Partial (Confirmed)** | `SeatGrid.tsx`, `SeatCard.tsx`, `SeatDetailModal.tsx`, and `/api/reports` still read static `seat.status` (`AVAILABLE`, `OCCUPIED`, `EXPIRING`, `BLOCKED`). | **High:** Derive per-shift seat occupancy from active/expiring/grace `Membership` rows; keep `Seat.isBlocked` / `maintenance` only on `Seat`. |
| **F7** | **Scheduled Status Updates & Lockers/Waitlist Models** | **Gap (Confirmed)** | No `vercel.json` cron exists to transition `ACTIVE -> EXPIRING -> GRACE -> EXPIRED`. Lockers (`/api/lockers`) and Waitlist (`/api/waitlist`) exist in JSON `db.ts` only—no `Locker`/`WaitlistEntry` models in `prisma/schema.prisma`. | **High:** Add Vercel Cron (or daily IST job) for membership transitions + add `Locker` and `WaitlistEntry` models to `prisma/schema.prisma`. |
| **F8** | **Immediate Staff Revocation & Login Rate Limiting** | **Partial (Confirmed)** | `/api/auth/login` checks `user.status === "INACTIVE"`, **but** existing signed session cookies are not checked against DB `isActive` on subsequent requests, and `/api/auth/login` has **no rate limiting**. | **High:** Check `user.isActive` / session revocation on protected requests (or short-lived tokens + session table) and add rate limiting to `/api/auth/login`. |

---

## 2. Requirement-by-Requirement Gap Matrix (`P0` First)

Legend: **Done** | **Partial** | **Missing** | **Built differently**  
Decision: `Keep ours & update PRD` | `Change ours to match` | `Merge`

### 2.1 Setup, Members & Seats (Section 5)
| PRD ID | Priority | Requirement Summary | Status | Evidence in `lab2/` | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SET-01** | P0 | Owner signs up with mobile OTP; 1 owner -> many branches | **Merged / Done (Staff/Branch)** | `Branch` model + `/api/branches` + `branchId` backfill & reconciliation done; email/password for staff retained (OTP for students in P1) | **Keep & add OTP in P1** |
| **SET-02** | P0 | Branch profile (address, map, contacts, photos, amenities, hours, logo) | **Done** | `Branch` model + `/api/branches` (`address`, `phone`, `mapUrl`, `amenities`, `openingHours`) | Keep |
| **SET-03** | P0 | Shifts with start/end time, overnight & custom hours | **Done** | `Shift.code` is now flexible `String`; `/api/settings` creates custom shifts + `crossesMidnight` | Keep |
| **SET-04** | P0 | Rooms/floors, zones (AC, non-AC, silent, women-only) & seat types | **Partial** | `Seat` has `floor`, `zone`, `type` (`DEDICATED`/`FLEXIBLE`); no explicit `Room` entity | **Merge:** Keep flat `floor`+`zone` |
| **SET-05** | P0 | Library rules, holidays, grace period, seat-hold time, refund policy | **Done** | `Branch` + `/api/settings` configure `gracePeriodDays`, `expiringWindowDays`, `seatHoldMinutes`, `refundPolicy` | Keep |
| **SET-07** | P0 | Receipt series, prefix, footer text, optional GST details | **Done** | `receiptPrefix`, `receiptFooter`, `gstin` on `Branch` + `/api/settings` | Keep |
| **MEM-01** | P0 | Quick admission on 1 screen (`< 2 min`) | **Keep ours (Wizard)** | `/admissions/new` wizard retained per owner decision (skipping 1-screen toggle) | Keep ours & update PRD |
| **MEM-03** | P0 | Duplicate detection on mobile; allow shared family numbers with warning | **Done** | `/api/admissions` returns `409` with `allowSharedFamilyHint` and allows confirmation via `allowSharedFamilyPhone` | Keep |
| **MEM-04** | P0 | Profile: photo, DOB, gender, address, exam target, emergency contact | **Done** | `Student` model & `/api/admissions` store `dateOfBirth`, `gender`, `address`, `examTarget`, `emergencyContact` | Keep |
| **MEM-06** | P0 | Guardian details & verifiable consent when age `< 18` | **Done** | `validateMinorGuardianConsent` in `/api/admissions` blocks under-18 without guardian name, phone & consent | Keep |
| **MEM-07** | P0 | Rules & privacy notice acceptance stored with version & timestamp | **Done** | `ConsentRecord` table + `createConsentRecord` in `/api/admissions` | Keep |
| **MEM-08** | P0 | 8 member states + `Blocked` | **Done** | `membership-lifecycle.ts` + `MembershipStatus` enum in `prisma/schema.prisma` + `/api/cron/lifecycle` | Keep |
| **MEM-09** | P0 | Search & filter by name, mobile, seat, shift, status, dues | **Done** | `/students` & `/memberships` | Keep |
| **MEM-13** | P0 | Bulk import from Excel/CSV with preview, error report, undo | **Partial** | `/api/students/import` + `bulk-import.ts`; needs UI wizard + undo | **Change ours to match** |
| **SEAT-01** | P0 | Generate seats by range; grid with status per shift | **Done** | `/seats`, `SeatGrid.tsx`, `/api/seats/layout` | Keep |
| **SEAT-03** | P0 | Fixed (reserved) and floating memberships | **Done** | `SeatType` (`DEDICATED`/`FLEXIBLE`), `floating-pool.ts` | Keep |
| **SEAT-04** | P0 | Block double booking for overlapping time, enforced by DB | **Partial** | App-level `shift-collision.ts`; missing PostgreSQL exclusion constraint | **Change ours to match** (Foundation F4) |
| **SEAT-06** | P0 | Change/swap seats with effective date, price difference, history | **Partial** | `/api/seats/reassign`; needs pro-rata price diff (`BR-09`) & effective date | **Change ours to match** |
| **SEAT-10** | P0 | Vacant-slot finder: free seats for any date & time range | **Done** | `/api/seats/vacant` + Vacant-Slot Finder UI on `/seats` | Keep |

### 2.2 Fees, Payments & Accounts (Section 6)
| PRD ID | Priority | Requirement Summary | Status | Evidence in `lab2/` | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FEE-01** | P0 | Plans by duration, shift, seat type, branch | **Partial** | `Plan` has `durationDays`, `basePricePaise`; missing shift/seatType/branch scoping | **Change ours to match** |
| **FEE-02** | P0 | Add-ons: registration fee, locker, Wi-Fi, security deposit | **Partial** | `depositPaise` & `/api/lockers` exist; generic add-ons missing | **Merge** |
| **FEE-04** | P0 | Calendar-month vs joining-date billing + pro-rata | **Missing** | Only duration-from-start-date exists | **Change ours to match** |
| **FEE-05** | P0 | Auto-create dues at renewal; partial payments & installments | **Partial** | `balanceDuePaise` & partial payment in `/api/payments`; auto-dues job missing | **Change ours to match** |
| **FEE-07** | P0 | Price change applies to new periods only; paid periods immutable | **Done** | `Membership.feePaise` snapshots fee at creation | Keep |
| **PAY-01** | P0 | Record Cash, UPI, Card, Bank Transfer + reference number | **Done** | `/api/payments` + `PaymentMethod` enum | Keep |
| **PAY-02** | P0 | Show library's own UPI QR with amount; staff mark verified | **Done** | `upi-qr.ts` + inline UPI QR in `Step4Commercials` | Keep |
| **PAY-06** | P0 | Digital receipt (PDF + link) with sequential number & verification QR | **Done (Print + QR)** | `ReceiptModal.tsx` with `receipt-sequence.ts` + Verification QR (`renderQrSvg`) | Keep |
| **PAY-07** | P0 | Reversal and refund with reason & approval; original stays visible | **Done** | `/api/payments/refund` keeps original `Payment` | Keep |
| **PAY-10** | P0 | Security deposit ledger: collected, adjusted, refunded | **Partial** | `Student.depositPaise` + refund route; no append-only `DepositLedger` | **Change ours to match** |
| **PAY-11** | P0 | Idempotent processing (double tap / webhook -> 1 receipt) | **Partial** | JSON idempotency only; needs DB `IdempotencyRecord` (Foundation F3) | **Change ours to match** |
| **ACC-03** | P0 | Daily cash closing per staff and branch, with variance & note | **Partial** | `/api/daily-closing` & `DailyClosing` model (`tenantId, closingDate` unique — needs `branchId` & per-staff) | **Change ours to match** |
| **ACC-06** | P0 | Export to Excel and CSV for accountant | **Done** | `/api/reports/{payments,students,attendance}/export` | Keep |

### 2.3 Attendance, Communication & Student App (Section 7)
| PRD ID | Priority | Requirement Summary | Status | Evidence in `lab2/` | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ATT-01** | P0 | Rotating branch QR scan or staff scan student pass | **Partial** | `/api/attendance/qr-token` & `qr-scan` (branch QR); student pass QR missing | **Change ours to match** |
| **ATT-02** | P0 | Validate status, shift, dues, branch; clear allow/deny reason | **Partial** | `/api/attendance/check-in` & `qr-scan`; align with `GRACE` due warning (`BR-03`) | **Change ours to match** |
| **ATT-03** | P0 | Manual attendance with staff identity recorded | **Partial** | `/api/attendance/check-in`; ensure `operatorId` is stored on `Attendance` | **Change ours to match** |
| **ATT-07** | P0 | Live occupancy by room and shift | **Done** | `/` Home & `/seats` & `/attendance` | Keep |
| **COM-01** | P0 | Templates (welcome, receipt, due, expiry, holiday, seat offer) in 3 languages | **Partial** | `src/lib/whatsapp.ts` (English only) | **Change ours to match:** Add MR/HI templates |
| **COM-02** | P0 | Configurable reminder schedule (default 7, 3, 1d before; 0d; +3d) | **Missing** | Manual WhatsApp links only | **Change ours to match** |
| **COM-03** | P0 | One-tap WhatsApp share (P0) | **Done** | `src/lib/whatsapp.ts` | Keep |
| **COM-04** | P0 | Consent & opt-out per channel; marketing separate from service | **Missing** | No consent/opt-out model | **Change ours to match** |
| **STU-04** | P0 | Student App PWA: Show entry QR; scan branch QR | **Missing** | No student portal/PWA routes yet | **Change ours to match** |
| **STU-10** | P0 | Student App: View, correct & request deletion of personal data | **Done (API)** | `/api/students/privacy` (`GET` export, `PATCH` correction, `DELETE` DPDP erasure retaining receipts) | Keep |

### 2.4 Reports, Staff, Platform Admin, UX & NFRs (Sections 8, 10, 12, 13)
| PRD ID | Priority | Requirement Summary | Status | Evidence in `lab2/` | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RPT-01** | P0 | Home screen: 5 KPIs (present now, vacant, collected today, dues, expiring 7d) | **Partial** | `src/app/page.tsx` has KPIs; align strictly to the 5 clickable KPIs | **Merge** |
| **RPT-02** | P0 | Collections by date, mode, staff, plan, branch | **Partial** | `/reports` & `/payments`; add staff/plan/branch breakdown | **Change ours to match** |
| **RPT-03** | P0 | Dues ageing & expiry list with bulk reminder | **Done** | `dues-ageing.ts` + `/api/reports` + Dues Ageing & One-Tap EN/MR/HI WhatsApp Reminders on `/reports` | Keep |
| **STF-01** | P0 | Invite staff by mobile, assign role & branch, revoke instantly | **Done** | `/api/staff` + `tokenVersion` instant revocation + `verifyActiveSession` | Keep |
| **STF-02** | P0 | Individual logins; sessions listed & removable | **Done** | Individual logins + `revokeSessions` bumps `tokenVersion` | Keep |
| **ADM-01** | P0 | Create, suspend, close tenants; manage trials | **Partial** | `/admin` & `/api/admin/tenants` | **Keep & extend** |
| **ADM-05** | P0 | Platform health dashboard | **Partial** | `/api/health` + `/admin` | **Keep & extend** |
| **ADM-06** | P0 | Full data export & verified deletion when tenant leaves | **Done (Export API)** | `/api/admin/tenants/export` exports full tenant JSON (`NFR-14` portability) | Keep |
| **UX-10** | P0 | Mobile 5-tab bottom bar (`Home`, `Members`, `Seats`, `Money`, `More`), Sync chip, 4 states | **Partial** | `MobileBottomNav.tsx` (5 tabs, translated EN/MR/HI) done; Sync chip pending | **Change ours to match** |
| **NFR-08** | P0 | Offline desk attendance & cash entry + provisional receipts | **Missing** | Online-only today (P1 in Section 20) | **Defer to P1** |
| **NFR-10** | P0 | EN / MR / HI with no hard-coded text | **Done (Engine + Shell)** | `translations.ts` (EN/MR/HI), `LanguageContext.tsx`, `TopNavbar` switcher, `MobileBottomNav` | Expand across remaining pages |
