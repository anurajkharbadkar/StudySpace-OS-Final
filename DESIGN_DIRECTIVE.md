# StudySpace OS — Design Directive (Canonical UI & Demo-Pages Specification)

Dec 21, 2026 · Canonical Design Constitution (`lab2/`) · Source of truth for `AGENTS.md`

---

## 1. Purpose, scope and the ten rules

This directive turns the two demo pages (the setup and first-use guide, and the library public page) into rules the whole app can follow, so every screen looks and behaves like them. Values are taken from the demo code, then checked: contrast was computed, and four values were corrected where the demos fell short (section 2.3).

Where this document and the earlier Design Directive differ, this one applies, because it has been tested on working screens. The differences are listed in section 10.4, and architectural reconciliations with the production multi-module Next.js app are documented in **Section 12**.

**Scope**

- Owner and staff app (phone first, laptop second).
- Student app (`/student`, `/student/login`).
- Public library page (`/b/[slug]`, `/b/[slug]/join`, `/b/[slug]/enquire`, `/c/[librarySlug]`).
- Not covered: print layouts (`@media print` receipts/A4), e-mail and WhatsApp templates, and the StudySpace commercial sales website (`/`, `/request-demo`, `/start-trial`, which preserve their commercial SaaS structure while inheriting token and font consistency).

**The ten rules**

| # | Rule | What it means on screen |
| --- | --- | --- |
| 1 | Calm surface, one action colour | White rows on a pale teal-grey ground. Teal is the only colour that means “you can act” |
| 2 | One primary action per screen | One filled teal button. Everything else is a grey button or a text link |
| 3 | Text-led rows, not cards of cards | Lists are separated by hairlines. A card is used once, for the one thing that deserves to stand out |
| 4 | Dark teal is for moments | The night-teal block is used for the page hero and the setup card only |
| 5 | Amber is a spark, not a theme | The lamp amber appears on progress, spotlights and warnings, never as a button or a heading |
| 6 | Sheets, not pages, for small jobs | Adding a student, recording a fee, a menu of actions: a bottom sheet, 20 px top radius |
| 7 | 44 and 48 | Every tap target is at least 44 px; buttons and inputs are 48 px; inputs are 16 px text |
| 8 | State is shown twice | A coloured chip plus a word: “Fee overdue”, never colour alone |
| 9 | Every screen has a designed empty state | One sentence, one button, a faint example of the filled page |
| 10 | Teach once, then step back | Each page shows its intro card once, a tour of four tips at most, then stays out of the way |

## 2. Colour

Every colour is a token. No screen uses a raw hex value, and no component carries its own dark-mode override: dark mode changes the token values only.

### 2.1 Tokens

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `bg` (`--bg-page`) | #FFFFFF | #0B1120 | Page ground behind the app column |
| `surface` | #FFFFFF | #111827 | Rows, cards, sheets, inputs |
| `sunken` | #E8EFED | #1E293B | Quiet fills: grey buttons, tiles, unselected tabs, preview boxes |
| `ink` (`--fg`) | #0D2137 | #F8FAFC | Headings and primary text |
| `ink-2` (`--fg-2`) | #475569 | #CBD5E1 | Body text in rows, labels |
| `ink-3` (`--fg-3`) | #5B6B7D | #94A3B8 | Captions, hints, meta lines |
| `line` | #E2E8F0 | #273549 | Hairlines between rows, card borders |
| `line-strong` | #8496AB | #55667B | Borders of inputs, switches and unselected chips |
| `accent` | #0F766E | #2DD4BF | Primary button, links, active tab, selected state |
| `on-accent` | #FFFFFF | #04201C | Text on the accent fill |
| `accent-soft` | #E6F7F5 | #113236 | Selected chip, intro card, free seat |
| `lamp` | #F2B04C | #F2B04C | Progress spark, spotlight ring, ending-soon seat, setup chip |
| `night` (`--navy`) | #0D2137 | #0D2137 | Hero block, sidebar rail, and setup card ground |
| `night-2` | #132A45 | #081625 | Setup card gradient end |
| `ok` | #047857 | #34D399 | Active, paid, positive text |
| `warn` | #B45309 | #FBBF24 | Ending soon, caution text |
| `bad` | #B91C1C | #F87171 | Overdue, error text |
| `ok-bg` (`--ok-tint`) | #ECFDF5 | #0F2922 | Fill behind an ok chip |
| `warn-bg` (`--warn-tint`) | #FFFBEB | #2A1F0D | Fill behind a warn chip, banners, hold timer |
| `bad-bg` (`--bad-tint`) | #FEF2F2 | #2D1519 | Fill behind a bad chip |

The `lamp` chip uses text `#7A4A00` (`--lamp-ink`) on `warn-bg` in light mode and `#FBBF24` in dark mode.

### 2.2 Where each colour may appear

| Colour | Allowed | Not allowed |
| --- | --- | --- |
| `accent` | Primary buttons, links, selected states, active tab, the progress start | Headings, decoration, big fills outside buttons |
| `lamp` | Progress end, spotlight ring, ending-soon seat, setup chip, lamp illustrations | Buttons, links, body text |
| `night` | Hero and setup card | Page backgrounds, rows, sheets |
| `ok`, `warn`, `bad` | State chips and state text, always with a word | Buttons, backgrounds of whole sections, charts without labels |
| `accent-soft` | Selected chip, intro card, free seat | Row hover, large panels |

### 2.3 Contrast, checked

Ratios were computed from the token values. Text needs 4.5:1, and borders of controls need 3:1.

| Pair | Light | Dark | Verdict |
| --- | --- | --- | --- |
| `ink` on `surface` | 17.1 | 15.1 | Pass |
| `ink-2` on `surface` | 8.1 | 9.5 | Pass |
| `ink-3` on `surface` | 5.2 | 6.6 | Pass |
| `ink-3` on `sunken` | 4.5 | 6.1 | Pass, at the limit: do not use for text under 13 px on `sunken` |
| `accent` on `surface` | 5.3 | 9.3 | Pass |
| `accent` on `accent-soft` | 4.5 | 7.3 | Pass, at the limit |
| `on-accent` on `accent` | 5.3 | 9.2 | Pass |
| `warn` on `surface` | 5.9 | 9.6 | Pass |
| `bad` on `surface` | 6.5 | 6.3 | Pass |
| `ok` (#17703F) on `ok-bg` | 5.4 | 8.2 | Pass after correction |
| `warn` on `warn-bg` | 5.3 | 7.6 | Pass |
| `bad` on `bad-bg` | 5.5 | 5.8 | Pass |
| White on `night` | 16.0 | 16.0 | Pass |
| #B9D4CE on `night` (secondary text on the hero) | 10.2 | 10.2 | Pass |
| `lamp` on `night` | 8.4 | 8.4 | Pass |
| `line-strong` on `surface` | 3.3 | 3.4 | Pass (control borders) |

**Corrections made to the demos**

1. The demo `ok` green (#1B7F4B) gave 4.4 on its chip fill and 4.3 on `sunken`. It is now `#17703F`.
2. The demo used `line` (#D8E3E0, 1.3:1 on white) for input borders. Control borders now use `line-strong`.
3. Unselected chips and switches use `line-strong` too, so they read as controls.
4. `ink-3` is not used for text under 13 px on `sunken`.

## 3. Type, spacing, radius, shadow, motion and layers

### 3.1 Fonts

| Role | Family | Weights | Fallback |
| --- | --- | --- | --- |
| Display | Bricolage Grotesque | 500, 700, 800 | system-ui, sans-serif |
| Body | Hanken Grotesk | 400, 500, 600, 700 | system-ui, sans-serif |
| Devanagari (Hindi, Marathi) | Noto Sans Devanagari | 400, 600, 700 | the body stack |

Load the fonts with `next/font` and self-host them, so the app does not depend on Google at runtime. Devanagari text needs 1.1 times the line height of Latin text at the same size, so set `line-height` one step looser when `html[lang="hi"]` or `html[lang="mr"]`.

### 3.2 Type scale

| Style | Size / line | Weight | Font | Where |
| --- | --- | --- | --- | --- |
| Welcome title | 32 / 1.05 | 800 | Display | Welcome screen, public page hero |
| Wizard title | 26 / 1.1 | 800 | Display | One per wizard step |
| Sheet title | 21 / 1.2 | 700 | Display | Top of a bottom sheet |
| Page title | 22 / 1.2 | 700 | Display | Header of a module page |
| Card title | 17 / 1.3 | 700 | Display | Card and section headings |
| Big number | 26 / 1 (KPI), 30 (percent), 34 (counter) | 800 | Display | KPI tiles, setup percent, seat counter |
| Price | 20 / 1.2 | 700 | Display | Plan price |
| Body | 15 / 1.5 | 400 | Body | Running text, row titles (600) |
| Muted | 13.5 / 1.45 | 400 | Body | Row meta line, hints |
| Tab label | 11.5 / 1.2 | 600 | Body | Tab bar |
| Overline | 11 / 1.2, uppercase, letter-spacing .07 to .08em | 700 | Body | Section labels, never for sentences |
| Input text | 16 / 1.3 | 500 | Body | All inputs (16 stops iOS zooming) |

Rules: nothing under 11 px; nothing under 13 px unless it is an overline or a tab label; display font only on titles and numbers; numbers in tables and tiles use `font-variant-numeric: tabular-nums`; headings use `text-wrap: balance`. `font-mono` is reserved strictly for identifiers/codes (`R-0412`, `APX-2041`, receipts, UTRs).

### 3.3 Spacing

A 4 px base. Allowed steps: 4, 8, 12, 16, 20, 24, 32.

| Use | Value |
| --- | --- |
| Screen gutter | 18 in the app column, 16 on the public page |
| Card padding | 16 |
| Gap between cards | 12 |
| Gap inside a row | 12 |
| Row minimum height | 60 |
| Touch target | 44 minimum, 48 for primary buttons and wizard footer |
| Tab bar item | 56 minimum height |

### 3.4 Radius

| Token | px | Use |
| --- | --- | --- |
| `r-seat` | 7 (4 in small previews) | Seat cells |
| `r-control` | 12 | Buttons, inputs, tab items |
| `r-tile` | 14 | KPI tiles, spotlight ring |
| `r-card` | 16 | Cards, setup card |
| `r-sheet` | 20 (top corners only) | Bottom sheets |
| `r-pill` | 99 | Chips, pills, progress |

### 3.5 Shadow and borders

| Token | Value | Use |
| --- | --- | --- |
| `shadow-lift` | 0 1px 2px rgba(10,38,35,.06), 0 10px 30px rgba(10,38,35,.10) | Sheets, tour tip, toast, sticky footer when content scrolls under it |
| none |  | Rows and cards at rest. They use a 1 px `line` border or a hairline, never a shadow |

In dark mode the shadow stays, but a sheet also gets a 1 px `line` top border so its edge shows against the ground.

### 3.6 Motion

| Motion | Duration and easing |
| --- | --- |
| Sheet in and out | 220 ms ease-out, slides from the bottom |
| Spotlight move | 250 ms |
| Progress bar fill | 500 ms |
| Switch | 150 ms |
| Toast | 180 ms fade, stays 2.5 s |

Motion explains where something came from. It is never decoration. With `prefers-reduced-motion`, every transition becomes instant and the progress bar jumps.

### 3.7 Layers

| Layer | z-index |
| --- | --- |
| Sticky header, tab bar, wizard footer | 20 |
| Help button | 30 |
| Sheet overlay and sheet | 50 |
| Tour overlay, spotlight and tip | 60 |
| Toast | 70 |

One sheet at a time. A tour closes any open sheet before it starts.

## 4. App shell and layout

### 4.1 Columns

| Surface | Layout |
| --- | --- |
| Phone (under 640 px) | One column, full width, 18 px gutter, bottom tab bar |
| Tablet and laptop, student app and setup | One centred column, 480 px max, on the `bg` ground |
| Public page | One centred column, 640 px max, 16 px gutter |
| Owner and staff app, 1024 px and up | Left rail of 232 px with the app navigation destinations, content column up to 960 px. The rail replaces the tab bar |

### 4.2 Page anatomy (top to bottom)

| Order | Block | Rule |
| --- | --- | --- |
| 1 | Header | Sticky. Page title (22 display) on the left, at most two icon buttons on the right (search, help) or primary/overflow menu on desktop. 56 px high plus the top safe area |
| 2 | Setup card | Home only, until the checklist is finished or dismissed |
| 3 | Intro card | First visit to a page only. Dismissed with Got it or Show me around |
| 4 | Summary | KPI tiles, at most four, or borderless `SummaryStrip` status row |
| 5 | Needs attention | Rows that want a decision today, at most five, with the count in the heading |
| 6 | Main list | Text-led rows or sticky desktop tables, sorted as the module defines |
| 7 | Bottom space | 88 px so the last row clears the tab bar |

A page has one primary action. On a phone it is a full-width accent button at the foot of the content or in the sheet/toolbar, not a generic floating add button.

### 4.3 Tab bar

- Four core tabs on a phone: Home, Members/Students, Seats, Money, plus More (`/more`) linking all staff/owner sub-modules cleanly. (`PLATFORM_ADMIN` shows Console, Settings, More).
- Each item is an icon above an 11.5 px label, 56 px minimum height, 12 px radius. Active item: `accent` icon and label on `accent-soft`. Inactive: `ink-3`.
- The bar sits on `surface` with a 1 px `line` top border and takes the bottom safe area as padding.
- Badges: a small `bad` dot with a count only for overdue money. No other tab shows a badge.

### 4.4 Headers for flows

The wizard and the join flow replace the app header with a flow header: a back arrow, a row of progress segments (the filled ones in `accent`), the text “about N min left”, and Save and exit. The footer is fixed: a 48 px primary button (Next) and a text button (Do it later) when the step is skippable.

### 4.5 Safe areas

Header, tab bar, footer and help button each add the matching `env(safe-area-inset-*)`. The page ground is painted behind the status bar, so no strip shows a different colour.

## 5. Core components

Each component has one definition in `src/components/ui/`. Raw `<button>` tags outside third-party primitives are eliminated and enforced via lint.

### 5.1 Buttons

| Variant | Look | Use |
| --- | --- | --- |
| Primary | `accent` fill, `on-accent` text, 12 radius, 48 high (44 small), 600 weight | One per screen or sheet |
| Secondary | `sunken` fill, `ink` text | Alternatives next to a primary |
| Ghost | No fill, `accent` text, `line-strong` border | Tertiary, “Do it later” |
| Link | `accent` text, no box, underline on focus | Row actions in lists |
| Danger | `bad` text on `bad-bg`, never a solid red fill | Remove, cancel, delete, always behind a confirm sheet |

States: pressed darkens the fill by 8 %; disabled is `sunken` fill with `ink-3` text and a reason shown underneath; loading keeps the label width and swaps in a spinner. Label is a verb and the object (“Record payment”), never “Submit” or “OK”.

### 5.2 Fields

- Label above the field, 13.5 px `ink-2`, always visible. Placeholders only show an example.
- Input: 48 high, 12 radius, 1.5 px `line-strong` border, 16 px text. Focus: 2 px `accent` ring plus the same border colour.
- Hint under the field in `ink-3`; error replaces the hint in `bad` with a sentence that says how to fix it. The border also turns `bad`, so the error is not colour alone.
- Phone fields show `+91` as a fixed prefix and use the numeric keypad (`inputMode="numeric"`). Dates use the native picker.
- Choice sets of up to five options are chips; more are a select.

### 5.3 Chips and status pills (`Chip` / `Badge`)

| Kind | Fill and text | Example words |
| --- | --- | --- |
| Neutral | `sunken`, `ink-2` | Morning, Full day |
| Selected choice | `accent-soft`, `accent`, 1.5 px `accent` border | Chosen shift |
| ok | `ok-bg`, `ok` | Active, Paid |
| warn | `warn-bg`, `warn` | Ends in 5 days |
| bad | `bad-bg`, `bad` | Overdue |
| lamp | `warn-bg`, `#7A4A00` (dark `#F5B544`) | Setup |

Chips are 28 high with a 99 radius and 12.5 px text. A status chip always carries a word, never a colour dot alone. Unselected filter/choice chips use `line-strong` borders.

### 5.4 Switch

52 wide, 32 high (30 px knob in 15 radius track), 44 px tap area. On: `accent` track. Off: `line-strong` track. The label sits on the left and the state word (`On` or `Off`) in `ink-3` on the right, so the state is shown twice.

### 5.5 Rows (`Row` / `RecordRow`)

60 px minimum height, 16 px horizontal padding, 1 px `line` hairline divider between rows, title 15/600 `ink`, meta 13.5 `ink-2`, a single trailing chip or link. A row opens a detail sheet/route when tapped; it never carries more than one visible action. Avatars appear only on people-centric views (`40px` circles in `accent-soft` with two letters in `accent`).

### 5.6 Cards (`Card` / `Section`)

`surface`, 16 radius, 1 px `line` border, 16 padding, no shadow (`default`), or `night` hero (`night` to `night-2` gradient), or `soft` (`accent-soft` / `sunken`). A card never holds another card.

### 5.7 Bottom sheets (`Sheet` / `MobileDetailSheet` / `Drawer`)

| Part | Rule |
| --- | --- |
| Overlay | 50 % `night` scrim, tap to close |
| Sheet | `surface`, 20 top radius, max height 88dvh on phone, 480 px centered dialog or drawer on laptop (`1024px+`), body scrolls |
| Grab bar | 36 by 4, centred, `line-strong` |
| Header | Title 21 display on the left, close (44 px) on the right |
| Footer | Primary button, full width, sticks to the bottom with safe area + `shadow-lift` when scrollable |
| Focus | Moves to the sheet on open, returns to the trigger on close, Escape closes |

## 6. Guidance components

These teach the product. Each is shown once, can be dismissed, and can be replayed from the Help button.

### 6.1 Welcome screen

Full-height `night` ground with the lamp illustration, a 32 px display title, one sentence, four short questions (library name, city, seats, how students pay), and a choice of start: with your own data or with sample data. A quiet link below offers a 20-minute setup call.

### 6.2 Setup wizard

- **Steps:** 8 (branch, seats, shifts, plans, students, payments, team, public page). Required: branch, seats, shifts, plans.
- **Header:** Flow header with segments, time left, and Save and exit.
- **Body:** One idea per step (26 px display title, one sentence, fields, live `sunken` preview block).
- **Footer:** Next (primary) and Do it later (ghost, optional steps).
- **Validation:** On Next; first invalid field receives focus and inline error message.

### 6.3 Setup card (`SetupChecklistPanel`)

`night` to `night-2` gradient, 16 radius, shown at the top of Home (`Finish setting up`, 30 px display %, `accent` to `lamp` progress bar over `white/12` track, next step CTA, and expandable checklist ticked from real data). Disappears at 100 % or when dismissed; Setup link remains inside the Help sheet.

### 6.4 Page intro card (`PageIntro`)

`accent-soft` card, 16 radius, at the top of a module on first visit. Title, one sentence, `Show me around` + `Got it`. Dismissed per user and page.

### 6.5 Tour and spotlight

- 3 to 5 stops anchored to `data-guide="key"`.
- Cut-out spotlight in 55 % `night` scrim with a 2 px `lamp` ring at 14 radius, 250 ms transition.
- Tip card with 17 px title, 1–2 sentences, progress dots, Skip, Next/Done. Escape closes. Skips missing targets silently; suppresses toasts during tour.

### 6.6 Empty state

64 px illustration slot, title naming what will be here, one benefit sentence, primary CTA button, and `"See an example"` ghost button. Never a bare "No data".

### 6.7 Help button and sheet

48 px round `accent` button bottom right above the tab bar (`z-30`). Sheet offers: `Show me around this page`, `Replay the setup`, video link, `Message us on WhatsApp`, and searchable help topics.

### 6.8 Sample-data banner

`warn-bg` strip under header when sample data exists (`"You are looking at sample data"` + `Remove sample data`), plus `Sample` chips on sample rows and one-confirm-sheet cleanup.

## 7. Data and domain components

- **KPI tiles (`Kpi` / `MetricCard`):** 2-column grid (max 4), `sunken` fill, 14 radius, 14 padding, overline label + 26 display 800 figure + meta line; chevron if tappable.
- **Seat grid (`SeatGrid`):** `accent-soft`/`accent` Free, `sunken`/`ink-3` Taken, `warn-bg`/`warn` + `lamp` dot Ending soon, dashed `accent` + clock Held, diagonal striped `sunken` Blocked. Minimum 40 px square on phone, 7 radius (`4px` mini previews), legend above.
- **Shift meter (`ShiftMeter` / `SegmentedMeter`):** 20-segment bar (`accent` filled, `lamp` ending-soon, `sunken` empty). Bands mode on public page shows `Plenty`, `Few left`, `Full` (`< 3` hidden).
- **Proof badges (`ProofBadge`):** `Checked` (`ok`), `Photo shown` (`neutral` + camera), `Owner says` (`neutral`).
- **QR block:** Always white square with 8 px quiet zone and 4 radius even in dark mode, payee + amount in `ink`, UPI ID + Copy button.
- **Receipt & WhatsApp preview:** `ok-bg` bubble, 14 radius, left tail, real form values, under 400 chars.
- **Import mapping:** Source header left, field select right, sample value `ink-3`, `warn` chip on unmapped columns, final add/skip summary.
- **Money & formatting (`src/lib/money.ts`, `src/lib/domain/formatters.ts`):** Whole rupees in lists (`₹1,20,000`), paise decimals in receipts/details (`₹1,500.00`), tabular numerals, plain natural dates (`5 Jan`, `Today`, `In 3 days`), Western digits across `en`/`hi`/`mr`, zero forbidden glyphs (`• · ✓ ✕ →`).

## 8. Content, copy and language rules

- **Plain domain terms:** Students, Seats, Fees, Shifts, Locker, Waitlist — active voice, verb + object CTAs (`Record payment`), helpful fix errors (`Enter a 10-digit mobile number`), sentence case, zero exclamation marks outside finished milestones, zero emojis.
- **Trilingual (`en`, `hi`, `mr`):** Human-authored keys in message files, 30 % text growth tolerance (multi-line button wrapping), `line-height` 1.1x boost in Devanagari.

## 9. States, accessibility and responsive rules

- Every view handles **Loading** (row-matched `sunken` skeletons), **Empty**, **Error** (inline retry), **Offline** (`warn-bg` strip + safe read fallback), **Partial**, **Saving**, and **Done** (toast).
- Text contrast >= 4.5:1, control borders >= 3:1, `>= 44×44px` touch targets with `8px` spacing, visible 2 px `accent` focus ring with 2 px offset, focus trapping + Escape close on sheets/tours, `aria-live="polite"` for live updates, `prefers-reduced-motion` instant transitions.
- Verified at `320`, `390`, `768`, `1024`, and `1280/1440` with 200 % zoom and zero horizontal overflow.

## 10. Implementation in the Next.js app

### 10.1 Tokens in Tailwind v4 (`src/app/globals.css`)
- Canonical variables (`--bg`, `--surface`, `--sunken`, `--ink`, `--ink-2`, `--ink-3`, `--line`, `--line-strong`, `--accent`, `--on-accent`, `--accent-soft`, `--lamp`, `--night`, `--night-2`, `--ok`, `--warn`, `--bad`, `--ok-bg`, `--warn-bg`, `--bad-bg`) plus backward-compatible CSS variable aliases (`--bg-page`, `--surface-sunken`, `--fg`, `--fg-2`, `--fg-3`, `--navy`, `--ok-tint`, `--warn-tint`, `--bad-tint`) exposed through `@theme inline`.
- Fonts self-hosted via `next/font/google`: `Bricolage_Grotesque`, `Hanken_Grotesk`, `Noto_Sans_Devanagari`.

### 10.2 Component API (`src/components/ui/`)
`Button`, `Field`, `Chip` / `Badge`, `Switch`, `Row` / `RecordRow`, `Card` / `Section`, `Sheet` / `MobileDetailSheet` / `Drawer`, `EmptyState`, `PageIntro`, `Tour`, `SetupCard`, `Kpi` / `MetricCard`, `SeatGrid`, `ShiftMeter`, `ProofBadge`.

### 10.3 Migration order & Lint Enforcement
1. Tokens + Fonts + Aliases -> `npm run lint:tokens` green.
2. Core `src/components/ui/` primitives + `/dev/kit` verification.
3. App Shell + Guidance Kit + Setup Card.
4. Student PWA -> Welcome/Setup Wizard -> Operational Modules -> Public Branch Pages.
5. Enforce strict token, raw-`<button`, sub-13px, and dark-override lint checks across `src/`.

### 10.4 Differences from the Earlier Design Directive (Dec 10, 2026)
- Radius `10 -> 12` for controls; `Bricolage Grotesque` + `Hanken Grotesk` + `Noto Sans Devanagari` via `next/font`.
- Input & chip borders upgraded from `line` (`1.3:1`) to `line-strong` (`3.3:1`).
- `ok` green deepened from `#1B7F4B` to `#17703F`; introduced `night` moments and `lamp` sparks.
- Added full onboarding/guidance components (`Welcome`, `SetupCard`, `PageIntro`, `Tour`, `Help`, `Sample-data banner`).

## 11. Acceptance checklist

Every migrated screen is checked for: tokens only (no `#hex`, `dark:`, or raw `<button>`), one primary action, `60px+` text-led rows, `>= 44px` touch / `16px` input text, computed contrast in Light & Dark, dual state indicators, all 7 UI states, trilingual (`en`/`hi`/`mr`) expansion safety, widths `320`–`1440px`, reduced motion, and sheet focus management.

## 12. Architectural Reconciliations (Preserved Production Contracts)

While adopting every visual rule, contrast fix, typography token, and component primitive from the Demo Directive, the production app maintains these tested architectural invariants so zero working features break:
1. **Preserved Multi-Module Routing (`getAppNavItems` & `/more`):** Owners rely on dedicated module routes (`/leads`, `/admissions`, `/memberships`, `/lockers`, `/waitlist`, `/attendance`, `/payments/closings`, `/payments/dues`, `/payments/controls`, `/expenses`, `/reports`, `/requests`, `/notices`, `/helpdesk`, `/settings`) exposed through the fifth `More` tab on phones and clean grouped rail/sidebar sections on desktop (`1024px+`).
2. **Scoped Dark Moments:** Desktop navigation rail (`Sidebar`) adopts the `night` / `surface` directive cleanly without leaking `dark:` utility hacks or violating `on-accent` / `bg-navy` lint rules.
3. **Commercial Security & Ledger Guarantees:** Server-derived `tenant_id`/`branch_id` RBAC, integer `paise` math (`money.ts`), Owner PIN gates, PII masking, and append-only audit logs remain untouched.
