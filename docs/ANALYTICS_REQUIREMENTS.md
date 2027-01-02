# StudySpace OS — Analytics Module Requirements (`/analytics`)

Separate operational & strategic intelligence module, distinct from `/dashboard` (live desk focus) and `/reports` (ledger exports, P&L, GST tax).

## 1. Access Control & Privacy
- **Primary Personas:** Library Owner and Branch Manager.
- **Server-Derived Scope:** All queries filter strictly by `session.tenantId` and enforce `branchAccessMode === "LOCKED"` overrides.
- **RBAC:** Requires `REPORTS_FINANCIAL_VIEW` or `LEAD_REPORTS`. Financial revenue/margin/ARPS metrics strip to `null` without `REPORTS_FINANCIAL_VIEW`; enquiry funnel strips to `null` without `LEAD_REPORTS` or when `modules.leads === false`; attendance metrics strip when `modules.attendance === false`.
- **Zero Raw PII:** Analytics payloads expose counts, rates, integer `paise`, member codes (`studentCode`), and masked contacts (`******1234`)—never raw phone numbers or emails.

## 2. Unified Filter Contract
All panels honor a single server-evaluated filter bar (`GET /api/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD&branchId=...&planId=...&shiftId=...`):
- Presets: `Last 7 Days`, `Last 30 Days` (default), `This Month`, `Last 90 Days`, `All Time`, plus custom date pickers (`YYYY-MM-DD`, validated server-side with `400` on invalid range).
- Dimensions: `Branch`, `Plan`, and `Shift` (when `shiftsEnabled`).
- Prior-Period Delta: Headline collections compare the selected `[from, to]` window against the preceding equal-length window.

## 3. Five Analytics Pillars
1. **Space & Seat-Hour Utilization (`RPT-04`):** Full-day `06:00–23:00` hourly check-in heatmap (no evening cutoff), weekday footfall distribution, shift occupancy across active seats (`isActive !== false`), floor/zone occupancy & ARPS (`paise` per active seat), and `RESERVED` vs `FLOATING` / `AC` vs `NON_AC` split.
2. **Attendance & Overstay Patterns:** Total check-ins, mean & median study session duration (minutes), check-in source mix (`QR`, `PIN`, `MANUAL`, `BIOMETRIC`), overstay incident count & average overstay minutes.
3. **Retention, Lifecycle & Silent Churn (`RPT-05`):** 7-day renewal rate, monthly Admissions / Renewals / Exits / Net Growth flow, 6-month join cohorts, and **Silent Churn Risk** (active paid members with zero check-ins in the past 14 days or expiring within 7 days with low attendance).
4. **Enquiry-to-Enrollment Funnel (`LEAD`):** Date- & branch-scoped stage funnel, conversion %, median first-response SLA minutes, source & exam-goal ROI, and ranked lost reasons.
5. **Revenue Mix & Multi-Branch Benchmarking (`P2`):** Payment mode share (`UPI`, `CASH`, `CARD`, `BANK_TRANSFER`), plan revenue yield, and side-by-side branch comparison table (`Active Members`, `Occupancy %`, `Renewal %`, `Collections`, `Net Margin %`, `Overdue Dues`).
