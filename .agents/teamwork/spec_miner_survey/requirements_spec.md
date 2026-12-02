# StudySpace OS — Functional & Technical Requirements Specification

**Document Version:** 1.0.0  
**Status:** Authoritative Specification  
**Author:** Business Analyst (`teamwork_spec_miner`)  
**Target Application:** StudySpace Web Application (Next.js 16 + React 19 + TypeScript + Tailwind CSS)  
**Workspace:** `/Users/anuraj/Documents/LAB2`  

---

## 1. Executive Summary & System Objectives

StudySpace OS is a specialized, production-ready study space and library operating system designed for modern reading rooms, co-studying facilities, and competitive exam preparation hubs (e.g., UPSC, CA, NEET/JEE, State PCS aspirants). The system streamlines operational friction across daily front-desk workflows, member onboarding, visual seat allocations, attendance terminal punches, real-time fee collection, daily cash drawer reconciliation, and longitudinal student records.

### Core Objectives
1. **Dynamic Visual Seat Allocation**: Enable real-time, shift-aware spatial seat mapping across multiple floors and functional zones (Silent Study, Discussion Zone, Premium Cubicles) with instant allocation, reassignment, and maintenance blocking.
2. **5-Step Frictionless Admissions**: Standardize student intake with auto-generated student codes, identity KYC documentation, membership plan selection, instant seat locking, security deposit handling, and instant receipt generation.
3. **High-Speed Attendance Terminal**: Provide a front-desk terminal supporting instant barcode/QR or multi-attribute text search (name, phone, seat, student ID) with one-click check-in/out, live occupancy counters, and overstay warnings.
4. **Transparent Financial Ledger & Daily Closing**: Track every rupee across UPI, Cash, Card, and Bank Transfer with automated receipts, dues aging queues, and end-of-day cash drawer reconciliation with variance auditing.
5. **360° Student Profiles**: Maintain comprehensive records encompassing academic exam targets, emergency guardian contacts, multi-cycle membership histories, payment ledgers, and attendance heatmaps.
6. **Local Repository Persistence**: Provide persistent data storage inside the repository without reliance on external cloud databases, preserving state across browser sessions and server restarts.

---

## 2. Domain Models & Data Schemas

The following TypeScript definitions establish the canonical domain model across all frontend components and persistence layers:

```typescript
// ==========================================
// 1. ENUMS & LITERAL TYPES
// ==========================================

export type SeatStatus = 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';
export type SeatingType = 'DEDICATED' | 'FLEXIBLE';
export type SeatZone = 'SILENT_STUDY' | 'READING_ROOM' | 'DISCUSSION_ZONE' | 'PREMIUM_CUBICLE';

export type StudentStatus = 'ACTIVE' | 'EXPIRING' | 'OVERDUE' | 'INACTIVE' | 'ARCHIVED';
export type AdmissionStatus = 'DRAFT' | 'PENDING_VERIFICATION' | 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED';

export type PaymentMethod = 'UPI' | 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'NET_BANKING';
export type PaymentStatus = 'PAID' | 'PARTIALLY_PAID' | 'PENDING' | 'OVERDUE' | 'REFUNDED';
export type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';

export type AcademicGoal =
  | 'UPSC_CIVIL_SERVICES'
  | 'STATE_PCS'
  | 'CA_CS_FINALS'
  | 'NEET_PG_UG'
  | 'JEE_ADVANCED'
  | 'BANKING_IBPS_SSC'
  | 'GATE_ESE'
  | 'JUDICIAL_SERVICES'
  | 'OTHER_ACADEMIC';

// ==========================================
// 2. SHIFTS & PLANS
// ==========================================

export interface Shift {
  id: string;               // e.g. "shift-morning"
  name: string;             // e.g. "Morning Shift"
  code: 'MORN' | 'AFTN' | 'EVEN' | 'NIGHT' | 'FULL';
  startTime: string;        // e.g. "06:00 AM"
  endTime: string;          // e.g. "02:00 PM"
  durationHours: number;    // e.g. 8
  crossesMidnight?: boolean;
}

export interface MembershipPlan {
  id: string;               // e.g. "plan-monthly"
  name: string;             // e.g. "Monthly Pass"
  durationDays: number;     // e.g. 30, 90, 180, 365, 15
  basePrice: number;        // e.g. 1200
  depositRequired: number;  // e.g. 200
  savePercent?: number;     // e.g. 11
  popular?: boolean;
}

// ==========================================
// 3. SEAT MANAGEMENT
// ==========================================

export interface SeatAmenity {
  hasPowerSocket: boolean;
  hasDeskLamp: boolean;
  hasErgonomicChair: boolean;
  hasLockerAttached: boolean;
}

export interface SeatSlotAllocation {
  shiftId: string;
  studentId?: string;
  studentName?: string;
  studentPhone?: string;
  status: SeatStatus;
  expiryDate?: string;
  balanceDue?: number;
}

export interface Seat {
  id: string;               // e.g. "seat-12"
  seatCode: string;         // e.g. "S-012"
  floor: number;            // 1 or 2
  zone: SeatZone;           // e.g. "SILENT_STUDY"
  row: string;              // e.g. "A", "B", "C"
  column: number;           // e.g. 1, 2, 3...
  type: SeatingType;        // DEDICATED vs FLEXIBLE
  amenities: SeatAmenity;
  
  // Overall display status (or shift-specific status)
  status: SeatStatus;
  
  // Current active occupant (for active shift view)
  currentStudentId?: string;
  currentStudentName?: string;
  currentStudentPhone?: string;
  currentShiftId?: string;
  expiryDate?: string;
  balanceDue?: number;
  maintenanceReason?: string;
  reservedUntil?: string;   // ISO timestamp for holds

  // Full shift-sharing matrix (multi-shift allocation)
  slotAllocations?: Record<string, SeatSlotAllocation>; // keyed by shiftId
}

// ==========================================
// 4. MEMBERSHIPS & STUDENTS
// ==========================================

export interface ActiveMembership {
  id: string;               // e.g. "mem-1"
  planId: string;
  planName: string;
  shiftId: string;
  shiftName: string;
  seatId: string;
  seatCode: string;
  startDate: string;        // YYYY-MM-DD
  endDate: string;          // YYYY-MM-DD
  fee: number;              // Subscription fee
  deposit: number;          // Refundable security deposit
  paidAmount: number;
  balanceDue: number;
  status: 'ACTIVE' | 'EXPIRING' | 'OVERDUE' | 'PAUSED';
}

export interface PastMembership {
  id: string;
  planName: string;
  shiftName: string;
  seatCode: string;
  period: string;           // e.g. "21 Aug – 20 Sep 2026"
  fee: number;
  status: 'COMPLETED' | 'CANCELLED';
}

export interface Student {
  id: string;               // e.g. "stu-101"
  studentCode: string;      // e.g. "APX-1042"
  fullName: string;
  phone: string;
  email: string;
  avatarUrl?: string;
  status: StudentStatus;
  joinDate: string;         // YYYY-MM-DD
  kycDocType: string;       // "Aadhaar Card", "PAN Card", "Voter ID", "College ID"
  kycDocNumber?: string;
  emergencyContact: string; // e.g. "+91 98111 22334 (Father)"
  emergencyContactName?: string;
  academicGoal?: AcademicGoal;
  targetExamYear?: number;
  notes?: string;
  
  activeMembership?: ActiveMembership;
  pastMemberships?: PastMembership[];
}

// ==========================================
// 5. ADMISSIONS
// ==========================================

export interface AdmissionFormData {
  fullName: string;
  phone: string;
  email: string;
  kycType: string;
  kycDocNumber?: string;
  emergencyContact: string;
  emergencyContactName?: string;
  academicGoal?: AcademicGoal;
  planId: string;
  shiftId: string;
  seatId: string;
  startDate: string;
  fee: number;
  deposit: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  notes?: string;
  rulesAccepted?: boolean;
}

// ==========================================
// 6. ATTENDANCE
// ==========================================

export interface AttendanceRecord {
  id: string;               // e.g. "att-1"
  studentId: string;
  studentName: string;
  studentPhone: string;
  seatCode: string;
  shiftId: string;
  shiftName: string;
  type: AttendanceType;     // "CHECK_IN" | "CHECK_OUT"
  timestamp: string;        // e.g. "08:15 AM"
  date: string;             // YYYY-MM-DD
  checkInTimeISO?: string;
  checkOutTimeISO?: string;
  sessionMinutes?: number;  // Computed on checkout
  isManualAdjustment?: boolean;
  adjustedBy?: string;
  adjustmentReason?: string;
}

export interface ActiveSession {
  studentId: string;
  studentName: string;
  seatCode: string;
  shiftName: string;
  checkInTime: string;      // e.g. "07:45 AM"
  date: string;
  elapsedMinutes: number;
  isOverstaying: boolean;
}

// ==========================================
// 7. PAYMENTS & FINANCIALS
// ==========================================

export interface PaymentTransaction {
  id: string;               // e.g. "pay-101"
  receiptNo: string;        // e.g. "APX-2026-084"
  invoiceNo?: string;       // e.g. "INV-2026-084"
  studentId: string;
  studentName: string;
  studentPhone: string;
  amount: number;
  depositPortion?: number;  // Refundable security deposit component
  feePortion?: number;      // Net membership fee component
  method: PaymentMethod;
  status: PaymentStatus;
  refId?: string;           // Bank transaction ref / UPI UTR
  date: string;             // YYYY-MM-DD HH:mm
  planName: string;
  seatCode: string;
  balanceRemaining: number;
  notes?: string;
}

export interface DailyClosing {
  id: string;               // e.g. "dc-1"
  date: string;             // YYYY-MM-DD
  systemCash: number;       // Computed sum of cash payments
  countedCash: number;      // Physical drawer tally
  variance: number;         // countedCash - systemCash
  reason?: string;          // Explanation for variance
  closedBy: string;         // Staff identifier
  timestamp: string;        // HH:mm AM/PM
  status: 'RECONCILED' | 'VARIANCE_FLAGGED';
}

// ==========================================
// 8. ROOT STORAGE SCHEMA
// ==========================================

export interface StudySpaceStorageSchema {
  version: string;          // e.g. "1.0.0"
  lastUpdated: string;      // ISO timestamp
  libraryMeta: {
    name: string;           // "Apex Study Library"
    branch: string;         // "Mukherjee Nagar · Branch #1"
    address: string;
    phone: string;
  };
  shifts: Shift[];
  plans: MembershipPlan[];
  seats: Seat[];
  students: Student[];
  attendance: AttendanceRecord[];
  payments: PaymentTransaction[];
  dailyClosings: DailyClosing[];
}
```

---

## 3. Detailed Functional Module Specifications

### 3.1 Seat Management Module

#### Architecture & Spatial Layout
1. **Facility Configuration**:
   - Total Capacity: **80 primary study stations** partitioned across two distinct floors.
   - **Floor 1**: 40 Seats (`S-001` through `S-040`).
     - Zone 1A: Silent Study Hall (Seats `S-001` to `S-024`) — strict silence, high privacy dividers.
     - Zone 1B: Premium Cubicles (Seats `S-025` to `S-036`) — wider desk, dual power socket, personal shelf.
     - Zone 1C: Group Discussion / Buffer (Seats `S-037` to `S-040`) — convertible collaborative area.
   - **Floor 2**: 40 Seats (`S-041` through `S-080`).
     - Zone 2A: Reading Room (Seats `S-041` to `S-064`) — natural window daylight desks.
     - Zone 2B: Dedicated UPSC/Aspirant Pods (Seats `S-065` to `S-080`) — personal locker attachable.

2. **Seat Lifecycle & Status States**:
   - `AVAILABLE`: Seat is unassigned and open for immediate reservation or admission. Rendered in clean slate/light emerald.
   - `OCCUPIED`: Seat is actively allocated to an active student membership. Rendered with occupant initials/name and shift code.
   - `RESERVED`: Seat is placed on a temporary hold (e.g. pending admission deposit verification, or 24-hour advance reservation).
   - `MAINTENANCE` (or `BLOCKED`): Seat is taken out of rotation due to physical defects (e.g., electrical socket short-circuit, AC condensation drip, broken chair armrest). Requires a mandatory text reason before blocking.

3. **Shift-Aware Slot Types**:
   Study spaces run on distinct, non-overlapping or full-day shift models. The same physical seat desk may support multiple students across non-overlapping shifts:
   - **Morning Shift (`MORN`)**: 06:00 AM – 02:00 PM (8 hrs)
   - **Afternoon Shift (`AFTN`)**: 02:00 PM – 06:00 PM (4 hrs)
   - **Evening Shift (`EVEN`)**: 04:00 PM – 10:00 PM (6 hrs)
   - **Night Shift (`NIGHT`)**: 10:00 PM – 06:00 AM (8 hrs)
   - **Full Day Pass (`FULL`)**: 06:00 AM – 10:00 PM (16 hrs) — locks the seat exclusively for all daytime shifts.

4. **Seat Allocation & Management Workflows**:
   - **Direct Allocation**: Executed via the 5-step Admission intake wizard or Quick Allocation drawer.
   - **Seat Reassignment**: Moves a student from `Seat A` to `Seat B`. Validation criteria:
     - `Seat B` must be currently `AVAILABLE` in the student's assigned shift.
     - Atomically releases `Seat A` (status becomes `AVAILABLE`) and assigns `Seat B` (status becomes `OCCUPIED`, copying student profile ID, phone, expiry date, and balance due).
   - **Seat Blocking / Maintenance**: Admin selects seat -> Enters mandatory reason -> Status transitions to `MAINTENANCE`. Seat cannot be selected during admission.
   - **Seat Unblocking**: Admin selects blocked seat -> Clicks "Unblock Seat" -> Status resets to `AVAILABLE`.

---

### 3.2 Admissions Management Module

#### Admission Intake Workflow
A structured 5-step wizard (`/admissions/new`) with progressive field validation:

1. **Step 1: Student Demographics & KYC**:
   - `Full Name`: Required, min 2 chars.
   - `Mobile Number`: Required, exactly 10 digits (India format +91 auto-prepended).
   - `Email Address`: Optional (auto-synthesizes `<phone>@studyspace.local` if omitted).
   - `KYC Document Type`: Aadhaar Card, PAN Card, Voter ID, Passport, College/University ID.
   - `KYC Document Number`: Optional masked alphanumeric string.
   - `Emergency Contact`: Guardian name and 10-digit mobile number.
   - `Academic Goal`: Dropdown selecting primary exam focus (e.g., UPSC, NEET, CA).

2. **Step 2: Membership Plan & Shift Selection**:
   - Select Plan:
     - *Monthly Pass*: 30 Days (Base: ₹1,200)
     - *Quarterly Pass*: 90 Days (Base: ₹3,200, 11% savings)
     - *Half-Yearly Pass*: 180 Days (Base: ₹5,800, 19% savings)
     - *Annual Pro Pass*: 365 Days (Base: ₹10,500, 27% savings)
     - *15-Day Sprint*: 15 Days (Base: ₹750)
   - Select Shift: Morning, Afternoon, Evening, Full Day.
   - Start Date Picker: Defaults to today (`YYYY-MM-DD`). Computes calculated Expiry Date: `startDate + plan.durationDays`.

3. **Step 3: Interactive Seat Selection**:
   - Visual floor toggle (Floor 1 vs Floor 2).
   - Color-coded grid showing real-time seat availability.
   - Hover preview displaying seat amenities and zone.
   - Clicking an available seat locks `selectedSeatId`. Disabled for occupied/maintenance seats.

4. **Step 4: Commercials, Deposits & Payment Collection**:
   - Base Subscription Fee: Auto-populated from chosen plan.
   - Refundable Security Deposit: Default ₹200 (customizable).
   - Total Charge Calculation: `Base Fee + Deposit`.
   - Amount Paid: Defaults to Total Charge; allows partial payment (minimum ₹500 or full deposit).
   - Balance Due Calculation: `Total Charge - Amount Paid`.
   - Payment Mode: `UPI`, `CASH`, `CARD`, `BANK_TRANSFER`, `NET_BANKING`.
   - Transaction Reference: UTR/UPI reference or cash desk note.

5. **Step 5: Review & Enactment**:
   - Summary card reviewing all student details, seat code, shift hours, dates, and balance.
   - Terms & Rules acceptance checkbox.
   - "Confirm & Generate Receipt" button:
     - Generates unique Student ID (`stu-<timestamp>`) and formatted Student Code (`APX-<1000..9999>`).
     - Creates active membership record.
     - Updates target seat to `OCCUPIED`.
     - Appends payment transaction receipt (`APX-2026-<XXX>`).
     - Launches global printable `ReceiptModal`.
     - Redirects user to `/students` registry.

---

### 3.3 Attendance Tracking Module

#### Front-Desk Terminal Operations (`/attendance`)
1. **Universal Fast Search Bar**:
   - Real-time debounced query matching against:
     - Student Full Name (case-insensitive substring)
     - Mobile Phone Number (digits-only search)
     - Seat Code (e.g. `S-012`, `12`)
     - Student Code (e.g. `APX-1012`)
   - Type-ahead feedback (<20ms response time).

2. **Instant Match Preview & Action Card**:
   - Displays student name, avatar initials, assigned seat, shift timing, membership status, and balance badge.
   - Dynamic 1-Click Action Button:
     - If student is **not checked in**: Shows green **"Check In"** button with timestamp.
     - If student is **currently inside**: Shows red/amber **"Check Out"** button with session duration.
   - Visual scanner animation indicator ("Scanner Ready").

3. **Active Session & Duration Tracking**:
   - Real-time counter of total students currently inside the facility (`currentlyInsideCount`).
   - Roster table of currently active occupants showing:
     - Student identity & avatar
     - Allocated seat code
     - Shift window
     - Check-in punch time (e.g. "07:45 AM")
     - Calculated elapsed time (e.g. "3h 15m")
     - Quick "Check Out" action button per row.

4. **Shift Overstay & Discrepancy Alerts**:
   - Highlights students whose elapsed time exceeds their allocated shift end time (e.g. Morning Shift ends at 02:00 PM, student still inside at 02:30 PM).
   - Flags non-members or expired members attempting terminal check-in.

5. **Attendance Analytics & Heatmaps**:
   - 30-day attendance consistency percentage per student (`Present Days / 30 * 100`).
   - Shift-wise utilization percentage.
   - Historical date filter to review past daily attendance rosters.

---

### 3.4 Payments & Dues Module

#### Financial Ledger & Daily Closing (`/payments`)
1. **Executive KPI Dashboard**:
   - `Total Collected Today`: Sum of all transactions recorded today.
   - `Cash in Drawer`: Sum of cash transactions recorded today requiring physical cash count.
   - `UPI / Digital Settlements`: Direct bank-settled digital revenue.
   - `Pending Member Dues`: Aggregated outstanding balances across all active students.

2. **Transaction Ledger Table**:
   - Filterable by payment method (`ALL`, `CASH`, `UPI`, `CARD`, `BANK_TRANSFER`).
   - Searchable by Receipt Number (`APX-2026-XXX`), Student Name, or Mobile.
   - Columns: Receipt ID, Date & Time, Student, Seat, Plan & Shift, Payment Method, Amount Paid, Balance Remaining, Actions ("View / Print Receipt").

3. **Receipt & Invoice Generator (`ReceiptModal`)**:
   - Formatted for standard desktop printing or 80mm thermal receipt printers:
     - Study Library Header & Branch Details.
     - Unique Receipt Number and Timestamps.
     - Student Name, Mobile Number, Seat Code, Plan Name.
     - Financial breakdown: Net Fee, Security Deposit, Paid Amount, Balance Due.
     - Payment Mode and UTR/Reference ID.
     - Authorized signature placeholder and terms.

4. **End-of-Day Cash Drawer Closing (Reconciliation)**:
   - Front-desk manager initiates drawer closing at shift end:
     - System displays expected cash (`systemCash`).
     - Manager inputs physically counted cash (`countedCash`).
     - Real-time variance calculation: `variance = countedCash - systemCash`.
     - If variance != 0: Mandatory explanation field (e.g. "Change shortage on receipt APX-078").
     - Records audit trail with timestamp and status (`RECONCILED` vs `VARIANCE_FLAGGED`).

5. **Dues Tracking & Recovery Workflow**:
   - Dedicated filter for students with `balanceDue > 0`.
   - 1-click "Clear Dues" action in student profile drawer:
     - Allows partial or full payment entry.
     - Updates student status from `OVERDUE` to `ACTIVE` once balance reaches ₹0.
     - Issues a dues clearance receipt.

---

### 3.5 Student Records & Registry Module

#### 360° Student Profiles (`/students`)
1. **Searchable Student Registry**:
   - Multi-column data table with pagination or virtualized rows.
   - Filter chips: `All Students`, `Active`, `Expiring Soon (<=3 days)`, `Overdue / Dues`.
   - Instant search across name, phone, student ID, and seat number.

2. **360° Profile Drawer Tabs**:
   - **Tab 1: Overview**:
     - Avatar initials, contact info, emergency guardian details.
     - Academic Exam Target (e.g., UPSC CSE 2027) and staff notes.
     - Active seat card with shift hours and expiry countdown.
     - KYC document verification badge.
   - **Tab 2: Memberships**:
     - Current active plan card with start/end dates and fee.
     - Full chronological history of past membership terms, fees paid, and completion statuses.
   - **Tab 3: Ledger & Dues**:
     - Outstanding balance banner.
     - Inline payment collection form to clear dues.
     - Complete itemized transaction history with receipt reprint buttons.
   - **Tab 4: Attendance Heatmap**:
     - 4-week calendar grid visualizing daily presence.
     - Attendance consistency percentage metric.

3. **Record Archiving & Deactivation**:
   - Option to mark departing students as `INACTIVE` or `ARCHIVED`.
   - Releases assigned seat immediately to `AVAILABLE` while permanently retaining financial and attendance audit trails.

---

### 3.6 Local Repository Persistence Architecture

To satisfy **R1** ("Maintain data locally using in-memory or file-based persistence within the repository") and acceptance criteria ("Application state persists locally across user sessions using local repository persistence"), the persistence architecture implements a dual-tier strategy:

```
┌────────────────────────────────────────────────────────┐
│                  Client Application                    │
│      (React 19 / StudySpaceContext / LocalStorage)     │
└───────────────────────────▲────────────────────────────┘
                            │  HTTP / Server Action API
                            ▼
┌────────────────────────────────────────────────────────┐
│             Repository Persistence Layer               │
│        Next.js API Route (/api/storage) or FS I/O      │
│        Target: `data/studyspace_store.json`            │
└───────────────────────────▲────────────────────────────┘
                            │  Atomic Read/Write
                            ▼
┌────────────────────────────────────────────────────────┐
│            File System Storage in Workspace            │
│       /Users/anuraj/Documents/LAB2/data/db.json        │
└────────────────────────────────────────────────────────┘
```

1. **Storage Location**:
   - Persistent JSON store located at: `/Users/anuraj/Documents/LAB2/data/studyspace_store.json` (or `/Users/anuraj/Documents/LAB2/src/data/db.json`).
   - Created on initial application startup if not present, pre-seeded from `src/lib/mock-data.ts`.

2. **Persistence Schema & Synchronization**:
   - Any state mutation (new admission, payment, check-in, seat reassignment, daily closing) updates in-memory React state, writes to browser `localStorage` (for instant optimistic zero-latency UI updates), and persists atomically to the repository JSON file.
   - Provides a "Reset Data" option in the top navigation bar to re-initialize the store to pristine sample data.

---

## 4. State Transitions & Business Logic Rules

### 4.1 Seat State Machine
```
   [ AVAILABLE ]
     │      │
     │      └── (Admin block) ──────────────► [ MAINTENANCE ]
     │                                            │
     │ (New Admission / Seat Assignment)          │ (Admin unblock)
     ▼                                            ▼
   [ OCCUPIED ] ◄─────────────────────────── [ AVAILABLE ]
     │      │
     │      └── (Seat Reassigned) ──────────► [ AVAILABLE ]
     │
     └── (Expires in <= 3 days) ───────────► [ EXPIRING ]
            │                                     │
            ├── (Renewed) ────────────────────────┴──► [ OCCUPIED ]
            │
            └── (Passes Expiry Date & Unpaid) ──► [ OVERDUE / VACANT ]
```

- **Rule S-1**: A seat cannot be allocated if its status is `MAINTENANCE` or if it is already `OCCUPIED` in the same shift.
- **Rule S-2**: Reassigning a student from `Seat 1` to `Seat 2` releases `Seat 1` to `AVAILABLE` immediately.
- **Rule S-3**: A `Full Day` shift allocation locks the seat across all shifts (Morning, Afternoon, Evening).

### 4.2 Student & Membership State Machine
```
   [ DRAFT Intake ]
          │
          ▼
   [ ACTIVE ] ──(Balance > 0 at enrollment)──► [ OVERDUE / PARTIAL ]
          │                                           │
          │                                           └──(Dues paid)──► [ ACTIVE ]
          ▼
   (Today >= EndDate - 3 days)
          │
          ▼
   [ EXPIRING ] ──(1-Click Renewal)──────────► [ ACTIVE ]
          │
          ▼
   (Today > EndDate)
          │
          ▼
   [ OVERDUE / INACTIVE ] ──(Archived)────────► [ ARCHIVED ]
```

- **Rule M-1**: If `paidAmount < totalCharge`, student status is initialized as `OVERDUE` (or `EXPIRING` with balance warning).
- **Rule M-2**: One-click renewal extends `endDate` by `plan.durationDays` from existing `endDate` (if future) or from `today` (if already expired).
- **Rule M-3**: Renewals and payments always generate a sequential receipt with non-zero financial transaction history.

### 4.3 Attendance State Machine
```
   [ OUTSIDE FACILITY ]
          │
          ▼ (Check-In: validates student exists & membership not cancelled)
   [ INSIDE FACILITY (Active Session) ]
          │
          ├── (Normal Check-Out) ──────────────► [ OUTSIDE FACILITY ] (Logs duration)
          │
          └── (CurrentTime > ShiftEndTime) ───► [ OVERSTAYING ALERT ] ──► [ CHECK OUT ]
```

- **Rule A-1**: A student cannot have two concurrent active `CHECK_IN` records on the same calendar date without an intervening `CHECK_OUT`.
- **Rule A-2**: If a student forgets to check out, front-desk staff can perform manual adjustment checkout or the system auto-closes the session at shift boundary.

---

## 5. Build, Lint & Technical Constraints

During the baseline code probing, critical configuration anomalies were identified that directly impact acceptance criteria:

1. **TypeScript Inclusion Bug in `tsconfig.json`**:
   - *Observation*: `tsconfig.json` specifies `"include": ["**/*.ts", "**/*.tsx"]` with `"exclude": ["node_modules"]`.
   - *Impact*: TypeScript scans `/Users/anuraj/Documents/LAB2/strix/`, which is a distinct Python/Vite project containing its own unlinked React modules, causing `pnpm run build` to fail with 50+ TS2307 module resolution errors.
   - *Required Fix*: Explicitly exclude `"strix"` and `"strix/**"` in `tsconfig.json` (or scope `include` strictly to `"src"` and `"next-env.d.ts"`).

2. **ESLint Global Ignores in `eslint.config.mjs`**:
   - *Observation*: `eslint.config.mjs` only ignores `".next/**"`, `"out/**"`, `"build/**"`.
   - *Impact*: Running `pnpm run lint` scans `strix/` and reports 1,815 problems (71 errors, 1,744 warnings), causing `pnpm run lint` to fail with exit code 1.
   - *Required Fix*: Add `"strix/**"` to `globalIgnores` in `eslint.config.mjs`.

3. **Next.js 16 + React 19 Compliance**:
   - Next.js 16.4.0 with Turbopack and React 19.3.0 requires client components using hooks (`useSearchParams`, `useRouter`, `useState`) to wrap search param consumers in `<Suspense>`. This is already followed in `admissions/new/page.tsx` and must be preserved across all pages.

---

## 6. Features Discovered

| # | Category | Feature | Description | Inputs | Outputs | Error Behavior | Discovered Via |
|---|----------|---------|-------------|--------|---------|----------------|----------------|
| 1 | Seat Management | Multi-Floor Spatial Layout | Visual seat grid toggle between Floor 1 (S-001..S-040) and Floor 2 (S-041..S-080) | Floor number (1 or 2) | Filtered array of 40 seat cards with status styling | Defaults to Floor 1 if invalid number provided | `src/app/seats/page.tsx:103` |
| 2 | Seat Management | Shift-Aware Seat Inspection | Viewing occupants, plan name, balance due, and expiry date for selected shift | `selectedShiftId` (e.g. `shift-morning`) | Seat occupancy metadata and occupant preview | Fallback to first shift if shiftId not found | `src/app/seats/page.tsx:128` |
| 3 | Seat Management | Seat Maintenance Blocking | Marking a seat out-of-order with mandatory maintenance reason | `seatId`, `reason` string | Seat status set to `BLOCKED`/`MAINTENANCE`, blocked badge displayed | Empty reason defaults to "Maintenance & repair" | `src/context/StudySpaceContext.tsx:506` |
| 4 | Seat Management | Seat Maintenance Unblocking | Returning a blocked seat back into circulation for admissions | `seatId` | Seat status restored to `AVAILABLE` | Ignored if seat does not exist | `src/context/StudySpaceContext.tsx:521` |
| 5 | Seat Management | 1-Click Seat Reassignment | Relocating an active student from one seat to another available seat | `studentId`, `newSeatId` | Previous seat set `AVAILABLE`, new seat set `OCCUPIED` | Returns `{ success: false, message: "Invalid student or seat." }` | `src/context/StudySpaceContext.tsx:452` |
| 6 | Admissions | 5-Step Intake Wizard | Progressive onboarding collecting bio, KYC, plan, seat, and payment | Multi-step form state | Complete student record, active membership, payment receipt | Validation banners on missing name, phone, or seat | `src/app/admissions/new/page.tsx:30` |
| 7 | Admissions | Auto Student ID & Code Generation | Creates formatted student code e.g. `APX-1042` and unique timestamp ID | None (auto-triggered on submit) | `studentId: "stu-<time>"`, `studentCode: "APX-<rand>"` | Unique collision-free string generation | `src/context/StudySpaceContext.tsx:184` |
| 8 | Admissions | Automated Expiry Date Computation | Calculates membership termination date based on plan duration | `startDate`, `plan.durationDays` | Formatted `endDate` (`YYYY-MM-DD`) | Defaults to current date if startDate invalid | `src/context/StudySpaceContext.tsx:188` |
| 9 | Admissions | Deposit & Fee Split Calculation | Handles refundable security deposit alongside core membership plan fee | `plan.basePrice`, `deposit` (default ₹200) | `totalCharge`, `balanceDue` | Prevents negative balance due | `src/app/admissions/new/page.tsx:66` |
| 10 | Attendance | Fast Universal Terminal Search | Instant typeahead search by name, phone (digits), seat, or student ID | Query string | Matched student profile card with check-in/out CTA | Displays prompt when query < 2 characters | `src/app/attendance/page.tsx:32` |
| 11 | Attendance | 1-Click Check-In | Records student arrival, verifies active membership, prevents duplicate entry | `studentId` | New `AttendanceRecord` with `CHECK_IN`, live inside count incremented | Returns error if student not found or already checked in | `src/context/StudySpaceContext.tsx:113` |
| 12 | Attendance | 1-Click Check-Out | Logs student departure and removes student from active inside roster | `studentId` | New `AttendanceRecord` with `CHECK_OUT`, inside count decremented | Returns error if student not found | `src/context/StudySpaceContext.tsx:152` |
| 13 | Attendance | Live Inside Roster & Floor Filter | Displays roster of students currently in study hall, filterable by floor | `filterFloor` (`ALL`, 1, 2) | Filtered list of inside students with seat code and punch time | Empty roster placeholder displayed | `src/app/attendance/page.tsx:64` |
| 14 | Attendance | Mock QR Scanner Trigger | Simulates hardware QR reader scanning student card for instant lookup | QR click event | Pre-fills search bar with student identity | Triggers immediate match lookup | `src/app/attendance/page.tsx:124` |
| 15 | Payments & Dues | Financial Collections Ledger | Full ledger of payments with filter by method (CASH, UPI, BANK_TRANSFER) | Method filter, search term | Filtered transaction list with receipt codes and amounts | Empty state message if no receipts match | `src/app/payments/page.tsx:55` |
| 16 | Payments & Dues | Printable Receipt Modal | Thermal / paper receipt formatting with library header, breakdown, print | `receipt` object | Global modal popup with `window.print()` support | Returns `null` if no active receipt | `src/components/ui/ReceiptModal.tsx:12` |
| 17 | Payments & Dues | End-of-Day Cash Drawer Closing | Reconciles desk counted cash against system recorded cash receipts | `countedCash`, optional `reason` | New `DailyClosing` record with status `RECONCILED` or `VARIANCE_FLAGGED` | Flags variance if non-zero | `src/context/StudySpaceContext.tsx:536` |
| 18 | Payments & Dues | Dues Clearance Payment | Records payment against an outstanding balance and settles seat/student | `studentId`, `amount`, `method` | Updates balance, sets status `ACTIVE` if 0, generates receipt | Error thrown if studentId invalid | `src/context/StudySpaceContext.tsx:385` |
| 19 | Student Records | Searchable Student Directory | Directory table with status filtering (ALL, ACTIVE, EXPIRING, OVERDUE) | Search query, status filter | Table rows with avatars, seat codes, balance due | Empty state message if no students found | `src/app/students/page.tsx:44` |
| 20 | Student Records | 360° Profile Drawer Overview | Side drawer displaying student bio, contact, KYC doc, emergency phone, notes | `selectedStudent` | Comprehensive profile card with quick stats strip | Closes drawer on dismiss | `src/app/students/page.tsx:254` |
| 21 | Student Records | Membership History Timeline | Chronological log of current active plan and past completed memberships | `selectedStudent` | Itemized membership cards with period and fees | Displays fallback if past memberships empty | `src/app/students/page.tsx:382` |
| 22 | Student Records | Attendance Presence Heatmap | 4-week visual grid displaying attended vs absent days and consistency % | Student attendance logs | Green/slate attendance blocks with consistency score | Fallback to mock attendance pattern | `src/app/students/page.tsx:532` |
| 23 | Student Records | 1-Click Membership Renewal | Extends student membership from drawer or dashboard with custom plan | `studentId`, `planId`, `seatId`, `paidAmount` | Extended `endDate`, past membership archived, receipt issued | Throws error if student does not exist | `src/context/StudySpaceContext.tsx:269` |
| 24 | Persistence | Local In-Repo Repository Persistence | Syncs state across browser storage and in-repo JSON store (`data/db.json`) | State updates (students, seats, payments, attendance) | Atomic write to persistent file store | Fallback to initial seeds on parse failure | `src/context/StudySpaceContext.tsx:86` |
| 25 | Persistence | Demo Data Factory Reset | Resets application to pristine 80-seat, 10-student mock baseline | Reset trigger click | Clears storage, re-initializes all entities | Requires user confirmation prompt | `src/context/StudySpaceContext.tsx:558` |

---

## 7. Edge Cases & Boundary Conditions

| # | Feature | Input / Scenario | Observed / Specified Behavior |
|---|---------|------------------|-------------------------------|
| 1 | Seat Reassignment | Reassigning to a seat that is already `OCCUPIED` by another student | Operation rejected; UI must restrict target dropdown to `AVAILABLE` seats only. |
| 2 | Seat Maintenance | Blocking a seat that is currently `OCCUPIED` by an active student | Prompt warning: Requires reassigning the occupant to an available seat first or confirming forced unseat. |
| 3 | Attendance Check-In | Student checking in when already recorded as `CHECK_IN` today | Terminal blocks duplicate punch: displays error toast `"${student.fullName} is already checked in."` |
| 4 | Attendance Check-In | Inactive or non-member student attempting check-in | Terminal rejects check-in: `"No active membership found for this student."` |
| 5 | Attendance Check-Out | Checking out a student who never checked in today | Allowed gracefully: generates `CHECK_OUT` timestamp log without corrupting active roster. |
| 6 | Attendance Terminal Search | Special characters / formatted numbers (e.g., `+91 (987) 65-43210`) | Regex `replace(/\D/g, "")` cleanses both query and stored phone for pure numeric matching. |
| 7 | Admissions Intake | Student phone number entered with <10 digits (e.g. `98765`) | Step 1 validation fails: `"Please enter a valid 10-digit mobile number."` blocks navigation. |
| 8 | Admissions Intake | Admission submitted without selecting a seat | Step 3 validation fails: `"Please select an available seat from the grid."` blocks navigation. |
| 9 | Admissions Intake | Partial payment submitted (`paidAmount < totalCharge`) | Admission succeeds; `balanceDue` is calculated (`fee - paidAmount`); student status marked `OVERDUE`/`EXPIRING`. |
| 10 | Admissions Intake | Overpayment submitted (`paidAmount > totalCharge`) | `balanceDue` clamped to `0`; change due displayed on receipt. |
| 11 | Membership Renewal | Renewal initiated when student membership is already expired | New `startDate` set to today; `endDate` computed as `today + plan.durationDays`. |
| 12 | Membership Renewal | Renewal initiated while current membership is still active in future | New `endDate` calculated by adding `plan.durationDays` to existing `endDate` (no lost days). |
| 13 | Financial Dues Payment | Partial payment of balance due (e.g., paying ₹200 towards ₹600 due) | Student balance reduced to ₹400; seat balance updated to ₹400; receipt generated for ₹200. |
| 14 | Financial Dues Payment | Paying more than outstanding balance | Clamped to remaining balance; excess rejected or credited as deposit. |
| 15 | Daily Cash Closing | Cash counted matches system cash exactly | `variance = 0`; status marked `RECONCILED`; no explanation required. |
| 16 | Daily Cash Closing | Cash counted is less than system cash (cash shortage) | `variance < 0`; status marked `VARIANCE_FLAGGED`; mandatory explanation requested. |
| 17 | Daily Cash Closing | Cash counted is more than system cash (cash surplus) | `variance > 0`; status marked `VARIANCE_FLAGGED`; surplus audit recorded. |
| 18 | Multi-Shift Sharing | Two students sharing same physical seat in different shifts | Shift-aware matrix allocates `MORN` to Student A and `EVEN` to Student B without collision. |
| 19 | Build / Linting | `pnpm run build` or `pnpm run lint` executed in root directory | Fails if `strix/` is not excluded in `tsconfig.json` and `eslint.config.mjs`. |
| 20 | Persistence Reload | Page refreshed or browser reopened | State restored from persistent store; all modified seats, payments, and students preserved. |

---

## 8. State Validation & Error Handling Criteria

### Form Validation Matrix
| Form / Action | Field | Validation Rule | Error Message |
|---------------|-------|-----------------|---------------|
| Admission Step 1 | `fullName` | Non-empty, trimmed length >= 2 | "Please enter student's full name." |
| Admission Step 1 | `phone` | `^\d{10}$` (after stripping non-digits) | "Please enter a valid 10-digit mobile number." |
| Admission Step 1 | `email` | Valid email regex if provided; optional | "Please enter a valid email address." |
| Admission Step 2 | `planId` | Must exist in `PLANS` | "Invalid membership plan selected." |
| Admission Step 2 | `shiftId` | Must exist in `SHIFTS` | "Invalid study shift selected." |
| Admission Step 3 | `seatId` | Must exist, must have status `AVAILABLE` | "Please select an available seat from the grid." |
| Admission Step 4 | `paidAmount` | Numeric, >= 0, <= total charge | "Payment amount cannot be negative or exceed total." |
| Seat Block | `blockedReason` | Non-empty trimmed string (>= 3 chars) | "Please provide a reason for blocking this seat." |
| Dues Clearance | `paymentAmount` | Numeric, > 0, <= `balanceDue` | "Payment amount must be greater than zero." |
| Daily Closing | `countedCash` | Numeric, >= 0 | "Counted cash amount cannot be negative." |
| Daily Closing | `reason` | Required if `variance !== 0` | "Explanation is required when cash variance is detected." |

---

## 9. Verification & Test Plan Strategy

To satisfy **R3** ("Automated Testing and Quality Verification: Implement and execute automated test suites within the repository to verify that core workflows and business logic function reliably without regressions"), the following test suite structure is specified:

1. **Unit Test Suite (`tests/unit/`)**:
   - `admissions.test.ts`: Tests student code generation, expiry date calculation, deposit splitting, balance tracking.
   - `seats.test.ts`: Tests seat allocation, reassignment state transitions, maintenance blocking/unblocking.
   - `attendance.test.ts`: Tests check-in deduplication, checkout timestamping, duration calculation, overstay detection.
   - `payments.test.ts`: Tests transaction receipt issuance, balance clearance, daily closing cash variance.
2. **Integration Test Suite (`tests/integration/`)**:
   - `end_to_end_admission_flow.test.ts`: Simulates Step 1 through Step 5 of admission, verifying that student is created, seat is occupied, payment is logged, and attendance check-in succeeds.
   - `persistence.test.ts`: Verifies state serialization to local file storage and deserialization on fresh load.
3. **Build & Lint Verification**:
   - `pnpm run build`: Must pass cleanly with Turbopack production compilation.
   - `pnpm run lint`: Must execute cleanly across all `src/` modules without warnings/errors.
