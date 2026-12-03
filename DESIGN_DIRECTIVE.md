# StudySpace OS — UI/UX Design Directive

> **Binding Direction:** Every frontend change in `lab2/` must follow this directive. Keep Desktop and Mobile in sync, reuse the shared primitives below, and never introduce ad-hoc boxed layouts or raw formatting.

---

## 1. Desktop & Mobile Parity (One Product, Adaptive Layout)
- Every feature, filter, live count, formatted date/duration, summary metric, and detail interaction (`MobileDetailSheet`, `Drawer`, `ReceiptModal`) must work identically on **Desktop (`1440×900`)**, **Tablet (`768×1024`)**, and **Mobile (`390×844`)**.
- Never upgrade Mobile while leaving Desktop on raw dates, enums, or missing click-to-inspect behavior.

---

## 2. Two-Surface Rule & Elevation Discipline (Zero Borderitis)
- **Allowed surface levels (`Section`):**
  1. `plain` — Open `#F8FAFC` page canvas with vertical spacing (`24px` between sections, `8–12px` within them). Headings, filter chips, and summary strips sit directly on the page.
  2. `card` — Single `1px` border (`border-[#E2E8F0]`), `rounded-2xl`, `bg-white`, **zero shadow** (`shadow-none`). Use only for standalone actionable forms or alerts. Never nest a card inside another card.
  3. `bleed` — Edge-to-edge on phones (`-mx-4 border-y`), transitioning to a single `1px` `sm:rounded-2xl sm:border` container on `sm+` / Desktop. Use for all operational lists and tables.
- **Shadows are for floating overlays only:** `MobileDetailSheet`, `Drawer`, `ModalShell`, `Dropdown` popovers, and toasts.

---

## 3. Mandatory Shared Primitives (No Ad-Hoc Duplicates)
Always import from `src/components/ui/` instead of hand-rolling controls:

| Role | Component | Rules |
|---|---|---|
| **List & Status Filters** | `FilterChips` (`src/components/ui/FilterChips.tsx`) | Use across **all** list/queue filters on both Desktop and Mobile (`All 6`, `UPI 3`). Scrollable with hidden scrollbar on mobile, wrapping cleanly on desktop. Never build ad-hoc pill/tab filter bars. |
| **Search** | `SearchInput` (`src/components/ui/SearchInput.tsx`) | Filled `#F1F5F9` surface, borderless until focus, zero shadow. |
| **Selects & Menus** | `SelectDropdown` / `Dropdown` (`src/components/ui/Dropdown.tsx`) | Single `ChevronDown`, invisible native `<select>` overlay, `min-h-[44px]` mobile height. Never leave raw `<select>` tags on light-mode pages. |
| **KPI Summary Strip** | `SummaryBar` (`src/components/ui/SummaryBar.tsx`) | Single hairline-divided bar. Neutral ink by default; semantic color (`bad` / `warn`) reserved strictly for values needing attention. |
| **Mobile Record Rows (`< lg`)** | `RecordRow` (`src/components/ui/RecordRow.tsx`) | `72px` two-line rows (`40px` avatar or avatar-free for text-led logs), inset hairline divider, sentence-case `dot + word` status, top-right bold `tabular-nums` key metric, at most **1 compact primary action** (with `44px` expanded hit area). Healthy/read-only rows stay quiet (no button). |
| **Detail & Destructive Actions** | `MobileDetailSheet` (`src/components/ui/MobileDetailSheet.tsx`) | Row tap opens the detail sheet (or `Drawer` / `ReceiptModal`). Secondary and destructive actions live behind `More actions` + inline confirm step, respecting RBAC (`hasUserPermission`) and `OwnerPinPromptModal`. |

---

## 4. Typography, Color & Humanized Formatting
- **Theme:** Light Mode (`Daylight Reception`) is the mandatory default; dark styles must use scoped `dark:` variants only.
- **Type & Numerals:** `Inter` / system sans for prose (`>= 11px` minimum), `tabular-nums` for all currency (`₹`), timestamps, and counts; `font-mono` reserved for seat/receipt/branch codes (`S-012`, `APX-2041`).
- **Humanized Values (`src/lib/domain/formatters.ts`):**
  - Never render raw ISO dates (`2026-10-20`), raw enums (`BANK_TRANSFER`, `OVERDUE` in ALL CAPS), or raw minute dumps (`+72759m`).
  - Use `formatShortDate`, `formatShortDateTime`, `formatDayGroupLabel` (`Today`, `Yesterday`), `formatRelativeMembershipEnd` (`3 days left`, `Ends 20 Oct`), `formatCompactDuration` (`1h 30m`, `2d 4h`), and `formatPaymentMethodLabel`.
- **Forbidden Glyphs & Copy:** Never insert literal `·` or `→` glyphs in UI text nodes; separate inline context items with `RecordRow` CSS dot dividers. Use calm operational copy (`Overstay`, `Past shift`, `Action needed`).
- **Touch Targets & Overflow:** Minimum `44×44px` interactive hit areas everywhere and `0px` horizontal document overflow from `360px` upward.
