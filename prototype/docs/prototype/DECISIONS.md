# Converge prototype: decision record

This file is kept up to date during the build. Each entry has a number, a category and a short title. Categories are Architecture, Design / UI, Accessibility, Scope, Data / domain and Tooling. ⚠ marks a decision that contradicts or departs from a document in `docs/`; each one is flagged to the project owner.

---

### D-001 · Tooling · Run pnpm through Corepack, pinned to pnpm 10
Date: 2026-11-14
Context: pnpm wasn't installed. `corepack enable pnpm` failed with EPERM because it needs admin rights to write shims into `C:\Program Files\nodejs`. `corepack pnpm` resolved the latest pnpm (12.18.0), which Corepack 0.34 couldn't start (missing `bin/pnpm.cjs`).
Decision: Set `"packageManager": "pnpm@10.x"` in `apps/web/package.json` and run commands as `corepack pnpm <cmd>`. Verified that `corepack pnpm@10.18.3 --version` works.
Alternatives considered: npm (no install needed, but differs from the export's pnpm and from ADR 003's pnpm workspaces); running `corepack enable` from an admin terminal (the project owner can still do this later, after which plain `pnpm` works); installing pnpm globally with npm (adds a global tool without being asked).
Traceability: ADR 003 (pnpm workspaces); `design/figma-prototype/.mise.toml` pins pnpm 10.34.3.

### D-002 · Architecture · App lives at `prototype/apps/web`, standalone for now
Date: 2026-11-14
Context: ADR 003 sets out a monorepo of `apps/api`, `apps/web`, `apps/mobile` and `packages/shared` using pnpm workspaces. Only the web app exists in this prototype.
Decision: Create `prototype/apps/web` as a self-contained Vite project, with no root `pnpm-workspace.yaml` and no `packages/shared`. Entity types live in `apps/web/src/domain/types.ts`, ready to move to `packages/shared` later.
Alternatives considered: a full workspace skeleton with an empty `packages/shared` (more scaffolding with no benefit while there's only one app); putting the app at the repo root `Converge/apps/web` (outside the folder that holds CLAUDE.md and docs).
Traceability: ADR 003, NFR 25.

### D-003 · Architecture · React Router is the only added runtime dependency
Date: 2026-11-14
Context: The journeys span about 15 screens with deep links (event page, booking detail). The project owner allowed a router but no other new dependencies.
Decision: Use `react-router` v7 in declarative mode (`BrowserRouter`, `Routes`, `NavLink`). `NavLink` also supplies `aria-current="page"` on tabs.
Alternatives considered: hand-rolled hash routing (no new dependency, but it re-implements history and active-link handling); TanStack Router (heavier, file-based setup).
Traceability: PLAN §3.

### D-004 · Architecture · One in-memory store, with rule guards kept separate from UI
Date: 2026-11-14
Context: The journeys pass state across roles (a booking requested as Organiser is approved as Venue operator). The domain rules must be visible.
Decision: A single React context seeded from `data/seed.ts` (implemented as `useState` plus a ref holding the latest state, so an action can validate against current data and return the guard result synchronously; a reducer can't return a value to the caller). Every action first calls a pure guard in `domain/rules.ts` that returns `{ ok: true }` or `{ ok: false, code: 'EX3', reason }`. A failed guard leaves state unchanged. State resets on reload, and a "Reset demo" item does the same without reloading.
Alternatives considered: Zustand or Redux (new dependencies); `localStorage` persistence (survives reloads, but stale demo state is confusing in a viva and the brief says in-memory); per-screen `useState` (rules would be scattered).
Traceability: ADR 002 (rules in a service layer), FR 3 ("changes nothing" on refusal), NFR 13 (in the real system the DB enforces these rules; here they are illustrative only).

### D-005 · Tooling · Plain CSS, Tailwind dropped
Date: 2026-11-14
Context: The export imports Tailwind v4 but styles almost everything with hand-written classes in `index.css`.
Decision: Port the export's CSS into `styles/` as plain CSS with design tokens on `:root`. Don't install Tailwind or `@tailwindcss/vite`.
Alternatives considered: keeping Tailwind to match the export exactly (two more dependencies, almost unused).
Traceability: `design/figma-prototype/src/index.css`.

### D-006 · Design / UI · Rebrand "gather" to Converge
Date: 2026-11-14
Context: The export is branded "gather"; the product is Converge.
Decision: Lower-case wordmark "converge" in the same weight and tracking, keeping the three-dot mark (two ink, one orange). The home link's accessible name becomes "Converge home" and the document title "Converge". The export's copy ("Dublin, together", "Find something worth going to") is kept.
Alternatives considered: a capitalised "Converge" wordmark (breaks the export's lower-case style); a new mark (out of scope).
Traceability: Figma export top bar `.brand`.

### D-007 · Design / UI · ⚠ Keep the illustrated map instead of Mapbox
Date: 2026-11-14
Context: The real system uses Mapbox GL JS (ADR 007), which needs a token and a network connection. The prototype must have no API keys.
Decision: Reuse the export's CSS illustration (river, roads, parks, labels). Pins are positioned by per-venue percentage coordinates (`venue.map.x/y`), so a newly published event appears at its venue's pin. Zoom buttons scale the illustration. Venue search distances use a haversine over mock lat/lon; in the real system this is PostGIS `ST_DWithin`.
Alternatives considered: Mapbox with a token (breaks the no-keys rule); Leaflet + OpenStreetMap tiles (a new dependency and a different provider from ADR 007).
Traceability: **Departs from ADR 007** (deliberate prototype decision, requested by the project owner). FR 37, FR 38.

### D-008 · Scope · ⚠ No API or database: the client holds the mock data
Date: 2026-11-14
Context: ADR 011 and NFR 7 say clients never touch the data directly and every rule lives in Express.
Decision: For this front-end-only prototype the rules run in the browser (`domain/rules.ts`). This is labelled clearly as a stand-in for the service layer. Nothing is sent to a server.
Alternatives considered: a mock API via MSW or json-server (new dependencies; the brief excludes an API).
Traceability: **Departs from ADR 011 / NFR 7 by design**, because this is a prototype and there is no data store to protect. ADR 002.

### D-009 · Design / UI · Role-aware navigation, role switcher in the profile menu
Date: 2026-11-14
Context: Only the attendee view is designed. FR 4 says one account can hold several roles and switch views without signing in again.
Decision: The demo user (Aoife Kelly, "AK") holds all three roles. The profile button opens a menu with a radio group: Attendee / Organiser / Venue operator. Tabs change per role (Attendee: What's on · My tickets · Community; Organiser: Dashboard · Find a venue · My events; Venue operator: Requests · My venue). Switching role sends you to that role's home. Below 760px the same role switcher sits inside the hamburger panel, because the export hides the profile button on mobile.
Alternatives considered: separate demo accounts per role (contradicts FR 4's single-account model); a floating debug switcher (doesn't look like the product).
Traceability: FR 4, Figma `.profile`, `.host-link`.

### D-010 · Design / UI · The ticket modal moves onto a new event page
Date: 2026-11-14
Context: In the export, the map detail arrow and the mobile "Get tickets" button open the ticket modal directly, and there's no event page. FR 40 needs one.
Decision: Event cards, map detail card and pins lead to `/events/:id`. The ticket modal opens from that page's "Get tickets" button (and its mobile floating button).
Alternatives considered: keeping the modal on What's on (skips FR 40 content such as the nearest stop).
Traceability: FR 40, FR 46; Figma `.map-detail button`, `.floating-ticket`.

### D-011 · Data / domain · State names from the state tables
Date: 2026-11-14
Context: The ERD enums are older (e.g. booking `declined`, no `confirmed`; ticket `valid`). requirements.md §5.1 says the state tables win.
Decision: The UI and types use Pending / Approved / Confirmed / Rejected / Cancelled / Expired / Completed for bookings; Draft / Published / Sold Out / Completed / Cancelled for events; Reserved / Paid / Checked In / Released / Refunded / No Show for tickets.
Alternatives considered: the ERD enum names (superseded).
Traceability: requirements §5.1 items 1–3; CLAUDE.md. Observed (not caused by this prototype): **erd.md and ADR 006 still describe the exclusion constraint as `status = 'approved'` only, while CLAUDE.md says approved + confirmed.** Flagged for the project owner to align.

### D-012 · Data / domain · Booking fee shown as an explicit "included" line
Date: 2026-11-14
Context: FR 47 needs subtotal, discount, booking fee and total before payment, and the event-page price must be the price paid. The export says "Price includes booking fees".
Decision: The checkout lists Subtotal, Promo discount (€0.00, none applied), Booking fee "Included" and Total, with total = subtotal. The event page and cards show that same price.
Alternatives considered: a separate added fee (would break FR 47's "price shown is the price paid"); hiding the fee line (doesn't demonstrate FR 47).
Traceability: FR 47; Figma `.secure-note`.

### D-013 · Data / domain · Move export events from August to late November 2026 *(approved 2026-11-14)*
Date: 2026-11-14
Context: The export dates its four events 24–31 August. Today is 14 November 2026, so they would be in the past and couldn't be bought (FR 46 sales window).
Decision: Keep titles, venues, prices, images and descriptions, but date them Sat 21, Sun 22, Fri 27 and Sat 28 November 2026 at the export's times, stored as UTC and shown in Europe/Dublin.
Alternatives considered: keeping the August dates with a fake "today" (confusing next to real dates elsewhere).
Traceability: Figma `events[]` dates; NFR 32.

### D-014 · Data / domain · Real names for the export venues, fictional names for bookable venues *(approved 2026-11-14)*
Date: 2026-11-14
Context: The export uses real Dublin venues. Journey 2 needs venues with invented packages, prices, deposits and availability.
Decision: Keep the four real export venues as event locations. Add three fictional bookable venues (canal-side room near Portobello, warehouse studio near Luas James's, loft near Tara Street DART), so no real business is shown with invented prices. Nearest stops use real stop names (Luas Smithfield, DART Dún Laoghaire, etc.).
Alternatives considered: all real venues (invented prices attached to real businesses); all fictional (loses the export's sense of place).
Traceability: FR 10 (nearest stop), FR 15, FR 16.

### D-015 · Accessibility · Event cards use a stretched title link
Date: 2026-11-14
Context: Export cards are `<article onClick>` with no keyboard access, and they contain a save button, so wrapping the whole card in a link would nest interactive elements.
Decision: Keep `<article>`. Make the `<h3>` title a router `<Link>` whose `::after` covers the card, so the whole card is clickable and the link is focusable with a clear name. The save `<button>` sits above it (z-index) with its own name and `aria-pressed`.
Alternatives considered: making the card a `<button>` (wrong semantics for navigation, and a button inside a button is invalid); `tabIndex` + key handlers on the article (re-implements a link).
Traceability: Figma `EventCard`; WCAG 2.1.1, 4.1.2.

### D-016 · Accessibility · Global `:focus-visible` ring
Date: 2026-11-14
Context: The export has no focus styles.
Decision: `:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px }`. On dark surfaces (search panel, ink buttons, modal close) the outline is yellow `#f2c84b` (7.99:1 against ink). Mouse focus stays unstyled.
Alternatives considered: `:focus` (shows rings on mouse click, which designers often then remove); a box-shadow ring (clipped by `overflow:hidden` parents).
Traceability: WCAG 2.4.7.

### D-017 · Accessibility · Custom accessible Dialog instead of native `<dialog>`
Date: 2026-11-14
Context: The ticket modal needs `role="dialog"`, `aria-modal`, a focus trap, Escape to close and focus return.
Decision: Build a small `Dialog` component: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus moves to the first focusable element (or the heading), Tab/Shift+Tab wrap inside, Escape and backdrop click close it, focus returns to the opener, and body scroll is locked.
Alternatives considered: native `<dialog>.showModal()` (built-in inertness and Escape, but focus return and styling of `::backdrop` differ across browsers, and its Tab can leave to browser chrome); a library such as Radix (new dependency).
Traceability: Figma `.ticket-modal`; WCAG 2.1.2, 2.4.3.

### D-018 · Accessibility · Contrast adjustments to the palette
Date: 2026-11-14
Context: Measured ratios: nav tab `#77766f` on paper 4.11; date text `#e24e34` 3.53; h1 em `#d84f2f` 3.73; muted on the filter drawer 4.14; map labels 2.80; yellow on paper 1.44.
Decision: New tokens `--muted-strong: #59645e` (5.56 on paper) for text on the drawer, `--orange-text: #b8401f` (5.00) for dates and the display italic, and `--map-label: #5d6158` (4.72). Nav tabs use `--muted` (4.58). Brand orange `#e8633a` and yellow `#f2c84b` stay as fills and are never used for text on paper. The core palette (ink, paper, yellow, orange, muted, line) is unchanged.
Alternatives considered: darkening `--muted` itself (shifts the whole look for one failing surface).
Traceability: WCAG 1.4.3, 1.4.11; Figma `--muted`, `.event-date`, `.intro h1 em`, `.map-label`.

### D-019 · Accessibility · Minimum 11px text and reduced motion
Date: 2026-11-14
Context: The export uses 7–10px labels (price "FROM", map detail date, secure note) and animates hover zoom, the drawer and the modal.
Decision: Raise all text to at least 11px, keeping the small-caps letter-spaced style. Under `@media (prefers-reduced-motion: reduce)`, turn off transitions and animations and set `scroll-behavior: auto`.
Alternatives considered: keeping the sizes (hard to read at 360px); removing motion entirely (the export's feel is part of the brief).
Traceability: WCAG 1.4.4, 2.3.3; NFR 21.

### D-020 · Accessibility · Blocked actions use `aria-disabled` and an explained notice
Date: 2026-11-14
Context: EX1, EX2, EX3, BX2 and TX1 must be visible. A native `disabled` button is skipped by keyboard and gives no reason.
Decision: Blocked buttons stay focusable, with `aria-disabled="true"` and `aria-describedby` pointing at a `BlockedNotice` that names the rule ("EX3 · Can't publish yet") and links to the fix. Activating one does nothing apart from moving focus to the notice.
Alternatives considered: hiding the action (the rule becomes invisible, so it fails the brief); native `disabled` (the reason isn't announced).
Traceability: FR 26 (EX1), FR 29 (EX2, EX3), FR 21 (BX2), FR 46 (TX1); NFR 15.

### D-021 · Scope · ⚠ Automated tests use Playwright and axe-core *(approved 2026-11-14)*
Date: 2026-11-14
Context: CLAUDE.md asks for tests on state transitions "as you touch them", and NFR 28 requires them. The brief allows no dependency beyond a router without asking. When asked, the project owner chose Playwright plus axe.
Decision: Add `@playwright/test` and `@axe-core/playwright` as dev dependencies and test on Chromium only. There is one end-to-end test per journey, one per blocked rule (EX1, EX3, BX2, TX1), keyboard and dialog checks (focus trap, Escape, focus return), and an axe WCAG 2.1 AA scan of each main screen at 360px and 1280px. `domain/rules.ts` stays pure so Vitest unit tests can be added later without changes.
Alternatives considered: Vitest unit tests on `rules.ts` (faster and covers every transition directly, but doesn't exercise the UI the examiner sees); both (more setup than a prototype needs); no tests (contradicts CLAUDE.md / NFR 28).
Traceability: NFR 28 is covered through the UI rather than per transition, a **partial departure** from "every valid and invalid state transition". NFR 20, NFR 21.

### D-022 · Scope · ⚠ The attendee journey is on web
Date: 2026-11-14
Context: ADR 003 describes web as mainly for organisers and venue operators, and mobile as mainly for attendees. The only designed screen (and journey 1) is the attendee "What's on" on web.
Decision: Build the attendee journey on web as briefed and make it fully responsive down to 360px, so it also previews the mobile experience. No `apps/mobile`.
Alternatives considered: none in scope; the brief specifies it.
Traceability: **Differs in emphasis from ADR 003**, but doesn't contradict it (the web app is still for all roles). NFR 20, NFR 22.

### D-023 · Tooling · Keep the export's remotely hosted Unsplash images
Date: 2026-11-14
Context: The export loads event photos from `images.unsplash.com`. The fonts load from Google Fonts.
Decision: Keep the same URLs and fonts, with no API key involved. Every image gets meaningful alt text; image containers keep a background colour so layout holds offline. New events choose from a short preset list of Unsplash covers.
Alternatives considered: downloading images into `public/` (licensing and repo size; not needed for a demo).
Traceability: Figma `events[].image`; NFR 21 (alt text).

### D-024 · Data / domain · A fixed demo "today" of Wednesday 18 November 2026
Date: 2026-11-14
Context: Date filters ("This weekend", "Next 7 days"), past/upcoming ticket grouping and which events are listed all depend on "now". The real date moves on, so a demo run in December would show every event as past.
Decision: `DEMO_NOW = 2026-11-18T10:00Z` in `domain/format.ts` drives date logic. It's a Wednesday, so "This weekend" contains the Corner House Sessions and the Winter Supper. The 10-minute ticket hold uses the real clock so the countdown is genuine.
Alternatives considered: the real clock (the demo decays over time); 14 Nov, today's real date (that weekend would have no events).
Traceability: FR 39 (date filter), FR 46 (sales window), FR 49 (hold), NFR 32.

### D-025 · Data / domain · "Summer Supper" renamed "Winter Supper"
Date: 2026-11-14
Context: D-013 moved the export events to November, and a "Summer Supper" in late November reads as an error.
Decision: The event is titled "The Big Table: Winter Supper". All other export copy is kept.
Alternatives considered: keeping the original title (jarring next to the new date).
Traceability: Figma `events[1].title`; D-013.

### D-026 · Data / domain · Two extra seed events: one Sold Out, one Completed
Date: 2026-11-14
Context: TX1 (can't buy a Sold Out event), the "Arts & culture" chip (which has no events in the export) and FR 51 ticket history all need data the four export events don't provide.
Decision: Add "Late Studio: Life Drawing & Vinyl" (Arts & culture, Fri 20 Nov, Forge Studio, Sold Out) and "Samhain Céilí" (31 Oct, Completed, with a Checked In ticket for the demo user). Both have Confirmed bookings behind them, as ET1 requires.
Alternatives considered: making an export event Sold Out (it would break the export's "X going" figures and journey 1).
Traceability: FR 32, FR 46 (TX1), FR 51; Figma filter chips.

### D-027 · Data / domain · The real export venues aren't bookable listings
Date: 2026-11-14
Context: Every event must come from a Confirmed booking (FR 26), so the four export events need bookings at real venues. Packages and prices for those venues would be invented.
Decision: The real venues have `listed: false`. They have Confirmed bookings (with no package or price) backing their events, but they don't appear in venue search and can't be requested. Only the three fictional venues are bookable.
Alternatives considered: inventing packages for real venues (D-014 avoids that); events without bookings (breaks ET1).
Traceability: FR 15, FR 26; D-014.

### D-028 · Data / domain · The demo user manages the three fictional venues
Date: 2026-11-14
Context: Journey 2 requests a booking as Organiser, then approves it as Venue operator from the same account.
Decision: Aoife Kelly is a `venue_members` manager of all three fictional venues. Approving your own request is unusual, so the venue-operator screens say this is a demo of one account holding both roles. A seeded Pending request from another organiser (Niamh Byrne) shows the normal case and produces the BX2 clash.
Alternatives considered: a second demo account (contradicts FR 4's single-account role switch the brief asked for).
Traceability: FR 4, FR 14, FR 20.

### D-029 · Design / UI · "Search this area" map button removed
Date: 2026-11-14
Context: The export's map has a "⌖ Search this area" button. With an illustrated map and no viewport query it would do nothing, and a dead control is confusing and an accessibility problem.
Decision: Leave it out. The zoom buttons work (they scale the illustration) and are labelled "Zoom in" / "Zoom out", with `aria-disabled` at the limits.
Alternatives considered: keeping it as decoration (a focusable control that does nothing).
Traceability: Figma `.locate-button`; FR 37 (viewport loading is out of scope, D-007).

### D-030 · Design / UI · New screens in the export's visual language
Date: 2026-11-14
Context: Only "What's on" was designed. The event page, checkout and My tickets are new.
Decision: Reuse the export's vocabulary:
- Instrument Serif for display titles, DM Sans for UI
- the ink/paper/yellow palette, square corners and hard offset shadows (yellow behind hero images and the pay panel, ink behind primary buttons)
- uppercase letter-spaced eyebrows and thin rule lines
Event dates use the export's orange label style. Rule notices use an orange left rule and a lock icon. Status pills are square, uppercase and outlined in ink.
Alternatives considered: a generic component library look (inconsistent with the export).
Traceability: Figma `index.css`; NFR 22.

### D-031 · Accessibility · Focus moves to the page heading after navigation
Date: 2026-11-14
Context: In a single-page app, a route change doesn't move focus, so keyboard and screen-reader users stay on the link they activated.
Decision: After each path change, scroll to the top and focus the new page's `<h1>` (given `tabindex="-1"`, no visible ring because it isn't interactive). The first load is skipped by comparing paths, which also survives React StrictMode's double effect run. Toasts announce state changes through an `aria-live="polite"` region.
Alternatives considered: focusing `<main>` (less informative); announcing the title in a live region only (focus stays behind).
Traceability: WCAG 2.4.3, 4.1.3; NFR 21.

### D-032 · Architecture · The checkout route carries the order id
Date: 2026-11-14
Context: The plan listed `/checkout`. A reservation creates an order, and the page must survive the hold expiring or a revisit.
Decision: `/checkout/:orderId`. The page shows Reserved (countdown), Released (TT3 notice) and Paid states for that order. A store-level timer releases expired holds even if the page is closed. A "Demo: let the hold expire now" control shows TT3 without waiting 10 minutes.
Alternatives considered: checkout state held only in memory with no URL (breaks back and refresh behaviour within the session).
Traceability: FR 46, FR 49 (TT1–TT3); PLAN §3 (route changed).

### D-033 · Accessibility · Profile button's name includes its visible text
Date: 2026-11-14
Context: axe flagged `label-content-name-mismatch`. The button showed "Attendee" but its `aria-label` began "Account and role menu…" (WCAG 2.5.3 Label in Name).
Decision: Drop `aria-label`. The button's name comes from its content: visible role text plus visually hidden " view: account and role menu for Aoife Kelly". Below 1000px the role text is visually hidden instead of `display:none`, so the name stays the same.
Alternatives considered: an `aria-label` starting with the role (works, but duplicates content).
Traceability: WCAG 2.5.3; Figma `.profile`.

### D-034 · Accessibility · Organiser avatar colour
Date: 2026-11-14
Context: axe flagged white initials on brand orange `#e8633a` (3.35:1) in the organiser card.
Decision: Large avatars use `--orange-text` `#b8401f` (5.0:1). Brand orange stays for decorative fills (solo banner ring, saved heart background with an icon only).
Alternatives considered: ink avatar (loses the export's warmth).
Traceability: WCAG 1.4.3; D-018.

### D-035 · Data / domain · Dates and times use Irish English formatting
Date: 2026-11-14
Context: `Intl` with `en-IE` gives "Sat, 21 Nov" and "7:30 p.m.", where the export had "SAT, 24 AUG" and "7:30 PM".
Decision: Use the `en-IE` output, shown uppercase in the export's date labels by CSS. British/Irish English copy matches CLAUDE.md.
Alternatives considered: hand-formatting to copy the export exactly (more code for no user benefit).
Traceability: NFR 32; CLAUDE.md (British English).

### D-036 · Accessibility · Alt text written from the actual photos
Date: 2026-11-14
Context: The export used generic alt text ("[title] event"). The first draft of the seed described what each photo was assumed to show, and screenshots showed some guesses were wrong (the "supper" photo is an outdoor crowd under festoon lights; the "harbour" photo is confetti over a concert crowd).
Decision: Each image in `data/seed.ts` now has alt text describing what the photo actually shows, not the event it illustrates. Images next to a visible title (map detail card, ticket dialog, checkout, My tickets) use empty alt text because they repeat nearby content.
Alternatives considered: alt text equal to the event title (repeats the link text and says nothing about the image).
Traceability: WCAG 1.1.1; NFR 21 (alt text on images); Figma `EventCard` img alt.

### D-037 · Architecture · Routes for journeys 2 and 3
Date: 2026-11-14
Context: PLAN §3 listed the organiser and venue routes. Building them showed a few changes were needed.
Decision:
- Organiser routes: `/organiser`, `/organiser/venues`, `/organiser/bookings/:id`, `/organiser/events` (added: My events tab) and `/organiser/events/:id`.
- Venue-operator routes: `/venue`, `/venue/bookings/:id` and `/venue/listings`. The plan's "My venue" tab became "My venues", because the demo user manages three venues (D-028).
- `/venues/:id` isn't role-gated, so anyone can view a venue. Its booking form asks you to switch to the Organiser view first.
- Community: `/community` and `/events/:id/community`.
- Organiser and venue-operator routes are wrapped in `RoleGate`.
Alternatives considered: gating the venue page (FR 16 serves organisers, but a venue page is useful to view from any role and the form is the only role-specific part).
Traceability: FR 4, FR 15, FR 16, FR 19–FR 29, FR 58; PLAN §3 (routes changed).

### D-038 · Design / UI · "Switch view" shortcuts inside the booking journey
Date: 2026-11-14
Context: Journey 2 needs two role switches (approve as Venue operator, confirm as Organiser). Going through the profile menu each time and finding the booking again is slow in a viva.
Decision: The organiser's Pending booking page has "Switch to Venue operator view", which opens that request. The operator's review page has "Switch to Organiser view" for the user's own Approved request. Both sit next to a dashed "Demo" note explaining that one account holds both roles. The profile-menu switcher still works everywhere.
Alternatives considered: profile menu only (more clicks, easy to get lost); auto-approving (hides FR 20).
Traceability: FR 4, FR 20, FR 22; NFR 19 (first-time users complete the task unaided).

### D-039 · Data / domain · Demo booking defaults overlap a seeded Pending request
Date: 2026-11-14
Context: BX2 (never two Approved/Confirmed bookings overlapping) needs a second request for the same slot.
Decision: Venue search and the venue form default to Sat 12 Dec 2026, 7–11 pm, 60 guests. Niamh Byrne's seeded Pending request at The Lock Keeper's Room is 6–11 pm that night. Once the demo booking is approved, her request shows a "Clashes" tag and its Approve button is blocked with BX2. A Confirmed seed booking at The Loft on Sat 5 Dec demonstrates BX1 at request time. Mondays are outside every availability window, so a Monday request is refused.
Alternatives considered: a separate scripted clash scenario (less natural to click through).
Traceability: FR 19 (BX1), FR 20, FR 21 (BX2), FR 12; booking state table.

### D-040 · Design / UI · Event drafts save as you type, with a publish checklist
Date: 2026-11-14
Context: The event editor needs details, ticket types and Publish, with EX2/EX3 visible.
Decision: Detail fields write straight to the Draft (no separate Save), apart from times, which apply only when they fall inside the booking. The date is fixed to the booking date. A sticky Publish panel lists the four preconditions (Confirmed booking EX2, title, times, ticket type EX3), each ticked or crossed. While anything fails, Publish is `aria-disabled` and the notice names the first failing rule. After publishing, the page shows "See it on the map" and "View the event page". Editing after publishing isn't built.
Alternatives considered: a multi-step wizard (more screens for no extra rule coverage); an explicit Save button (one more thing to forget in a demo).
Traceability: FR 26, FR 27, FR 28, FR 29 (ET2, EX2, EX3), FR 30 (not built).

### D-041 · Scope · ⚠ Community: what's in and what's left out
Date: 2026-11-14
Context: Journey 3 was marked nice to have. FR 58–FR 64 cover much more than posts and the "attending alone" toggle.
Decision:
- **In:**
  - The ticket-holder/organiser gate (FR 58), shown as a blocked notice naming FR 58.
  - The 7-day closing date.
  - Posting, replying and deleting your own post (FR 59).
  - "I'm coming on my own" and "Open to messages" switches (FR 60).
  - A "Coming on their own" list that shows shared interests (FR 61).
- **Out:** realtime delivery (posts appear immediately because state is local, D-008), moderation and pinning (FR 63), report/block (FR 64), direct messages (FR 62) and profile privacy settings (FR 6).
Alternatives considered: building moderation (organiser-only, and not in the requested journey).
Traceability: FR 58–FR 61 in; FR 62–FR 64 out. **FR 61 says shared interests are shown "subject to both users' privacy settings (FR 6)". Privacy settings aren't modelled, so the prototype shows interests for everyone in the list. This departs from FR 61 and is flagged.**

### D-042 · Design / UI · Toasts show one at a time
Date: 2026-11-14
Context: At 360px, the first build stacked up to three toasts at the bottom of the screen, covering form controls.
Decision: Only the latest toast is shown. It disappears after 6 seconds or can be dismissed. The status region is still `aria-live="polite"`, so each message is announced.
Alternatives considered: a toast queue (messages arrive late and lose context); top-of-page banners (push content down).
Traceability: WCAG 1.4.10 (reflow), 4.1.3; NFR 20.

### D-043 · Data / domain · Venue search price guide and filters
Date: 2026-11-14
Context: FR 15 asks for search by location and radius, date and time slot, guest numbers, facilities and budget, with distance, capacity, price guide and nearest stop in the results.
Decision:
- **Distance:** a haversine from one of three fixed points (city centre, Smithfield, Portobello), standing in for `ST_DWithin` from a user-chosen point.
- **Price guide:** the cheapest package that fits the guest count, with per-person packages multiplied by guests. The budget filter compares against that.
- **Facilities:** filtered from a short list of three.
- **Clashes:** venues already booked or closed at the chosen time stay in the list, sorted last and labelled, so organisers can see why.
- **Not built:** shortlisting/compare (FR 17) and ranked recommendations (FR 18).
Alternatives considered: hiding unavailable venues (less transparent); a free map point (no real map, D-007).
Traceability: FR 15, FR 16; FR 17–FR 18 out; NFR 11 (user position not stored; here no position is collected at all).

### D-044 · Scope · ⚠ "AI-assisted insights" are statistics plus templates, not an LLM
Date: 2026-11-15
Context: The brief asks for "AI assisted insights" from analytics. The docs disagree:
- **ADR 010:** send aggregated figures to an LLM API to word the insights.
- **docs/ml-design.md, FR 71, WN 5 and NFR 12:** no external LLM for core features. Insights come from statistical detection plus template text, and every sentence must be traceable to a computed figure.
- **requirements §5.2:** lists this as an open issue.
Decision: Follow ml-design.md and the requirements, which are the later documents:
- **Methods:** seeded bootstrap segment comparisons, peak detection, an occupancy gap and pace-forecast flags.
- **Wording:** template sentences built from those calculations.
- **On screen:** the panel says "No external AI service is used", and each insight has a "How this was worked out" panel (method, group sizes, 95% CI, comparisons tested).
Alternatives considered: calling an LLM to word the insights (contradicts NFR 12 and WN 5, needs an API key, and isn't reproducible); hard-coded example sentences (not traceable, and would mislead in a viva).
Traceability: FR 71, FR 70, WN 5, NFR 12; **ADR 010 conflicts with ml-design.md. Flagged for the project owner to resolve the §5.2 open issue (update ADR 010 or the architecture diagram).**
Resolved: the ADR record's 18 Nov 2026 revision supersedes ADR 010 with ADR 013 (in-house ML service; insights by statistical detection and template text; no external LLM). This decision now follows an Accepted ADR rather than departing from one (D-054).

### D-045 · Data / domain · Seeded synthetic history with planted patterns
Date: 2026-11-15
Context: The dashboards need months of past events, and none exist. ml-design.md already plans synthetic data ("Data: synthetic generation") and asks for it to be reported openly.
Decision: `src/analytics/history.ts` generates past activity at the three fictional venues, 6 Jan – 17 Nov 2026, from a fixed seed. It produces 388 events, 432 bookings (including private hires), daily cumulative sales curves, check-ins, ticket types and bar takings per 15 minutes. Five patterns are planted:
- Thursday €10–€15 events have ×1.24 bar spend per head.
- Friday is the busiest night.
- Saturdays and longer on-sale periods sell better.
- Sundays have fewer no-shows.
- Bar sales peak 45–75 minutes after doors.
The detectors aren't told about any of these and must find them statistically. If an effect isn't there for the chosen filter, the insight doesn't appear. Every insights panel carries a "Synthetic demo data" badge.
Alternatives considered: hand-writing the insights (not a real detector); random data with no structure (nothing true to find, so the demo shows nothing).
Traceability: FR 67–FR 71; ml-design.md "Data: synthetic generation" and "Avoiding circularity"; NFR 30 (fixed seed).

### D-046 · Data / domain · Minimum 8 events per group, with Bonferroni-adjusted intervals
Date: 2026-11-15
Context: FR 71 says no insight may be drawn from fewer than a minimum number of events. requirements §5.2 leaves the number open. Testing many weekday × price-band pairs also risks false positives.
Decision: A comparison needs **at least 8 events in each group**. It's reported only if its bootstrap interval, at the Bonferroni-adjusted level (1 − 0.05/m across the m comparisons that detector tested), stays above zero. Insights are ranked by the conservative end of that interval (effect size × confidence) and capped at 5. With "Last 3 months" selected, the organiser's weekday comparisons don't reach 8 per group, so the panel shows only the forecast flag. A test checks this.
Alternatives considered: no minimum (claims from three events); a p-value threshold without correction (many comparisons lead to spurious insights).
Traceability: FR 71; requirements §5.2 open issue (**proposes 8 as the value**); ml-design.md "Require a minimum sample size and show confidence intervals".

### D-047 · Data / domain · Forecast uses the pace baseline, not the gradient-boosted model
Date: 2026-11-15
Context: FR 70 asks for a final-sales forecast with a likely range. ml-design.md specifies a `HistGradientBoostingRegressor` with quantile loss, compared against a pace baseline.
Decision: Implement the **pace baseline** in the browser (`src/analytics/forecast.ts`):
- **Similar events:** the organiser's past events in the same category at the same venue, falling back to anyone's at that venue. They must have been on sale at least as long, and there must be at least 8 of them.
- **Projection:** final = sold ÷ median "share of final sales reached by this many days out". The range uses the 10th and 90th percentiles, capped at capacity.
- **Flag:** "tracking below" when sales are under 75% of the similar events' median at this point.
- **Upcoming events:** two are added to the seed so there's something to forecast (D-050).
- **Labelling:** the panel names the method.
Alternatives considered: a gradient-boosted model in the browser (wrong place for it; it belongs in converge-ml); a straight-line projection (ignores the late-sales surge).
Traceability: FR 70; ml-design.md "Ticket-sales forecasting" (the baseline half).

### D-048 · Design / UI · Chart palette, validated, and hand-built SVG charts
Date: 2026-11-15
Context: The dashboards need charts in the export's palette, with no new dependency and WCAG-safe colour.
Decision:
- **Validation:** colours were checked with the dataviz palette validator against the white card surface.
- **Colours:** brand ink-green `#2e6b56` failed the chroma floor (0.072), so series 1 is `#1b7f5e` (a more saturated brand green). Series 2 is brand orange `#d65a24`. De-emphasis grey is `#b4b8ae`.
- **Colour-blind safety:** protan ΔE is 6.8, in the floor band, so the one two-series chart (sales pace) always has a legend, direct end labels and a band shape as secondary encoding.
- **Chart rules:** charts are small SVG components (`ColumnChart`, `PaceChart`, `SegmentBar`, `Meter`, `StatTile`) with bars at most 24px wide and 4px rounded tops, 2px lines and a hairline solid grid. There's one axis per chart, text uses text colours, a tooltip appears on hover and on keyboard focus, and every chart has a "Show table" view.
- **Sizing:** charts are measured with ResizeObserver, so labels stay 12px at 360px.
- **Dark mode:** none, because the app has no dark theme.
Alternatives considered: Recharts or Chart.js (new dependencies, which the brief says to ask about first, and harder to make meet these rules); the plain brand ink (reads grey as a data colour).
Traceability: NFR 21 (WCAG 1.4.1, 1.4.3, 1.4.11, 2.1.1); dataviz rules; D-018.

### D-049 · Data / domain · Weekday comparisons are against the busiest night, within the same price band
Date: 2026-11-15
Context: Testing every weekday pair picked the biggest gap (Thursday vs Sunday). That's true, but it isn't how operators think, and the many comparisons made the correction harsher.
Decision:
- **Reference night:** for bar spend per head, each night is compared with the **busiest night in scope**, computed from the data (Friday in the demo).
- **"Comparable":** means the same ticket-price band.
- **Result:** fewer comparisons (more power), and sentences in the operator's frame of reference. This yields: "Events held on Thursdays with ticket prices between €10 and €15 generated 26% higher bar revenue per attendee than comparable Friday events" (49 vs 67 events, 95% CI +13% to +39%, 2026 so far, all venues).
- **Stated limit:** category mix isn't controlled for, and the evidence panel says so.
- **Organiser comparisons:** sell-through and no-shows still compare all weekday pairs.
Alternatives considered: all pairs (picks extreme contrasts and costs power); stratifying by category too (groups fall under 8).
Traceability: FR 71; the project brief's example sentence.

### D-050 · Data / domain · Two upcoming events added to the main seed
Date: 2026-11-15
Context: The forecast needs events on sale with sales so far, and they should also appear on What's on and in the organiser's lists.
Decision: The demo user's *Advent Supper Club* (Thu 3 Dec, €11/€14, 41 of 70 sold) and *Midwinter Long Table* (Sat 19 Dec, €32, 3 of 70 sold) are Published at The Lock Keeper's Room, each backed by a Confirmed booking (ET1). The on-sale start (35 and 42 days before) lives in `forecast.ts`, because the main seed stores only current totals. The Sat 12 Dec demo booking slot (D-039) is unaffected. Existing tests were updated:
- What's on now shows 7 events (8 after journey 2).
- The solo filter shows 6.
- The community index also lists communities for the organiser's own events (FR 58 organiser access).
Alternatives considered: forecast-only events not in the main store (they'd be on the dashboard but missing from What's on, which is inconsistent).
Traceability: FR 70; D-039; PLAN §5.

### D-051 · Scope · Analytics: what's in and what's left out
Date: 2026-11-15
Context: FR 67–FR 71 are broad. FR 69 (CSV import) and FR 70–71 are *Could*.
Decision:
- **In:**
  - Organiser: tickets sold, revenue, sell-through, attendance with change vs the previous period; weekly sales; monthly revenue; sell-through by ticket type; recent events; forecast with sales-pace chart; insights.
  - Venue: occupancy, bookings, booking revenue, bar per head; occupancy by month; bar sales by 15-minute interval with the peak; revenue split; recent events; insights.
  - Both: one period filter (and a venue filter) scoping every figure.
- **Out:**
  - CSV upload of bar sales (FR 69), because the data is pre-generated.
  - Engagement metrics (views, saves, community activity, ratings) from FR 67, because there's no synthetic history for them.
  - Storing insights in `analytics.ai_insights`, model runs, report export, and a custom date range.
Alternatives considered: building CSV upload (useful, but it parses files the demo doesn't need).
Traceability: FR 67, FR 68, FR 69 (partial), FR 70, FR 71.

### D-052 · Tooling · Vitest for unit tests of the domain guards *(requested 2026-11-20)*
Date: 2026-11-20
Context: The guards in `src/domain/rules.ts` are pure but were only exercised through the UI by Playwright. ADR 002 puts business rules in a testable service layer, ADR 006 names concurrency edge cases, and ADR 012 asks for tests before each commit.
Decision:
- **Tool:** Vitest (dev dependency only), run with `corepack pnpm test:unit`. It reuses Vite's TypeScript handling, so no extra config beyond `vitest.config.ts`, which limits it to `src/**/*.test.ts` and leaves `e2e/` to Playwright.
- **Style:** table-driven tests, each named after its state-table code (e.g. "BX2: cannot approve a booking that overlaps an Approved booking").
- **Clock:** every timestamp is fixed (`src/test/fixtures.ts`); nothing reads the real clock.
- **ADR 006 edge cases:** bookings that touch end-to-start don't overlap (half-open ranges, like `tstzrange`); the last ticket can be reserved and the next can't; a hold ending exactly at `now` is refused.
Alternatives considered: Jest (needs its own TypeScript transform); Playwright only (slow, and can't reach every transition).
Traceability: ADR 002, ADR 006, ADR 012, NFR 28.

### D-053 · Architecture · RBAC permission module checked before every rule *(approved 2026-11-20)*
Date: 2026-11-20
Context: ADR 008 delegates identity to Supabase Auth but makes authorisation (role + ownership) ours, in Express middleware. The prototype's role switcher was only a view switch, and ownership checks were scattered through the guards (code "403").
Decision:
- **Module:** `src/domain/permissions.ts` exports `can(role, action, ctx?)`. Roles are `guest` plus the class diagram's `AppRole` (`attendee`, `organiser`, `venueOperator`, `admin`). The prototype's `Role` type was renamed from `venue_operator` to `venueOperator` to match the class diagram; the view labels are unchanged.
- **Matrix:** one action per RBAC matrix row the prototype has, with levels Y (allowed), O (own resources), S (scoped), A (admin, any resource) and – (denied). The community row is split into `community.view` and `community.participate`, so admin is view-only.
- **Role vs user:** the role picks the row; ownership and scope are checked against the user (`ctx.userId`). The demo user holds three roles, so switching view never grants access to another user's venue or event.
- **Two stages:** without `ctx`, `can()` answers the role-level question (like route middleware); with `ctx`, O and S rows also run the ownership/scope check (like the service once the row is loaded). "Create event" with no booking is role-level only, so EX1 still explains the block in journey 2.
- **Store:** every mutating action checks `can()` before its guard. A denial changes nothing and returns `{ ok: false, code: "RBAC", … }`, which `BlockedNotice` shows with the code chip. The guards' own "403" checks stay as defence in depth.
- **Deposit payment (BT6):** has no matrix row, so it's checked as part of "Request venue booking" (organiser only); `canConfirm` still checks ownership.
- **Not wired:** the view-only rows (search venues, view booking requests, view own tickets, view analytics) have no store action and their pages are already gated by `RoleGate`, so they're defined and unit-tested but not connected to screens. Saving events, logging interactions and releasing an expired hold (a system action) have no matrix row and aren't checked.
- **Role switcher:** kept as the demo's way of "logging in as" each role.
Alternatives considered: keep `venue_operator` (matches the Postgres enum in CLAUDE.md, but the class diagram is the later design artefact); add a matrix row for the deposit (a design change for the project owner).
Traceability: ADR 008, FR 3, FR 4, NFR 28; class diagram (AppRole); RBAC matrix.

### D-054 · Design / UI · Insights follow ADR 013 and are labelled as suggestions *(approved 2026-11-20)*
Date: 2026-11-20
Context: The ADR record's 18 Nov 2026 revision marks ADR 010 (LLM API for insight text) as superseded by ADR 013 (in-house ML service; statistical detection plus template text; no external LLM). The prototype already worked this way (D-044). ADR 010's consequences also said insights are "presented as suggestions alongside the underlying numbers, since generated text can be wrong". ADR 013 doesn't repeat this, but it still holds for statistical findings.
Decision:
- **Label:** every insight carries a short "Suggestion · check the figures" label above its sentence. The figures are directly beneath it in "How this was worked out". The insight wording is unchanged.
- **Code and docs:** `insights.ts` and the README cite ADR 013 instead of flagging a conflict with ADR 010. No ADR document is edited, and no ADR 010 revision is drafted, because ADR 013 already supersedes it.
- **LLM:** none. ADR 013 allows one only as an optional, feature-flagged extra elsewhere (e.g. summarising a long community thread); no insight depends on it.
Alternatives considered: a draft revision of ADR 010 (redundant now that ADR 013 exists); no label (the "How this was worked out" disclosure alone doesn't say the sentence is a suggestion).
Traceability: ADR 010 (superseded; consequence kept), ADR 013, FR 71, NFR 12, WN 5; D-044.

### D-055 · Scope · README maps the prototype to every ADR, 001–013 *(approved 2026-11-20)*
Date: 2026-11-20
Context: The prototype stands in for the architecture until Increment 1 replaces the in-memory store on 25 Nov 2026. Examiners and the project owner need to see, for each ADR, what is real, what is simulated and what isn't shown.
Decision: The README has a section, "How the prototype maps to the ADR", with one row per ADR from 001 to 013. The columns are: what the real system will do, what the prototype does instead, and what replaces it in Increment 1+. ADR 010 is marked superseded by ADR 013, which has its own row. Limits are stated plainly, in particular that ADR 006 concurrency (NFR 13) can't be shown in one browser.
Alternatives considered: rows 001–012 only (would describe a superseded ADR as current).
Traceability: ADR 001–013; ADR 012 (explain what was built); NFR 13.

### D-056 · Architecture · A service layer between the store and the rules *(approved 2026-11-20)*
Date: 2026-11-20
Context: ADR 002 puts business rules in a service layer separate from HTTP and UI; ADR 011 routes all data access through the API. The store mixed React state with permission checks and rules, so the 25 Nov build would have had to untangle them.
Decision:
- **Modules:** `src/services/` has `bookingService`, `eventService`, `ticketService` and `communityService`, matching the future Express modules, plus `common.ts`.
- **Shape:** each function is `(db, actor, input, env) → { ok: true, db, result } | RuleResult failure`. It runs the RBAC check (D-053), then the domain guard, and returns new data without touching React or mutating its input. `env` holds the clock, ids and random tokens, so a function is pure for a given env and tests pass a fixed one (`src/test/env.ts`).
- **Endpoints:** each function's JSDoc names its future endpoint (e.g. `POST /bookings/:id/approve`).
- **Store:** `store.tsx` is a thin adapter: it calls a service with the demo user as actor, commits on success, and handles toasts. It re-exports `holdsTicket`, `HOLD_MS`, `BookingRequest` and `EventPatch`, so screens are unchanged.
- **Not moved:** saving events, logging interactions and marking notifications read stay in the store. They have no matrix row and no rule.
- **TT3 on pay:** `payOrder` returns the TT3 refusal; the store then calls `releaseOrder`, as the hold-expiry job would. Behaviour is unchanged.
Alternatives considered: keep the logic in the store (harder to test, and the swap on 25 Nov becomes a rewrite); classes with injected repositories (more ceremony than a prototype needs).
Traceability: ADR 002, ADR 008, ADR 011, NFR 26, NFR 28.

### D-057 · Architecture · ADR 006 mechanisms modelled as write steps in the services *(approved 2026-11-20)*
Date: 2026-11-20
Context: ADR 006 makes the database enforce concurrency: an exclusion constraint for bookings and a conditional decrement for tickets. In the prototype, the guards checked the same rules, but only against the data the action had already read, which is the "check then insert" pattern ADR 006 rejects.
Decision:
- **Tickets:** `reserveStock` in `ticketService` stands in for one transaction of conditional `UPDATE … SET quantity_sold = quantity_sold + n WHERE … quantity_sold + n <= quantity_total`. Lines are applied in turn, and it's all or nothing: if any line fails, nothing is taken (ROLLBACK). A failure returns TX2.
- **Bookings:** `approveRow` in `bookingService` stands in for `UPDATE … SET status = 'approved' WHERE id = $1 AND status = 'pending'` under `EXCLUDE USING gist (venue_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE status IN ('approved','confirmed')`. No row returns BX6; a violation returns BX2. Ranges are half-open, so back-to-back bookings don't clash.
- **Guards stay:** `canReserve` and `canApprove` still run first so the refusal message is clear; the write step is the authoritative check, as the database will be. Each write step is commented with its SQL.
- **Pay and release:** documented with their conditional updates; their behaviour is unchanged.
- **Tests:** `src/services/adr006.test.ts` models the race (a check on a stale snapshot, then a write on the current table), plus all-or-nothing, repeated lines, back-to-back bookings and statuses outside the constraint.
- **Not modelled:** check-in (valid → used once), because scanning isn't built.
Alternatives considered: rely on the guards alone (doesn't show where the real protection lives); simulate parallel requests with timers (the browser is single-threaded, so it would only be theatre).
Traceability: ADR 006, NFR 13, FR 21, FR 48; requirements state tables (BX2, BX6, TX2).

### D-058 · Accessibility · Body minimum width lowered from 360px to 320px *(approved 2026-11-22)*
Date: 2026-11-22
Context: The body had `min-width: 360px` (PLAN §7). Headed Chromium on Windows draws a classic 15px vertical scrollbar, which leaves 345px of a 360px viewport for the page. The 360px body then overflowed by 15px, and all seven 360px no-horizontal-scroll checks failed headed (`Received: 15`). Headless Playwright hides scrollbars, so the same tests passed there. Phones use overlay scrollbars, so users on phones were unaffected.
Decision: Set `body { min-width: 320px; }` in `src/styles/base.css`. 320 CSS px is the WCAG 2.1 reflow width (1.4.10). NFR 20's 360px lower bound is unchanged: layouts are still designed and tested at 360px. The floor now only stops the page shrinking below 320px.
Alternatives considered: remove `min-width` entirely (would allow layouts to collapse at very narrow widths); `scrollbar-gutter` or hiding scrollbars (changes behaviour for real users to suit the tests); subtract the scrollbar width in the tests (hides a real overflow in narrow desktop windows).
Traceability: NFR 20, NFR 21; WCAG 1.4.10. Supersedes the `min-width` line in PLAN §7.
