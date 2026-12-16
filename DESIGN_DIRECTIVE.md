# StudySpace OS — Design Directive (Canonical UI/UX Standard)

> **Binding Standard:** Updated Dec 10, 2026 (`5307bf5` audit). This document is the single visual and interaction standard for `lab2/` across phone (`360px`/`390px`), tablet portrait (`768px`), tablet landscape (`1024px`), and desktop (`1280px` / `1440px`), in both light and dark modes. Also incorporates **List Page Anatomy** (`Payments`, `Attendance`, `Expenses`).

---

## 1. Design Character & 10 Rules That Decide Most Disputes

StudySpace OS must feel **calm, exact, quick, and honest** — closer to a well-made banking or accounting tool than a colourful dashboard:

1. **One fact, one place.** A number or status appears once on a screen. Never duplicate counts in banners, chips, subtitles, and badges.
2. **One primary action per screen or sheet**, and it is the only filled accent button (besides the mobile `+` FAB).
3. **Colour carries meaning, not decoration.** Teal (`--accent`) is the action colour. Red (`--bad`), amber (`--warn`), green (`--ok`), and blue (`--info`) are status only. Everything else is neutral.
4. **Two surfaces only:** the page (`bg-page`), and one bordered container (`bg-surface border border-line`) when a group needs it. Never nest a card inside a card.
5. **Lists are rows, not cards.** Phone rows are two lines (`64px` min), divided by hairlines, with one key figure on the right. Desktop tables sit directly on the page background (no outer rounded card).
6. **Status is a dot plus a word**, never colour alone.
7. **Space is the separator.** Prefer whitespace and a `1px` hairline (`border-line`) over boxes.
8. **Numbers align.** `tabular-nums` everywhere a digit sits in a column. **Never use `font-mono` for money or counts** — monospace is reserved strictly for codes (`R-0412`, `S-012`, `APX-2041`).
9. **Every state is designed:** loading (matching row skeletons, 3–5 rows, 1.6s pulse), empty (no data yet vs filtered), error (inline retry), offline (`Updated X min ago` + disabled network actions), no permission.
10. **Tokens, not literals.** No hex colour (`bg-[#...]`, `text-[#...]`), pixel radius (`rounded-[...]`), or pixel font size (`text-[...px]`) inside components.

---

## 2. CSS Tokens & Tailwind v4 `@theme inline` (`src/app/globals.css`)

Expose semantic variables via `:root`, `.dark`, and `@theme inline` (paired with `@custom-variant dark (&:where(.dark, .dark *));`) so classes like `bg-surface`, `text-fg`, `border-line`, `rounded-control` switch themes automatically without `dark:` utility pairs or `html.dark ... !important` overrides.

### Colour Tokens & Contrast
- `--bg-page`: `#F5F7FA` (dark `#0B1120`) -> `bg-page`
- `--surface`: `#FFFFFF` (dark `#111827`) -> `bg-surface`
- `--surface-sunken`: `#F1F5F9` (dark `#1E293B`) -> `bg-sunken`
- `--line`: `#E2E8F0` (dark `#1E293B`) -> `border-line`
- `--line-strong`: `#CBD5E1` (dark `#334155`) -> `border-line-strong`
- `--fg`: `#0D2137` (dark `#E2E8F0`) -> `text-fg` (15.2:1 / 14.4:1)
- `--fg-2`: `#475569` (dark `#CBD5E1`) -> `text-fg-2` (7.6:1 / 12.0:1)
- `--fg-3`: `#5B6B78` (dark `#94A3B8`) -> `text-fg-3` (5.1:1 on page, 6.9:1 on surface; replaces `#64748B`/`#94A3B8` on light)
- `--accent`: `#00796B` (dark `#2DD4BF`) -> `bg-accent`, `text-accent`, `ring-accent` (5.3:1 on white, fixes `#00A896` 2.98:1 WCAG failure)
- `--accent-hover`: `#006358` (dark `#5EEAD4`) -> `bg-accent-hover`
- `--accent-soft`: `#E6F7F5` (dark `rgb(45 212 191 / .14)`) -> `bg-accent-soft`
- `--on-accent`: `#FFFFFF` (dark `#04201C`) -> `text-on-accent`
- `--brand`: `#00A896` -> Logo, illustrations, dots, large icons **only**. Never text or button fill (`bg-brand`).
- `--navy`: `#0D2137` (dark `#081625`) -> `bg-navy` (Sidebar, active filter chip, toast)

### Status Tokens (`14%` tint opacity in dark mode)
- `ok`: text `#047857` (dark `#6EE7B7`), tint `#ECFDF5` (`rgb(16 185 129 / .14)`), dot `#10B981` — Active, paid, available, on time
- `warn`: text `#B45309` (dark `#FCD34D`), tint `#FFFBEB` (`rgb(245 158 11 / .14)`), dot `#F59E0B` — Expiring, partial, grace period
- `bad`: text `#B91C1C` (dark `#FCA5A5`), tint `#FEF2F2` (`rgb(239 68 68 / .14)`), dot `#EF4444` — Overdue, dues, overstay, errors
- `info`: text `#1D4ED8` (dark `#93C5FD`), tint `#EFF6FF` (`rgb(59 130 246 / .14)`), dot `#3B82F6` — Occupied, informational
- `neutral`: text `#475569` (dark `#CBD5E1`), tint `#F1F5F9` (`rgb(148 163 184 / .14)`), dot `#94A3B8` — Ended, blocked, inactive, **and payment modes (Cash, UPI, Card, Bank)**

**Strict Colour Rules:**
- **Retire violet/purple** from status & payment-mode badges (`bank` uses `neutral`).
- **Retire the 5 pastel avatar tones** (`teal`, `blue`, `amber`, `purple`, `green`). Avatars use neutral `bg-sunken text-fg-2` on people-led views only (`Students`, `Staff`, profile). Passes, payments, expenses, and attendance rows have **no avatars**.
- **Totals are never red.** Red marks money owed or an exception (`dues`, `past shift`, `overstay`).

---

## 3. Typography, Spacing, Radii, Elevation & Motion

### Typography Roles (Inter everywhere; `font-mono` codes-only)
- `figure-xl`: `28px / 32px`, weight `600` (Desktop summary main figure)
- `figure-lg`: `24px / 28px`, weight `600` (Phone summary main figure)
- `title`: `20px / 28px`, weight `600` (`18px / 24px` sheet title)
- `heading`: `16px / 24px`, weight `600` (Section & dialog titles)
- `row-title` (`text-row`): `15px / 20px`, weight `600` (Record name, table primary cell)
- `body`: `14px / 20px`, weight `400` (Default text, desktop inputs, table cells)
- `secondary` (`text-secondary`): `13px / 18px`, weight `400` (Row second line, labels `500`, descriptions)
- `caption` (`text-caption`): `12px / 16px`, weight `500` (Meta, helper, result line, chip labels)
- `overline` (`text-overline`): `11px / 16px`, weight `600`, `uppercase`, `+0.06em` (Group headers & table column headers **only**)
- Smallest size is `11px` (`overline`). **Zero `10px` text.** Weights `400`, `500`, `600` (`700` only on wordmark). Inputs on phone are `16px` (`text-base`) to prevent iOS zoom. Sentence case everywhere except `overline`.

### Radii (`@theme inline`)
- `rounded-tag` (`6px`): Badges, tags, checkboxes, code chips
- `rounded-control` (`10px`): Buttons, inputs, search, menus, toasts
- `rounded-container` (`16px`): Bordered containers (`Section card`), modals
- `rounded-t-sheet` (`20px`): Bottom sheets & mobile drawer
- `rounded-full` (`9999px`): Filter chips, avatars, status dots, FAB, table status pills

### Elevation (Zero coloured shadows)
- **Level 0:** None (`border-line` hairline only) — page blocks, rows, strips, tables, bottom nav
- **Level 1:** `0 4px 16px rgba(13,33,55,.10)` + `1px` border — menus, popovers, tooltips, FAB
- **Level 2:** `0 12px 32px rgba(13,33,55,.18)` — sheets, modals, toasts
- In dark mode, Level 1/2 rely on `border-line-strong` and one-step lighter surface instead of shadows.

### Icons & Motion
- `lucide-react` outline icons only (`strokeWidth={1.75}`): `20px` nav/headers, `16px` buttons/chips/rows.
- Motion: hover/bg `120ms ease-out`, touch press `scale-[.98] 80ms`, sheet open/close `220ms/160ms`, toast `200ms/150ms`, skeleton `1.6s` pulse. Respect `prefers-reduced-motion`.

---

## 4. Breakpoints, Shell, Layering & Component Specifications

### Responsive Layout Modes
- **Phone (`< 640px`):** Top bar + Bottom nav (`4` destinations + `More`) + FAB (`48px` circle, `bg-accent`, bottom right), `16px` gutter, edge-to-edge rows.
- **Tablet Portrait (`640px–1023px`):** Top bar + Bottom nav + FAB, `24px` gutter, content centred up to `720px` (two columns for forms & dashboard blocks).
- **Tablet Landscape (`1024px–1279px`):** `72px` Navy **icon rail** instead of full sidebar, `32px` gutter, tables appear (`lg:`), content up to `1200px`.
- **Desktop (`>= 1280px`):** Full `256px` Navy sidebar (`#0D2137`), `32px` gutter, content up to `1200px` centred.

### Shell Rules
- **Sidebar / Rail:** `#0D2137` (`bg-navy`), `44px` high nav items (`20px` icon + `14px` label on `xl:`), active item uses translucent `white/12` highlight with a `3px` left `#00A896`/`--accent` bar (no solid teal block or shadow). Navigation order: `Home, Students, Passes, Seats, Attendance, Payments, Expenses, Reports, Settings`. Hide routes the role cannot access. Page title lives in phone TopBar OR desktop `PageHeader` — **never both**.
- **Top bar:** `56px` high, `bg-surface border-b border-line`, no shadow.
- **Bottom nav:** Phone/tablet portrait only; items `>= 44×44px`, `20px` icon over `12px` label, active in `text-accent` with `2px` top bar.

### Z-Index Layers
- `0` page content · `20` sticky headers & table headers · `30` top bar, bottom nav, FAB · `40` mobile sidebar drawer, dropdown menus · `50` sheets, modals, drawers & backdrops · `60` toasts · `70` command palette (`560px`).

### Shared Components (`src/components/ui/`)
- **`Button`:** `primary`, `secondary`, `ghost`, `danger`, `link`. Height: `44px` sheets/forms (`40px` phone header), `36px` desktop (`32px` dense table toolbar). Radius `rounded-control`, text `14/600` (`13/600` compact), `16px` icon `8px` gap. Verb + object labels (`Collect ₹200`, `Add student`). All action buttons use `Button` / `buttonClasses`. Focus: `2px` accent ring with `2px` offset. Icon buttons: `40px` visible with `44px` hit area, `ghost`, `aria-label`.
- **`SearchInput`:** `bg-sunken`, borderless until focus, `44px` phone / `40px` desktop, `16px` phone / `14px` desktop, left search icon, right clear button when non-empty, optional inline `Scan QR` action in `text-accent`.
- **`FilterChips`:** `36px` phone (`44px` hit area) / `32px` desktop, `rounded-full`, `12px` side padding; unselected `bg-sunken text-fg-2`, selected `bg-navy text-white` (dark: `bg-accent text-on-accent`), alert chip first with red dot on `bg-bad-tint text-bad`. Single horizontally scrollable row without wrapping. Labels `<= 12` chars.
- **`Badge` & Status Dots:**
  - In phone lists/rows: `6px` status dot + word in `text-caption` using status text colour, **no background or border**.
  - In tables & detail headers: `22px` high `rounded-full` pill (`text-caption`), tint bg + status text colour + dot + word, **no border**. Payment modes (`Cash`, `UPI`, `Card`, `Bank`) use `neutral`.
- **`SummaryStrip`:** No card/border box; separated by a single bottom hairline (`border-b border-line`). Phone: `~64px` strip (`figure-lg` + `mainLabel` + up to 3 hairline-dot secondary items, tappable for breakdown sheet). Desktop (`lg:`): 3–4 hairline-divided label/number columns (`d-band`), no descriptions.
- **`RecordRow`:** `64px` min height (`56px` single line), `12px` vertical / `16px` horizontal padding, inset `1px border-line` hairline, pressed `bg-sunken`, Line 1 `text-row font-semibold` ellipsis, Line 2 `text-secondary text-fg-3` (CSS dot dividers, **never literal `·` / `●`**), right-aligned `15/600 tabular-nums` key figure (`bad` only for dues/overstay), at most one `link` action on rows needing attention. Group headers `text-overline` sticky.
- **`DataTable`:** Directly on page background (no outer rounded card). Header `40px` high (`text-overline text-fg-3`, `border-b border-line`, sticky `z-20`). Body rows `52px` high (`border-b border-line`, hover `bg-sunken`, no zebra stripes, clickable to open detail drawer). Right-aligned tabular numerals. Actions column: at most one `link` action + `⋯` icon button (always visible on touch, fade-in on row hover on desktop). Show 6–7 columns max; `25` rows/page pagination on reconciled lists.
- **`MobileDetailSheet` / `Drawer` / `ModalShell`:**
  - Phone (`< lg`): Bottom sheet, `rounded-t-sheet`, `bg-surface`, `36×4px` grab handle, title `18/24/600`, max `88dvh`, sticky primary CTA footer, drag-to-dismiss.
  - Desktop (`lg:`): Right-side drawer, `480px` wide (`560px` for forms), full height (`h-dvh`), `border-l border-line`, sticky header/footer.
  - Modals: `400px` confirm / `480px` form, `rounded-container`, Level 2 shadow. Backdrop `bg-navy/50`. Traps focus, closes on `Escape` and backdrop click (unless saving), returns focus. Never stack sheets on sheets.

---

## 5. List Page Anatomy & Formatting Standards

- **Page order (top to bottom):** Top bar (phone) / Page header with title left + 1 primary CTA + `⋯` overflow right (desktop) -> Blocking line (only when work is blocked, e.g. Payments `"Today's closing: not done · Start closing"`) -> Borderless `SummaryStrip` -> Single-row `ControlsRow` (desktop: `260px` search + chips + right-aligned result count & sort; phone: search -> chips -> result/sort line) -> `RecordRow` list or `DataTable`.
- **Attendance module:** Do **not** render an extra overstay alert banner or duplicated heading badge; the `Overstaying N` chip (first chip with red dot) carries the alert count alone alongside the summary strip.
- **Expenses module:** Category breakdown tiles stay out of the main strip (`Total expenses`, `Electricity`, `Broadband` on strip; chips handle category counts; breakdown sheet opens on tap).
- **Formatting (`src/lib/domain/formatters.ts` & `src/lib/money.ts`):**
  - Whole rupees in lists/summaries (`₹1,20,000`), two decimals on receipts/payment detail/exports (`₹1,500.00`).
  - Money owed: `₹600 due` (`bad` tone).
  - Dates: `12 Dec 2026` (omit current year in lists: `12 Dec`), relative only within 14 days (`3 days left`, `Ended 2 days ago`, `Ends today`), 12-hour lowercase `4:10 pm`, duration `2h 18m`, empty `—`.
  - Voice: short, plain words (`dues`, `pass`, `seat`, `check in`), active voice, sentence case, **no `!`, emoji, or literal `•·✓✕→` glyphs in UI text nodes**.
- **Enforcement & Preview:** CI/lint check flags bracketed `#` hex colours, `text-[...px]`, `rounded-[...]`, and `font-mono` on non-code values in `src/`; verify `/dev/kit` (non-production) in Light & Dark modes at `360`, `390`, `768`, `1024`, and `1440px`.
