# StudySpace OS — Comprehensive Engineering Blueprint & Multi-Tenant Operating System

**Document Version:** 3.0.0  
**Classification:** Authoritative Technical Blueprint & System Architecture  
**Target Platform:** Multi-Tenant SaaS for Independent Study Libraries & Reading Rooms  
**Workspace:** `/Users/anuraj/Documents/LAB2`  
**Date:** November 2026  

---

## 1. System Vision & Product Foundations

StudySpace OS is a specialized multi-tenant operating system purpose-built for independent study libraries, competitive examination reading rooms (*abhyasikas*), and dedicated self-study facilities.

### 1.1 Fundamental Differentiators
1. **Multiplexed Shift Seating**: Unlike general coworking desks or traditional book-lending libraries, study facilities allocate the exact same physical desk across disjoint or overlapping shift sessions:
   - Morning Shift: `06:00 – 14:00`
   - Afternoon Shift: `14:00 – 18:00`
   - Evening Shift: `16:00 – 22:00`
   - Night Owl Shift: `22:00 – 06:00` (crosses midnight)
   - Full Day Pass: `06:00 – 23:59`
2. **Deterministic Shift Collision Prevention**: A 25-cell canonical collision matrix and closed calendar interval math prevent double-booking across shifts and dates.
3. **Absolute Financial Integrity**: Integer minor units (`paise`) eliminate floating-point rounding errors across admissions, partial payments, advance refundable deposits, refunds, operating expenses, and daily cash drawer reconciliation.
4. **Strict Multi-Tenant Isolation**: Two-tier administration (Platform Administration vs. Library Administration) enforcing tenant boundaries at the database and API layer.

---

## 2. Multi-Tenant Architecture & Security Model

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Platform Administration                         │
│   (SaaS Subscriptions, Tenant Provisioning, System Health, Billing)    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
       ─────────────────────────────┴─────────────────────────────
       │                                                         │
       ▼                                                         ▼
┌──────────────────────────────┐          ┌──────────────────────────────┐
│    Tenant A: Apex Library    │          │   Tenant B: Zenith Study     │
│   (Owner, Receptionist)      │          │   (Owner, Staff)             │
│   - Isolated Students        │          │   - Isolated Students        │
│   - Isolated Seats & Shifts  │          │   - Isolated Seats & Shifts  │
│   - Isolated Ledger/Receipts │          │   - Isolated Ledger/Receipts │
│   - Isolated Expenses & Dues │          │   - Isolated Expenses & Dues │
└──────────────────────────────┘          └──────────────────────────────┘
```

### 2.1 Role-Based Access Control (RBAC) Matrix

| Capability | Platform Admin | Library Owner | Receptionist / Staff |
| :--- | :---: | :---: | :---: |
| Provision / Suspend Library Tenants | ✅ | ❌ | ❌ |
| Manage SaaS Subscriptions & Invoicing | ✅ | ❌ | ❌ |
| Configure Shift Timings & Pricing Plans | ❌ | ✅ | ❌ (Read Only) |
| Manage Staff Accounts & Role Grants | ❌ | ✅ | ❌ |
| Record Admissions, Payments & Dues | ❌ | ✅ | ✅ |
| Execute Seat Allocation & Reassignment | ❌ | ✅ | ✅ |
| Record Check-In / Check-Out (Attendance) | ❌ | ✅ | ✅ |
| Issue Security Deposit Refunds | ❌ | ✅ | ❌ (Approval Required) |
| Record Library Operating Expenses | ❌ | ✅ | ✅ (Configurable) |
| Perform End-of-Day Cash Drawer Closing | ❌ | ✅ | ✅ |
| View Financial Reports & Tax Summaries | ❌ | ✅ | ❌ |
| Access Another Library's Data | ❌ | ❌ | ❌ |

---

## 3. Team Structure & Workstream Ownership

```text
               Person 1: Project Lead & Product Manager
                                 │
         ────────────────────────┼────────────────────────
         │                       │                       │
Person 2: UI/UX & Frontend   Person 3: Backend API   Person 5: QA & Testing
         │                       │                       │
         └───────────────┬───────┴───────────────────────┘
                         │
             Person 4: Database & Security
```

* **Person 1 — Project Lead**: Blueprint governance, milestone verification, release readiness.
* **Person 2 — UI/UX & Frontend Specialist**: Dedicated screens (`/memberships`, `/expenses`, `/reports`, `/settings`), interactive tenant switcher, navigation.
* **Person 3 — Backend API Specialist**: Route Handlers (`/api/memberships/pause`, `/api/memberships/resume`, `/api/expenses`, `/api/reports`), audit trails, multi-tenant middleware validation.
* **Person 4 — Database & Security Architect**: Tenant isolation schemas, integer minor units, `SeatAssignment` and `AuditLog` records, cross-library boundary enforcement.
* **Person 5 — QA & Verification Specialist**: Multi-tenant test suites, adversarial security validation, financial reconciliation tests, 100% test pass maintenance.

---

## 4. Execution Plan & Sprints

### Sprint 1: Multi-Tenancy, Auth & Domain Entities (Person 4 & Person 3)
- Update `src/types/index.ts` with `Tenant`, `User`, `UserRole`, `Expense`, `AuditLog`, `SeatAssignment`, `PauseRecord`.
- Update `src/lib/db.ts` to support multi-tenant filtering and scoping (`getTenantDatabase(tenantId)`).
- Create mock tenants: `tenant-apex` (Apex Study Library) and `tenant-zenith` (Zenith Study Hall).
- Implement multi-tenant authorization helper `src/lib/auth.ts` enforcing header/session check.

### Sprint 2: Core Operations Endpoints & Lifecycles (Person 3 & Person 4)
- Implement `/api/memberships/pause` and `/api/memberships/resume`.
- Implement `/api/expenses` (GET, POST).
- Implement `/api/reports` (summary metrics, collections breakdown, occupancy, CSV export strings).
- Implement audit logging on state mutations (`logAuditEvent`).

### Sprint 3: Dedicated Application Screens & UI Controls (Person 2)
- Update `Sidebar.tsx` and `TopNavbar.tsx` with new navigation items and tenant/role switcher.
- Implement `/app/memberships/page.tsx` with status tabs (Active, Expiring, Paused, Overdue) and Pause/Resume modal.
- Implement `/app/expenses/page.tsx` with expense log, category breakdown, and net profit metric.
- Implement `/app/reports/page.tsx` with collection summaries, occupancy, and CSV exports.
- Implement `/app/settings/page.tsx` with library profile, shift hours, plans, and receipt prefix.

### Sprint 4: Verification, Security Testing & Documentation (Person 5 & Person 1)
- Add multi-tenant isolation integration test suite: assert that requests for `tenant-zenith` cannot read or write `tenant-apex` data.
- Add test suites for pause/resume lifecycle, expense accounting, and report generation.
- Verify 100% test pass on Vitest.

