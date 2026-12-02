# PRD: Study Library Management Platform

**Status:** Draft v0.1 · Dec 1, 2026 · Anuraj

---

## 1. Overview

We are building a multi-tenant SaaS that runs a study library end to end, from first enquiry to renewal and accounts. The product name is still open.

### Problem
- Seats, shifts and dues live in registers, spreadsheets and the owner's memory.
- Fee follow-up is manual, so payments slip and renewals are missed.
- Staff match UPI screenshots and cash to students by hand.
- Owners cannot quickly see vacant seat-hours, collections or likely drop-offs.
- Students must visit or call to check availability, pay or get a receipt.

### Vision
A library owner runs the whole business from a phone. A student joins, pays and enters without paperwork.

### Goals (proposed targets, to validate in the pilot)

| ID | Goal | Target |
|---|---|---|
| G1 | Replace paper registers | Pilot libraries record all admissions and fees in the product within 30 days |
| G2 | Cut admin effort | Routine daily admin time falls by 50% against a measured baseline |
| G3 | Improve collections | Fees overdue by more than 7 days fall by 30% |
| G4 | Fill more seats | Seat-hour occupancy rises by 10 percentage points |
| G5 | Be easy to adopt | A new library goes live in under 1 day |

### Non-goals for version 1
- Book catalogue, issue and return (traditional library software)
- Coaching classes, tests or learning content
- Holding or pooling libraries' money
- Biometric or face recognition
- Public student marketplace (phase 4)

### Assumptions
- Launch market is India, starting in Maharashtra. Currency is INR and time zone is IST.
- Customers are self-study libraries, abhyasikas and reading rooms with one or more branches.
- Interface languages are English, Marathi and Hindi.
- Owners and students mostly use Android phones, so the product is mobile-first.

### Priority Key
- **P0**: must have for the pilot (MVP)
- **P1**: needed for general launch
- **P2**: later growth

---

## 2. Market Context and Positioning

Seat maps, shift billing, reminders and QR attendance are already on sale at low prices, so we must win on reliability, ease and revenue impact.

| Product | Listed price | What its listing highlights |
|---|---|---|
| 24Library | Free up to 50 students; ₹149/mo or ₹499/yr | Seat allocation, QR gate, reminders, multi-branch |
| My Abhyasika | ₹249 to ₹649 by student count | Seat designer, WhatsApp templates, self-registration, website |
| Libolink | ₹1,497 per library per quarter | Shift seat map, UPI, rotating QR, student app, enquiries |
| Librarify | ₹850 or ₹1,250 per library per month | Shifts, renewals, reminders, staff roles, website |

### Where we aim to be different (hypotheses to test)
- **Zero-chasing collections**: Payments confirm, renew and receipt themselves.
- **Works on bad networks**: Desk entry and attendance work offline.
- **Assisted onboarding**: Digitise registers and go live the same day.
- **Marathi-first usability**: Staff work fully in Marathi, Hindi or English.
- **Revenue from idle seats**: Vacant seat-hours become sellable passes.

---

## 3. Users, Roles and Permissions

Six roles: **Owner**, **Branch manager**, **Front desk staff**, **Student (member)**, **Guardian**, **Platform admin**.

### Key Rules
- Platform support can open a tenant's data only with the owner's time-limited consent, and every access is logged.
- Receipts are never hard-deleted. A reversal keeps the original and the reason.

---

## 4. Core User Journeys
- **J1. Library goes live** (owner, under 1 day)
- **J2. Self-service admission** (student)
- **J3. Walk-in admission** (front desk, target under 2 minutes)
- **J4. Renewal** (reminders, 1-tap pay, grace release)
- **J5. Daily attendance** (rotating QR / pass scan, auto check-out at shift end)
- **J6. Day closing** (staff cash count, variance note, owner daily summary)
- **J7. Exit and refund** (deposit minus dues/damages, owner approval, seat/locker freed)

---

## 5. Functional Requirements: Setup, Members & Seats

### 5.1 Library and Branch Setup (`SET-01` to `SET-08`)
- `SET-01` (P0): Owner mobile OTP signup; multi-branch under one owner.
- `SET-02` (P0): Branch profile (name, address, map, contacts, photos, amenities, hours, logo).
- `SET-03` (P0): Shifts with start/end time, including overnight and custom hours.
- `SET-04` (P0): Rooms/floors, zones (AC, non-AC, silent, women-only) and seat types.
- `SET-05` (P0): Library rules, holidays, grace period, seat-hold time, refund policy.
- `SET-06` (P1): Custom admission fields and required documents.
- `SET-07` (P0): Receipt number series, prefix, footer text, optional GST details.
- `SET-08` (P1): Setup checklist before go-live.

### 5.2 Enquiry and Admission (`MEM-01` to `MEM-13`)
- `MEM-01` (P0): Quick admission on one screen.
- `MEM-03` (P0): Duplicate detection on mobile number (allow shared family numbers with warning).
- `MEM-04` (P0): Profile (photo, DOB, gender, address, exam target, emergency contact).
- `MEM-06` (P0): Guardian details and verifiable consent flow when age < 18.
- `MEM-07` (P0): Rules and privacy notice acceptance stored with version and timestamp.
- `MEM-08` (P0): Member states: `enquiry`, `pending`, `active`, `expiring`, `grace`, `expired`, `frozen`, `exited`, `blocked`.
- `MEM-09` (P0): Search & filter by name, mobile, seat, shift, status, dues.
- `MEM-13` (P0): Bulk import from Excel/CSV with preview, error report and undo.
- P1 items: `MEM-02` (self-registration), `MEM-05` (ID upload with Aadhaar masking), `MEM-10` (timeline), `MEM-11` (freeze), `MEM-12` (digital ID card).

### 5.3 Seats, Shifts and Lockers (`SEAT-01` to `SEAT-10`)
- `SEAT-01` (P0): Generate seats by range; grid with status per shift.
- `SEAT-03` (P0): Fixed (reserved) and floating (any free seat) memberships.
- `SEAT-04` (P0): Block double booking for overlapping time, enforced by the database.
- `SEAT-06` (P0): Change/swap seats with effective date, price difference and history.
- `SEAT-10` (P0): Vacant-slot finder for any date and time range.
- P1 items: `SEAT-05` (10-min temporary hold), `SEAT-07` (waitlist), `SEAT-08` (maintenance + move), `SEAT-09` (lockers).
- P2 items: `SEAT-02` (drag-and-drop floor layout designer).

---

## 6. Functional Requirements: Fees, Payments & Accounts

### 6.1 Plans and Billing (`FEE-01` to `FEE-08`)
- P0: `FEE-01` (plans by duration/shift/seat type/branch), `FEE-02` (add-ons: registration, locker, Wi-Fi, deposit), `FEE-04` (calendar-month or joining-date billing with pro-rata), `FEE-05` (auto-create dues, partial payments/installments), `FEE-07` (price changes apply to new periods only).
- P1: `FEE-03` (discounts/coupons with role limit), `FEE-08` (GST-ready invoices).
- P2: `FEE-06` (late fee rules).

### 6.2 Collections and Receipts (`PAY-01` to `PAY-11`)
- P0: `PAY-01` (cash, UPI, card, bank transfer + ref), `PAY-02` (library's own UPI QR + manual verify), `PAY-06` (digital receipt PDF/link with sequential number + verify QR), `PAY-07` (reversal & refund with reason/approval), `PAY-10` (security deposit ledger), `PAY-11` (idempotent processing).
- P1: `PAY-03` (payment gateway on library's merchant account), `PAY-04` (auto-renew on confirmed payment), `PAY-08` (screenshot upload queue), `PAY-09` (gateway reconciliation).
- P2: `PAY-05` (UPI AutoPay).

### 6.3 Accounts and Day Closing (`ACC-01` to `ACC-07`)
- P0: `ACC-03` (daily cash closing per staff and branch, difference + note), `ACC-06` (export to Excel and CSV).
- P1: `ACC-01` (expenses), `ACC-04` (cash handover), `ACC-05` (branch P&L), `ACC-07` (lock closed periods).
- P2: `ACC-02` (recurring expenses).

---

## 7. Attendance, Communication, Student App & Helpdesk
- **Attendance (`ATT-01` to `ATT-10`)**: Rotating branch QR / pass scan (P0), status/shift/dues/branch validation (P0), manual attendance with staff ID (P0), live occupancy (P0); offline capture/sync, auto check-out, overstay/wrong-shift/long-absence alerts, visitor log (P1); door controller (P2).
- **Communication (`COM-01` to `COM-08`)**: 3-language templates (P0), configurable reminder schedule (P0), one-tap WhatsApp share (P0), consent/opt-out (P0); WhatsApp Business Platform, push, delivery log, broadcasts, quiet hours, credit wallet (P1); SMS fallback (P2).
- **Student App (`STU-01` to `STU-10`)**: Entry QR / branch QR scan (P0), DPDP data view/correct/delete (P0); OTP login, view plan/dues/receipts, pay/renew, seat change/freeze/exit requests, complaints, notice board (P1); study timer & 30-day rating (P2).
- **Helpdesk (`HLP-01` to `HLP-03`)**: Complaint queue (P1); asset register, staff checklist (P2).

---

## 8. Growth, AI, Reports & Platform Admin
- **Leads (`LEAD-01` to `LEAD-07`)**: Enquiry capture, pipeline, follow-ups, public branch page, trial/day passes (P1); referrals, student marketplace (P2).
- **AI (`AI-01` to `AI-06`)**: Register photo to member list with mandatory review (P1); drop-off risk, multilingual read-only owner assistant, payment screenshot pre-fill, pricing/shift suggestions, drafted notices (P2).
- **Reports (`RPT-01` to `RPT-07`)**: Home screen KPIs, collections, dues ageing & bulk reminder (P0); seat-hour occupancy, retention, staff reversal report, daily owner summary (P1).
- **Staff (`STF-01` to `STF-03`)**: Mobile invite, role/branch, instant revoke, individual sessions (P0); staff attendance/roster (P2).
- **Platform Admin (`ADM-01` to `ADM-06`)**: Tenant lifecycle, health dashboard, full export & verified deletion (P0); SaaS plans/billing, feature flags, consented support access (P1).

---

## 9. Business Rules & Edge Cases
- **8 Membership States**: `Enquiry` → `Pending` → `Active` → `Expiring` (7d) → `Grace` (3d) → `Expired` (seat released); plus `Frozen`, `Exited`, and `Blocked`.
- **Defaults (`BR-01` to `BR-11`)**: 7d expiring window, 3d grace, entry allowed during grace with warning, 10m seat hold, renewal starts day after current expiry, late rejoin starts payment date, month-end joining uses last day of shorter months, freeze extends expiry, pro-rata seat change difference, deposit minus dues/damages on owner approval, nearest-rupee rounding.

---

## 10–14. UX, Data Model, Architecture, NFRs & DPDP Compliance
- **UX**: Max 3 taps from Home; loading/empty/error/offline states on every screen; 44px touch targets; English, Marathi, Hindi (`NFR-10`); WCAG 2.1 AA (`NFR-11`).
- **Data Integrity**: Database exclusion constraint for overlapping seat allocations (overnight shifts stored as two time ranges); money in integer paise; UTC storage with branch timezone display; idempotency keys on all writes.
- **Performance & Scale**: Home < 3s on 4G (`NFR-01`); 95% APIs < 500ms (`NFR-02`); 50 req/s shift-change bursts (`NFR-07`); full-day offline desk queue (`NFR-08`); 1,000 branches / 200,000 active members (`NFR-06`).
- **Privacy (India DPDP Rules, 2025 — effective 13 May 2027)**: Notice & consent per purpose in user's language, verifiable parental consent under 18, Aadhaar optional & masked, signed expiring links for IDs, append-only audit log, 72-hour breach runbook.

---

## 15–19. Onboarding, Pricing, Metrics, Release Plan & Risks
- **Pricing Hypotheses**: Starter ₹299/mo (60 seats), Growth ₹699/mo (200 seats), Pro ₹1,199/mo (unlimited); 30-day trial.
- **Release Roadmap**: Discovery (W1–3) → MVP (W4–13, all P0) → Pilot (W14–19, 5 libraries) → Launch (W20–29, P1) → Growth (W30+, P2).
- **Pilot Exit Criteria**: ≥4/5 libraries stop paper registers, 0 unresolved money/isolation defects, 95% collection coverage for 2 weeks, ≥3 owners agree to pay.
