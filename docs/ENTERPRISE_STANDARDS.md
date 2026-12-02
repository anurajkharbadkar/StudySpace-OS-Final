# StudySpace OS — Commercial SaaS Engineering & UI/UX Standards

**Benchmark:** Enterprise SaaS (Salesforce Lightning Design System, Zoho CRM)  
**Scope:** Mandatory rules governing all engineering, UI/UX design, security, and release workflows for StudySpace OS.

---

## 1. Product Philosophy & Commercial Readiness
StudySpace OS is a commercial multi-tenant B2B SaaS product. Every feature must be shipped as a **finished, reliable, zero-surprise workflow**, never as a fragile prototype:
- **Vertical Slice Rule**: No screen is "done" without server-side validation, tenant/RBAC checks, persistence, audit logging, empty/loading/error states, and automated tests.
- **Zero-Mock Production Rule**: No hardcoded counters, static placeholders, or client-only truth. Every dashboard metric, badge, and report must be derived from real persistent records.

---

## 2. Enterprise UI/UX Design Rules (Salesforce / Zoho CRM Standard)
1. **Strict Visual Professionalism**:
   - Zero emojis, zero decorative unicode glyphs (`•`, `✓`, `⚠️`), and zero ambiguous icons anywhere in the UI.
   - Use crisp, standard Lucide icons always paired with clear text labels or explicit `aria-label` attributes.
2. **High-Density Information Architecture**:
   - **360° Record Views** (Zoho/Salesforce pattern): Entity drawers and detail pages must consolidate overview, memberships, financial ledger, and attendance history cleanly in tabbed views without forcing page hops.
   - **Structured Tables**: Clear column headers, consistent alignment, right-aligned monospace tabular numbers (`font-mono tabular-nums`) for all currency, counts, and timestamps.
   - **Semantic Status Pills**: Uniform, restrained color tokens (`ACTIVE` Emerald, `EXPIRING`/`GRACE` Amber, `OVERDUE`/`CRITICAL` Red, `PAUSED`/`ARCHIVED` Slate) with explicit text labels.
3. **Complete Interaction States (All 4 States Required)**:
   - **Loading**: Skeleton loaders or subtle inline spinners that prevent layout shift.
   - **Empty**: Purposeful empty states explaining why nothing is shown and providing a clear primary CTA.
   - **Error**: Actionable, human-readable inline or banner errors with non-destructive form retention and retry options.
   - **Success**: High-contrast confirmation toasts/alerts with direct next-step links (e.g., View Receipt, Send via WhatsApp).
4. **Power-User Ergonomics**:
   - Fast debounced search, keyboard navigation, Global Command Palette (`Cmd+K`), and pre-submit inline form validation.
   - Destructive or financial actions (refunds, seat blocks, daily closing with variance, membership cancellations) require explicit confirmation and mandatory reason capture.

---

## 3. Technical & Architectural Implementation Rules
1. **Server-Side Source of Truth**:
   - All business rules (shift collisions, duplicate phone checks, membership validity, overstay calculations, cash variance math, RBAC permissions) must execute and be enforced on the server.
   - Optimistic UI updates must snapshot prior state and cleanly roll back on HTTP 4xx/5xx responses.
2. **Financial Integrity & Precision**:
   - Store and compute all monetary values strictly in **integer minor units (paise)** (`1 INR = 100 paise`). Never use floating-point arithmetic for money.
   - Payment ledgers and receipts are **append-only**. Never overwrite or delete historical transactions; use explicit refund/reversal entries referencing the original transaction ID.
   - Receipt numbers must be monotonic, deterministic, and unique per tenant/year.
3. **Multi-Tenancy & RBAC Security**:
   - Every database record and API handler must enforce `tenantId` scoping on the server. Cross-tenant access via parameter/ID tampering must fail closed (HTTP 403/404).
   - Enforce Role-Based Access Control (`PLATFORM_ADMIN`, `LIBRARY_OWNER`, `LIBRARY_MANAGER`, `FRONT_DESK_OPERATOR`) on every endpoint and sensitive UI action.
4. **Concurrency & Idempotency**:
   - All competing write operations (seat allocation, reassignment, receipt sequence, check-in/out, daily closing) must execute inside atomic locks/transactions to prevent double-bookings or duplicate entries.
5. **Auditability & Soft Archival**:
   - Sensitive state changes (`SEAT_REASSIGNED`, `SEAT_BLOCKED`, `PAYMENT_RECORDED`, `REFUND_ISSUED`, `DUE_WAIVED`, `DAILY_CLOSING_COMMITTED`, `MEMBERSHIP_PAUSED`, `STUDENT_DEACTIVATED`) must write an immutable `AuditLog` entry (actor, timestamp, entity, before/after diff, reason).
   - Never hard-delete students, seats, or plans that have financial or attendance history; use deactivation/archival states.

---

## 4. Iterative SDLC & Verification Gates
Every sprint deliverable must pass all gates before completion:
1. **Type Safety**: `npx tsc --noEmit` exits 0.
2. **Code Quality**: `pnpm run lint` exits 0 with 0 warnings/errors.
3. **Production Build**: `pnpm run build` succeeds cleanly.
4. **Automated Tests**: `pnpm test` passes 100% across unit, integration, concurrency stress, and tenant-isolation suites.
