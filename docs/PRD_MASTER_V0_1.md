# PRD: Study Library Management Platform

**Draft v0.1 · Dec 1, 2026 · Anuraj**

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
| :--- | :--- | :--- |
| **G1** | Replace paper registers | Pilot libraries record all admissions and fees in the product within 30 days |
| **G2** | Cut admin effort | Routine daily admin time falls by 50% against a measured baseline |
| **G3** | Improve collections | Fees overdue by more than 7 days fall by 30% |
| **G4** | Fill more seats | Seat-hour occupancy rises by 10 percentage points |
| **G5** | Be easy to adopt | A new library goes live in under 1 day |

### Non-goals for version 1
- Book catalogue, issue and return (traditional library software)
- Coaching classes, tests or learning content
- Holding or pooling libraries' money
- Biometric or face recognition
- Public student marketplace (phase 4)

### Assumptions
- Launch market is India, starting in Maharashtra. Currency is INR and time zone is IST.
- Customers are self-study libraries, abhyasikas and reading rooms with one or more branches.
- Interface languages are **English, Marathi and Hindi**.
- Owners and students mostly use Android phones, so the product is **mobile-first**.

### Priority Key
- **P0:** Must have for the pilot (MVP)
- **P1:** Needed for general launch
- **P2:** Later growth

---

## 2. Market Context and Positioning

Seat maps, shift billing, reminders and QR attendance are already on sale at low prices, so we must win on reliability, ease and revenue impact. *(Prices and features checked 1 December 2026.)*

| Product | Listed price | What its listing highlights |
| :--- | :--- | :--- |
| **24Library** | Free up to 50 students; ₹149/mo or ₹499/yr | Seat allocation, QR gate, reminders, multi-branch |
| **My Abhyasika** | ₹249 to ₹649 by student count | Seat designer, WhatsApp templates, self-registration, website |
| **Libolink** | ₹1,497 per library per quarter | Shift seat map, UPI, rotating QR, student app, enquiries |
| **Librarify** | ₹850 or ₹1,250 per library per month | Shifts, renewals, reminders, staff roles, website |

### Where we aim to be different (hypotheses to test)

| Theme | Our bet | How to test it |
| :--- | :--- | :--- |
| **Zero-chasing collections** | Payments confirm, renew and receipt themselves | Share of payments needing no staff action |
| **Works on bad networks** | Desk entry and attendance work offline | Pilot sites with weak connectivity |
| **Assisted onboarding** | We digitise registers and go live the same day | Time to first fee recorded |
| **Marathi-first usability** | Staff work fully in Marathi, Hindi or English | Task success with front desk staff |
| **Revenue from idle seats** | Vacant seat-hours become sellable passes | Added revenue per branch per month |

---

## 3. Users, Roles and Permissions

Six roles use the product, and the owner and student experiences matter most.

| Role | Who they are | Main needs | Device |
| :--- | :--- | :--- | :--- |
| **Owner** | Runs one or more branches, often part-time at the desk | Collections, dues, occupancy, control over staff | Android phone |
| **Branch manager** | Runs one branch day to day | Admissions, seats, complaints, daily closing | Phone or desktop |
| **Front desk staff** | Handles walk-ins | Fast admission, fee entry, seat lookup | Shared phone or PC |
| **Student (member)** | Aspirant or student renting a seat | Join, pay, check in, get receipts, raise issues | Own phone |
| **Guardian** | Parent of a minor or fee payer | Consent, receipts, attendance if permitted | Phone, WhatsApp |
| **Platform admin** | Our team | Tenant setup, billing, support, monitoring | Desktop |

### Permission Matrix
*(Full = create, edit and approve. Entry = create and view. View = read only. Owners can adjust defaults.)*

| Capability | Owner | Manager | Front desk | Student |
| :--- | :--- | :--- | :--- | :--- |
| Branch, plan and price setup | Full | View | None | View plans |
| Admissions and profiles | Full | Full | Entry | Own profile |
| Seat allocation and change | Full | Full | Entry | Request |
| Fee collection | Full | Full | Entry | Pay own |
| Discount, waiver, refund | Full | Up to a set limit | Request | None |
| Delete or reverse a receipt | Reverse with reason | Request | None | None |
| Expenses and cash closing | Full | Full | Entry | None |
| Reports | All branches | Own branch | Today only | Own history |
| Staff accounts | Full | View | None | None |
| Bulk messages and exports | Full | Send only | None | None |

- Platform support can open a tenant's data only with the owner's time-limited consent, and every access is logged.
- Receipts are never hard-deleted. A reversal keeps the original and the reason.

---

## 4. Core User Journeys (Mobile-First, Zero Training)

- **J1. Library goes live (owner, under 1 day):** Sign up with mobile OTP, create library & branch -> draw floor layout / generate seats by range & define shifts -> create fee plans & payment details -> import students from Excel/bulk -> review dues/expiry & switch on reminders.
- **J2. Self-service admission (student):** Scan branch QR/link -> verify mobile, fill form, accept rules & privacy notice -> pick plan, shift, seat (held 10 minutes) -> pay online or choose cash at desk -> staff approve if required -> receive receipt & QR entry pass.
- **J3. Walk-in admission (front desk, target < 2 min):** Search by mobile to avoid duplicates -> enter name, mobile, plan, seat on one screen -> record payment & share receipt.
- **J4. Renewal:** Reminders before expiry -> student taps link, confirms same seat & pays -> validity extends & receipt sent -> if unpaid after grace period, seat releases to waitlist.
- **J5. Daily attendance:** Student scans at entry -> checks membership, shift, dues -> valid entry logged / invalid shows reason -> scans out or auto-closes at shift end.
- **J6. Day closing (staff):** View cash, UPI & other collections -> count cash & record variance note -> submit; owner gets daily summary.
- **J7. Exit and refund:** Student/staff raises exit -> system computes deposit, unused days & pending dues -> owner approves, refund recorded, seat & locker freed.

---

## 5. Functional Requirements: Setup, Members and Seats

### 5.1 Library and branch setup
- **SET-01 (P0):** Owner signs up with mobile OTP; one owner account can hold many branches
- **SET-02 (P0):** Branch profile: name, address, map location, contacts, photos, amenities, opening hours, logo
- **SET-03 (P0):** Configure shifts with start and end time, including overnight and custom hours
- **SET-04 (P0):** Configure rooms or floors, zones (AC, non-AC, silent, women-only) and seat types
- **SET-05 (P0):** Configure library rules, holidays, grace period, seat-hold time and refund policy
- **SET-06 (P1):** Custom admission fields and required documents per library
- **SET-07 (P0):** Receipt number series, prefix, footer text and optional GST details
- **SET-08 (P1):** Setup checklist showing what is left before go-live

### 5.2 Enquiry and admission
- **MEM-01 (P0):** Quick admission on one screen: name, mobile, plan, shift, seat, payment
- **MEM-02 (P1):** Self-registration through branch QR code or link, with approval queue
- **MEM-03 (P0):** Duplicate detection on mobile number; allow shared family numbers with a warning
- **MEM-04 (P0):** Profile: photo, date of birth, gender, address, exam target, emergency contact
- **MEM-05 (P1):** ID proof upload with purpose shown, restricted access and Aadhaar number masking; accept alternative IDs
- **MEM-06 (P0):** Guardian details and verifiable consent flow when age is under 18
- **MEM-07 (P0):** Rules and privacy notice acceptance stored with version and timestamp
- **MEM-08 (P0):** Member states: `enquiry`, `pending`, `active`, `expiring`, `grace`, `expired`, `frozen`, `exited`, `blocked`
- **MEM-09 (P0):** Search and filter by name, mobile, seat, shift, status and dues
- **MEM-10 (P1):** Timeline per member: admissions, payments, seat changes, attendance, messages, notes
- **MEM-11 (P1):** Freeze membership for a period, with limits set by the library
- **MEM-12 (P1):** Digital ID card with photo and QR pass
- **MEM-13 (P0):** Bulk import from Excel or CSV with preview, error report and undo

### 5.3 Seats, shifts and lockers
- **SEAT-01 (P0):** Generate seats by range; show a grid with status for each shift
- **SEAT-02 (P2):** Drag-and-drop floor layout designer
- **SEAT-03 (P0):** Fixed (reserved) and floating (any free seat) memberships
- **SEAT-04 (P0):** Block double booking for overlapping time, enforced by the database
- **SEAT-05 (P1):** Temporary hold during payment, released automatically on timeout
- **SEAT-06 (P0):** Change or swap seats with effective date, price difference and history
- **SEAT-07 (P1):** Waitlist by shift or seat type, with automatic offer when a seat frees up
- **SEAT-08 (P1):** Mark a seat under maintenance and move its occupant
- **SEAT-09 (P1):** Locker allocation with rent, deposit, key status and release
- **SEAT-10 (P0):** Vacant-slot finder: free seats for any date and time range

**Acceptance Criteria:**
- Two staff booking the same seat and time at once results in exactly one success.
- Front desk completes a walk-in admission with payment in under 2 minutes.
- Importing 500 rows reports every invalid row with a reason and imports nothing until confirmed.

---

## 6. Functional Requirements: Fees, Payments and Accounts

### 6.1 Plans and billing
- **FEE-01 (P0):** Plans by duration (day, week, month, quarter, custom), shift, seat type and branch
- **FEE-02 (P0):** Add-ons: registration fee, locker, Wi-Fi, security deposit
- **FEE-03 (P1):** Discounts and coupons with reason, limit per role and approval
- **FEE-04 (P0):** Choose calendar-month or joining-date billing, with pro-rata option
- **FEE-05 (P0):** Auto-create dues at renewal; support partial payments and installments
- **FEE-06 (P2):** Late fee rules with waiver and audit
- **FEE-07 (P0):** Price change applies to new periods only; paid periods never change
- **FEE-08 (P1):** GST-ready invoices for registered libraries: GSTIN, tax split, HSN/SAC configurable

### 6.2 Collections and receipts
- **PAY-01 (P0):** Record cash, UPI, card and bank transfer; capture reference number
- **PAY-02 (P0):** Show the library's own UPI QR with amount; staff mark it verified manually
- **PAY-03 (P1):** Payment gateway on the library's own merchant account: links, UPI and cards, confirmed by signed webhook
- **PAY-04 (P1):** Renew membership and send receipt automatically on confirmed payment
- **PAY-05 (P2):** UPI AutoPay mandates for monthly renewal, opt-in and cancellable
- **PAY-06 (P0):** Digital receipt (PDF and link) with unique sequential number and verification QR
- **PAY-07 (P0):** Reversal and refund with reason and approval; original stays visible
- **PAY-08 (P1):** Student uploads a payment screenshot; it stays unverified until matched or approved
- **PAY-09 (P1):** Reconciliation view: gateway settlements against receipts, with unmatched items
- **PAY-10 (P0):** Security deposit ledger: collected, adjusted, refunded
- **PAY-11 (P0):** Idempotent processing so a repeated webhook or double tap creates one receipt

*(We never collect money into our own account. Settlement goes directly to the library through a licensed payment aggregator.)*

### 6.3 Accounts and day closing
- **ACC-01 (P1):** Expense entry with category, amount, date, mode and bill photo
- **ACC-02 (P2):** Recurring expenses such as rent, electricity, internet and salaries
- **ACC-03 (P0):** Daily cash closing per staff and branch, with difference and note
- **ACC-04 (P1):** Cash handover from staff to owner with acknowledgement
- **ACC-05 (P1):** Branch profit and loss by month
- **ACC-06 (P0):** Export to Excel and CSV for the accountant
- **ACC-07 (P1):** Lock closed periods; later corrections are new entries

**Acceptance Criteria:**
- For any date range, receipts minus reversals and refunds equals the collection report.
- A replayed payment webhook never extends a membership twice.
- Front desk cannot apply a discount beyond its limit without approval.

---

## 7. Functional Requirements: Attendance, Communication and Student App

### 7.1 Attendance and access
- **ATT-01 (P0):** Student scans a rotating branch QR, or staff scan the student's pass
- **ATT-02 (P0):** Validate status, shift, dues and branch; show a clear allow or deny reason
- **ATT-03 (P0):** Manual attendance with staff identity recorded
- **ATT-04 (P1):** Location check as an optional anti-proxy control, with consent
- **ATT-05 (P1):** Offline capture on the desk device and later sync without duplicates
- **ATT-06 (P1):** Auto check-out at shift end, flagged as automatic
- **ATT-07 (P0):** Live occupancy by room and shift
- **ATT-08 (P1):** Overstay, wrong-shift and long-absence alerts
- **ATT-09 (P2):** Optional door controller integration with manual override and fail-safe exit
- **ATT-10 (P1):** Visitor and trial-student entry log

### 7.2 Communication
- **COM-01 (P0):** Templates for welcome, receipt, due, expiry, holiday and seat offer in three languages
- **COM-02 (P0):** Reminder schedule configurable; default 7, 3 and 1 days before, on the day and 3 days after
- **COM-03 (P0):** Channels: one-tap WhatsApp share (P0), WhatsApp Business Platform (P1), push (P1), SMS fallback (P2)
- **COM-04 (P0):** Consent and opt-out per channel; marketing kept separate from service messages
- **COM-05 (P1):** Delivery log with status, cost and retry
- **COM-06 (P1):** Broadcast notices by branch, shift or segment
- **COM-07 (P1):** Quiet hours and frequency caps
- **COM-08 (P1):** Message credit wallet and monthly usage report per library

### 7.3 Student app (installable web app)
- **STU-01 (P1):** OTP login; one student may belong to several libraries, with data kept separate
- **STU-02 (P1):** View plan, seat, validity, dues, receipts and attendance
- **STU-03 (P1):** Pay or renew in a few taps
- **STU-04 (P0):** Show entry QR; scan branch QR
- **STU-05 (P1):** Request seat change, freeze or exit
- **STU-06 (P1):** Raise complaints (Wi-Fi, AC, noise, cleanliness) with photo and track status
- **STU-07 (P1):** Notice board, holiday list and library rules
- **STU-08 (P2):** Study timer, streaks and exam countdown, private by default
- **STU-09 (P2):** Feedback and rating after 30 days
- **STU-10 (P0):** View, correct and request deletion of personal data

### 7.4 Helpdesk and facilities
- **HLP-01 (P1):** Complaint queue with owner, status, due time and resolution note
- **HLP-02 (P2):** Asset register (AC, router, chairs, CCTV) with service reminders
- **HLP-03 (P2):** Staff task checklist for opening, cleaning and closing

**Acceptance Criteria:**
- A valid scan returns a result within 2 seconds on a normal 4G connection.
- Reminders stop as soon as the due is paid.
- Offline entries sync with their original timestamps.

---

## 8. Functional Requirements: Growth, AI, Reports and Platform Admin

### 8.1 Leads and growth
- **LEAD-01 (P1):** Enquiry capture from walk-in, call, web page and QR, with source
- **LEAD-02 (P1):** Pipeline: new, contacted, trial, converted, lost with reason
- **LEAD-03 (P1):** Follow-up reminders for staff
- **LEAD-04 (P1):** Public page per branch with photos, plans, amenities and live availability
- **LEAD-05 (P1):** Trial and day passes with automatic expiry
- **LEAD-06 (P2):** Referral codes and rewards
- **LEAD-07 (P2):** Student marketplace: search nearby libraries, compare and book

### 8.2 Intelligent features
*(AI suggests; a person decides anything involving money or access. Assistant computes from DB queries, shows filter used, and refuses out-of-role data.)*
- **AI-01 (P2):** Drop-off risk list from attendance decline and payment delay, showing the reason
- **AI-02 (P2):** Owner assistant for questions in Marathi, Hindi or English, read-only and permission-aware
- **AI-03 (P1):** Register photo to member list, with mandatory review of every row
- **AI-04 (P2):** Payment screenshot reading to pre-fill reference and amount; never auto-confirms
- **AI-05 (P2):** Pricing and shift suggestions from occupancy patterns
- **AI-06 (P2):** Drafted notices and replies for staff approval

### 8.3 Reports and dashboard
- **RPT-01 (P0):** Home screen: present now, vacant seats, collected today, dues, expiring in 7 days
- **RPT-02 (P0):** Collections by date, mode, staff, plan and branch
- **RPT-03 (P0):** Dues ageing and expiry list with bulk reminder
- **RPT-04 (P1):** Seat-hour occupancy by shift, room and seat type
- **RPT-05 (P1):** Admissions, renewals, exits and retention by month
- **RPT-06 (P1):** Staff activity and reversal report
- **RPT-07 (P1):** Daily summary to the owner on WhatsApp or push

### 8.4 Staff management
- **STF-01 (P0):** Invite staff by mobile, assign role and branch, revoke instantly
- **STF-02 (P0):** Individual logins; sessions listed and removable
- **STF-03 (P2):** Staff attendance and shift roster

### 8.5 Platform admin (our team)
- **ADM-01 (P0):** Create, suspend and close tenants; manage trials
- **ADM-02 (P1):** SaaS plans, seat limits, subscription invoices and renewal
- **ADM-03 (P1):** Feature flags per tenant
- **ADM-04 (P1):** Support access with owner consent, expiry and full audit
- **ADM-05 (P0):** Health dashboard: errors, webhook failures, message delivery, sync backlog
- **ADM-06 (P0):** Full data export and verified deletion when a tenant leaves

---

## 9. Business Rules, States and Edge Cases

### Membership States (8 states + Blocked)
`Enquiry` -> `Pending` -> `Active` -> `Expiring` (ends in 7 days) -> `Grace` (seat still held) -> `Expired` (seat released).
Also: `Active` <-> `Frozen` (paused), `Active/Grace` -> `Exited` (deposit settled), and `Blocked` (from any state with recorded reason).

### Default Rules (configurable per library)

| ID | Rule | Default |
| :--- | :--- | :--- |
| **BR-01** | Expiring window before end date | 7 days |
| **BR-02** | Grace period after expiry | 3 days |
| **BR-03** | Entry during grace | Allowed with a due warning |
| **BR-04** | Seat hold during online payment | 10 minutes |
| **BR-05** | Renewal start date | Day after current expiry, not payment date |
| **BR-06** | Late rejoin start date | Payment date |
| **BR-07** | Month-end joining dates | Use the last day of shorter months |
| **BR-08** | Freeze | Extends expiry by frozen days; seat retention is a library choice |
| **BR-09** | Seat change price difference | Pro-rata on remaining days |
| **BR-10** | Deposit refund | Deposit minus dues and recorded damages, on owner approval |
| **BR-11** | Rounding | Nearest rupee, shown on the receipt |

### Edge Cases
- **Money debited, no confirmation:** Keep pending, query gateway, never ask to pay twice without warning.
- **Payment arrives after seat hold expired:** Record payment, offer another seat or refund.
- **Same payment reference entered twice:** Block and show earlier receipt.
- **Overnight shift crosses midnight:** Attendance belongs to shift's start date.
- **Two memberships in one branch:** Allow only if shifts do not overlap.
- **Student forgets phone:** Staff mark entry manually.
- **Staff phone offline:** Queue entries; server resolves conflicts and flags them.
- **Shift timing changes mid-plan:** Preview affected members and conflicts before saving.
- **Branch closes for holiday/repair:** Owner can extend validity in bulk, with audit.
- **Staff member leaves:** Revoke sessions at once; keep past actions attributed.

---

## 10. Screens, Information Architecture & UX Rules

- **Owner & staff app bottom tabs:** `Home`, `Members`, `Seats`, `Money`, `More`.
- **Frequent tasks:** At most 3 taps from Home.
- **4 Mandatory states:** Loading, Empty, Error, Offline on every screen.
- **Status vocabulary:** Active (green), Expiring & Grace (amber), Expired/Blocked/Overdue (red), Pending (blue), Frozen/Exited (grey). Color is never the only signal.
- **One primary action per screen:** Full-width thumb-reach CTA (`>= 44px` touch targets, `>= 16px` body text).
- **Languages:** Marathi, Hindi, English equal (`Noto`/Devanagari friendly, extra line-height, no clipped labels).
- **Indian formats:** `₹1,50,000`, `02 Dec 2026`, `12-hour AM/PM`.
- **Sync visibility:** Small chip (`Synced`, `3 waiting`, `Offline`). Offline receipts marked provisional until server confirms number.
- **Home screen KPIs:** Five numbers only: present now, vacant seats, collected today, dues, expiring in 7 days (each opens a filtered list).

---

## 11. Data Model & Integrity Rules

### Core Entities
`Tenant`, `Branch`, `User`, `RoleAssignment`, `Member`, `ConsentRecord` (append-only), `Document` (masked, restricted), `Room`/`Seat`, `Shift`, `Plan` (versioned), `Subscription`, `SeatAllocation`, `Locker`/`LockerAllocation`, `Invoice`, `Payment` (immutable once confirmed), `PaymentApplication`, `Receipt` (sequential per series), `Adjustment` (discounts/reversals/refunds), `DepositLedger`, `Attendance` (with `client_id` deduplication), `Expense`, `CashClosing`, `Lead`/`FollowUp`, `Message`, `Ticket`/`Asset`, `AuditLog` (append-only).

### Integrity Rules
- Database exclusion constraint prevents overlapping seat allocations (overnight shifts stored as two time ranges).
- Money is stored in **paise as integers**.
- Invoice balance = lines minus applied payments and approved adjustments.
- Times stored in UTC and displayed in branch time zone.
- Gateway event ID and attendance client ID are unique.

---

## 12. Architecture, APIs, NFRs & DPDP Compliance

- **Modular Monolith + 4 Apps:** Owner/Staff PWA (offline desk queue), Student PWA, Public branch pages, Platform Admin (desktop).
- **REST API (`/v1`):** `/auth`, `/branches`, `/shifts`, `/plans`, `/members`, `/seats`, `/allocations`, `/invoices`, `/payments`, `/receipts`, `/attendance`, `/messages`, `/reports`, `/webhooks`, `/admin`. Write ops accept an `Idempotency-Key`.
- **NFR Targets:**
  - `NFR-01` Home loads `< 3s` on mid-range Android 4G; `NFR-02` 95% API `< 500ms`.
  - `NFR-03` 99.5% pilot / 99.9% GA uptime; `NFR-04` RPO `<= 15m`, RTO `<= 4h`.
  - `NFR-06` Scale to 1,000 branches & 200,000 active members; `NFR-07` 50 req/s scan bursts.
  - `NFR-08` Desk attendance & cash entry work full day offline.
  - `NFR-10` EN/MR/HI with no hard-coded text; `NFR-11` WCAG 2.1 AA; `NFR-14` Full owner data export anytime.
- **DPDP Rules 2025 (effective 13 May 2027):** Built into MVP—clear purpose notice & consent withdrawal, verifiable parental consent under 18 (no tracking/marketing for minors), Aadhaar optional & masked, signed expiring document links, 72-hour breach runbook, append-only audit log.

---

## 13. Pricing, Success Metrics & Release Roadmap

- **Pricing Hypotheses (per branch/month):** Starter `₹299` (60 seats), Growth `₹699` (200 seats), Pro `₹1,199` (unlimited), 30-day trial, 2 months free on yearly.
- **North-Star Metric:** Weekly active branches recording all admissions & collections (`80%` target).
- **5-Phase Roadmap:** Discovery (Weeks 1–3) -> **MVP Build (Weeks 4–13, all P0 items)** -> Pilot (Weeks 14–19, 5 libraries) -> Launch Build (Weeks 20–29, P1 items) -> Growth (Week 30+, P2 items).
- **9 Go-Live Acceptance Tests:** Cross-tenant isolation, concurrent booking race, ledger-to-receipt parity, permission matrix, lifecycle date math, 500-member import parity, backup/restore, Marathi unassisted flow, and minor admission blocked without guardian consent.
