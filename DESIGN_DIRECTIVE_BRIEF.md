# StudySpace OS — Brief Design Directive

A concise reference for StudySpace OS visual design, tokens, layout, and component rules (distilled from [DESIGN_DIRECTIVE.md](file:///Users/anuraj/Documents/Projects/StudySpace_OS/lab2/DESIGN_DIRECTIVE.md) and [globals.css](file:///Users/anuraj/Documents/Projects/StudySpace_OS/lab2/src/app/globals.css)).

---

## 1. Core Philosophy (10 Rules)

1. **Calm surface, one action color:** Clean white rows on a quiet light canvas; teal (`--accent`) is the primary interactive color.
2. **One primary action per screen:** One filled teal button (`variant="primary"`); secondary actions use sunken grey buttons (`secondary`), outlined buttons (`ghost`), or links (`link`).
3. **Text-led rows, not cards of cards (Two-Surface Rule):** Use hairlines (`border-line`) to separate list rows inside a single flat `Section` container. Never nest bordered cards inside bordered cards.
4. **Night-teal is for moments:** Deep navy-teal (`--night`) is reserved for the hero, sidebar rail, and setup spotlight card—never for regular rows or sheets.
5. **Amber (`--lamp`) is a spark, not a theme:** Used for progress accents, spotlight tour rings, and ending-soon/caution indicators—never for primary buttons or headings.
6. **Sheets/Drawers for quick jobs:** Use bottom sheets (`20px` top radius, `max-h-[88dvh]`) on mobile and side drawers (`480px–560px`) on desktop instead of full-page detours.
7. **Touch & input ergonomics:** Minimum `44×44px` touch targets (`40px–44px` controls on phone), `>= 16px` (`text-input`) form fields on mobile, and explicit `inputMode`.
8. **State is shown twice:** Never rely on color alone—pair semantic color (`ok`, `warn`, `bad`) with a clear text label or status dot (`Badge`).
9. **Designed states on every screen:** Always handle loading skeletons, empty states (1 clear sentence + 1 CTA), inline error retry, offline banner, and permission gates.
10. **Teach once, step back:** Spotlight tips stay concise (max 4 per page), highlight real visible elements, and get out of the way once dismissed.

---

## 2. Color Tokens

All colors must use semantic Tailwind tokens—no raw hex literals (`#...`), no `dark:` overrides on tokenized components, and no raw palette utilities (`bg-emerald-500`, etc.).

| Token | Light | Dark | Purpose |
| --- | --- | --- | --- |
| `bg` / `page` | `#FFFFFF` | `#0B1120` | Main page ground |
| `surface` | `#FFFFFF` | `#111827` | Cards, rows, drawers, inputs |
| `sunken` | `#E8EFED` | `#1E293B` | Secondary buttons, icon tiles, quiet fills |
| `ink` / `fg` | `#0D2137` | `#F8FAFC` | Primary headings and body text |
| `ink-2` / `fg-2` | `#475569` | `#CBD5E1` | Secondary labels and descriptions |
| `ink-3` / `fg-3` | `#5B6B7D` | `#94A3B8` | Captions, hints, overlines |
| `line` | `#E2E8F0` | `#273549` | Hairline dividers and container borders |
| `line-strong` | `#8496AB` | `#55667B` | Input, switch, and ghost button borders |
| `accent` | `#0F766E` | `#2DD4BF` | Primary CTA fills, active states, links |
| `on-accent` | `#FFFFFF` | `#04201C` | Text on `accent` fill |
| `accent-soft` | `#E6F7F5` | `#113236` | Active chips, icon tiles, selected states |
| `lamp` | `#F2B04C` | `#F2B04C` | Spotlight ring, progress spark, setup highlight |
| `night` | `#0D2137` | `#0D2137` | Sidebar rail, setup card, hero surfaces |
| `ok` / `ok-bg` | `#047857` / `#ECFDF5` | `#34D399` / `#0F2922` | Active, paid, positive states |
| `warn` / `warn-bg` | `#B45309` / `#FFFBEB` | `#FACC15` / `#24200E` | Expiring soon, caution banners |
| `bad` / `bad-bg` | `#B91C1C` / `#FEF2F2` | `#FDA4AF` / `#2B1722` | Overdue, destructive actions, errors |

---

## 3. Typography & Radii

- **Fonts:** `--font-sans` (Hanken Grotesk + Devanagari fallback) for UI & body; `--font-display` (Bricolage Grotesque) for display headings (`h1–h3`); `tabular-nums` (`.num-tabular`) for all currency (`₹`), timestamps, durations, and counts; `font-mono` strictly for IDs/codes (`R-0412`, `S-012`).
- **Type Scale:** From `text-welcome` (`32px`), `text-page-title` (`22px`), `text-sheet-title` (`21px`), `text-section` (`17px`), `text-input` (`16px`), `text-row` (`15px`), `text-secondary` (`13.5px`), `text-caption` (`13px`), `text-chip` (`12.5px`), `text-tab` (`11.5px`) down to `text-overline` (`11px`, smallest allowed size).
- **Devanagari (`hi` / `mr`):** Uses `1.6–1.65` line-height on body/rows and `1.35` on headings.
- **Border Radii:** `seat-sm` (`4px`), `seat` / `tag` (`7px`), `control` (`12px`), `tile` (`14px`), `card` / `container` (`16px`), `sheet` (`20px`), `pill` (`99px`).

---

## 4. Layout, Components & Accessibility

- **Shared Primitives (`src/components/ui/`):** Always use `Button`, `Badge`, `PageHeader`, `Section`, `Drawer`, `Dropdown`, `DataTable`, `SummaryStrip`, `ControlsRow`, `FilterChips`, `ModalShell`—no raw `<button>` or native `<select>`.
- **Portaled Overlays:** Menus/dropdowns portal to `document.body` (`z-[65]`, above `z-50` drawers and below `z-[70]` toasts/command palette) so they never clip inside scrolling containers.
- **Responsive Breakpoints:** Verify Light & Dark mode at `360px`, `390px`, `768px`, `1024px` (`72px` tablet icon rail), and `1440px` (`256px` sidebar) with `0px` horizontal overflow and zero hover-only actions.
- **Voice & Formatting:** Plain, respectful wording (`dues`, `pass`, `seat`, `check in`), sentence case, whole rupees in lists (`₹1,20,000`), paise in receipts/details (`₹1,500.00`), no emoji/exclamation marks, and no literal `• · ✓ ✕ →` glyphs in UI text nodes.
- **Automated Gate:** `node scripts/check-design-tokens.mjs` must pass with `0` violations across `src/`.
