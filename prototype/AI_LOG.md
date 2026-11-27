# AI log

AI citation log required by ADR 012 and NFR 29. Each entry records the date, a one-line prompt summary, the files affected and a suggested commit message. The commits themselves are made by the project owner.

---

## 2026-11-14 · Prototype planning

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Plan a minimal, clickable front-end-only prototype of Converge from CLAUDE.md, docs/ and the Figma Make export; write the plan and a decision record, then wait for approval.
- **Work done:**
  - Checked git status and created the `prototype` branch.
  - Read CLAUDE.md, requirements.md, erd.md, spatial-design.md, the ADR PDF (via pdftotext) and the export's App.tsx and index.css.
  - Measured WCAG contrast for the export palette.
  - Got pnpm running through Corepack.
- **Files affected:**
  - `docs/prototype/PLAN.md` (new)
  - `docs/prototype/DECISIONS.md` (new, D-001 to D-023)
  - `AI_LOG.md` (new)
- **Suggested commit message:**

  ```
  docs(prototype): add prototype plan and decision record

  Plan screens, routes, mock data shape and FR/NFR coverage for the
  front-end-only clickable prototype, and start the decision log.


  ```

---

## 2026-11-14 · Prototype journey 1 (attendee: discover and buy)

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Plan approved (Playwright + axe for tests; real/fictional venues and November dates OK). Build journey 1 end to end and check it runs.
- **Work done:**
  - Scaffolded `apps/web` (React 19, TS, Vite 8, React Router 7) with the domain types, rule guards, Dublin seed data and in-memory store.
  - Ported the export's CSS with the accessibility fixes.
  - Built What's on, the event page, the ticket dialog, checkout and My tickets.
  - Added Playwright end-to-end tests and axe WCAG 2.1 AA scans at 360px and 1280px (14 passing).
  - Logged D-024 to D-036.
- **Files affected:**
  - `apps/web/package.json`, `pnpm-lock.yaml`, `.gitignore`, `index.html`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `public/favicon.svg`
  - `apps/web/src/main.tsx`, `App.tsx`, `vite-env.d.ts`
  - `apps/web/src/domain/{types,format,rules}.ts`
  - `apps/web/src/data/seed.ts`
  - `apps/web/src/state/store.tsx`
  - `apps/web/src/components/{Icon,Dialog,StatusPill,BlockedNotice,QrPlaceholder,MapPanel,EventCard,TicketModal,TopBar,Feedback}.tsx`
  - `apps/web/src/screens/NotFound.tsx`
  - `apps/web/src/screens/attendee/{WhatsOn,EventPage,Checkout,MyTickets}.tsx`
  - `apps/web/src/styles/{tokens,base,explore,screens}.css`
  - `apps/web/e2e/{fixtures,journey1-attendee.spec,a11y.spec}.ts`
  - `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): clickable prototype journey 1, discover and buy

  React + Vite app in apps/web with mock Dublin data and in-memory state.
  What's on (list, illustrated map, filters, save), event page with
  nearest transport stop, accessible ticket dialog, mock checkout with
  full price and 10-minute hold, and My tickets with QR placeholders.
  Rule guards for TX1/TT3, Playwright journeys and axe WCAG 2.1 AA scans.


  ```

---

## 2026-11-14 · Prototype journeys 2 and 3, and README

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Continue: build journey 2 (organiser and venue: book and publish) and journey 3 (community), then write the prototype README.
- **Work done:**
  - Added the host landing page and the organiser screens: dashboard, My events, venue search, venue page with booking form, booking detail and event editor.
  - Added the venue-operator screens: requests, request review with clash list, and My venues.
  - Added the community index and event community page.
  - Added venue helpers and shared bits (timeline, switch, demo note).
  - Added Playwright tests for journeys 2 and 3, BX1, availability and the role gate, plus axe scans of every new screen at 360px and 1280px (25 tests passing).
  - Logged D-037 to D-043.
  - Wrote the README.
- **Files affected:**
  - `apps/web/src/App.tsx`, `main.tsx`
  - `apps/web/src/domain/venues.ts`
  - `apps/web/src/state/store.tsx`
  - `apps/web/src/components/{Bits,BlockedNotice}.tsx`
  - `apps/web/src/screens/HostLanding.tsx`, `NotFound.tsx`
  - `apps/web/src/screens/organiser/{OrganiserHome,VenueSearch,VenuePage,BookingDetail,EventEditor}.tsx`
  - `apps/web/src/screens/venue/VenueScreens.tsx`
  - `apps/web/src/screens/attendee/Community.tsx`
  - `apps/web/src/styles/workspace.css`
  - `apps/web/e2e/{journey1-attendee,journey2-organiser,journey3-community,a11y-workspace}.spec.ts`
  - `docs/prototype/DECISIONS.md`
  - `docs/prototype/README.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): prototype journeys 2 and 3, booking to publish, community

  Organiser venue search (guests, date, distance, nearest stop), venue
  page and booking request, venue-operator approval with clash list,
  deposit confirmation, event editor with ticket types and publish
  guards (EX1/EX3, BX1/BX2), and the ticket-holder-only event community
  with the attending-alone toggle. Playwright and axe coverage for every
  screen; README with click-through scripts and known gaps.


  ```

---

## 2026-11-15 · Analytics dashboards and insights

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Plan and develop an analytics dashboard for organisers and venue operators (ticket sales, attendance, revenue, sales trends) with AI-assisted insights such as "Thursdays at €10–€15 generated 23% higher bar revenue per attendee than comparable Friday events".
- **Work done:**
  - Read ml-design.md and the ERD analytics schema.
  - Wrote ANALYTICS-PLAN.md.
  - Validated a brand chart palette with the dataviz validator.
  - Built:
    - a seeded synthetic history generator
    - metrics
    - a pace-baseline forecast
    - statistical insight detectors (bootstrap, Bonferroni-adjusted, minimum 8 per group) with template text
    - SVG chart components
    - organiser and venue analytics dashboards
  - Added two upcoming organiser events to the seed and updated existing tests.
  - Added analytics Playwright and axe tests (31 tests passing in total).
  - Logged D-044 to D-051.
- **Files affected:**
  - `apps/web/src/analytics/{stats,history,metrics,forecast,insights}.ts` (new)
  - `apps/web/src/components/charts/Charts.tsx` (new)
  - `apps/web/src/screens/analytics/Analytics.tsx` (new)
  - `apps/web/src/styles/analytics.css` (new)
  - `apps/web/src/App.tsx`, `main.tsx`, `components/TopBar.tsx`, `data/seed.ts`
  - `apps/web/e2e/analytics.spec.ts` (new), `journey1-attendee.spec.ts`, `journey2-organiser.spec.ts`, `journey3-community.spec.ts`
  - `docs/prototype/ANALYTICS-PLAN.md` (new), `DECISIONS.md`, `README.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): analytics dashboards with statistical insights

  Organiser and venue-operator dashboards (FR 67-FR 71): ticket sales,
  revenue, sell-through, attendance, occupancy, bar sales by 15 minutes
  and a pace-baseline sales forecast. Insights come from seeded bootstrap
  segment comparisons (min 8 per group, Bonferroni-adjusted) rendered as
  template sentences; no external LLM. Seeded synthetic history,
  hand-built accessible SVG charts with table views, and Playwright/axe
  coverage.


  ```

---

## 2026-11-20 · ADR alignment P1.1: unit tests for the domain guards

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Align the prototype with ADR 001–012; item 1: add Vitest and table-driven unit tests for every guard in `rules.ts`, named by state-table code, with fixed timestamps and the ADR 006 edge cases.
- **Work done:**
  - Added Vitest 5 as a dev dependency, a `test:unit` script and `vitest.config.ts` (unit tests only; e2e stays with Playwright).
  - Added test builders with fixed timestamps (`src/test/fixtures.ts`).
  - Wrote 92 table-driven tests covering every exported guard and helper in `rules.ts`, including touching bookings, the last ticket and a hold that ends exactly at `now`.
  - Checked the tests bite: making `overlaps` inclusive fails 5 of them.
  - Logged D-052. Updated the README test notes.
- **Files affected:**
  - `apps/web/package.json`, `pnpm-lock.yaml`, `vitest.config.ts` (new)
  - `apps/web/src/test/fixtures.ts` (new), `apps/web/src/domain/rules.test.ts` (new)
  - `docs/prototype/DECISIONS.md`, `docs/prototype/README.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  test(web): unit tests for the domain guards

  Add Vitest and table-driven tests for every guard in rules.ts, named
  after the state-table codes (BX1, BX2, EX1-EX3, TX1, TT3...). Fixed
  timestamps throughout; covers the ADR 006 edge cases: touching
  bookings don't overlap, the last ticket reserves and the next fails,
  and a hold ending exactly at now is refused.


  ```

---

## 2026-11-20 · ADR alignment P1.2: RBAC permission module

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Item 2: add `can(role, action, ctx?)` modelling the RBAC matrix (Y/O/S/–, plus A for admin), check it in every store action before the domain guard, return code `RBAC` on denial, keep the role switcher, and unit-test each role per action plus ownership cases. Project owner confirmed `venueOperator` (class diagram AppRole), the deposit under "Request venue booking", the split community row, and leaving view-only rows unwired.
- **Work done:**
  - Added `src/domain/permissions.ts` with the matrix, the ownership/scope checks and the denial messages.
  - Renamed the `venue_operator` role value to `venueOperator` and added `AppRole` to `types.ts`.
  - Store actions now check `can()` first; `deletePost`, `removeTicketType` and `setAttendeeStatus` return a Result. The role is read through a ref so a check straight after a role switch sees the new view.
  - `BlockedNotice` shows the `RBAC` code chip.
  - 117 new unit tests (209 in total): every role for every action, ownership/scope cases, and the denial shape.
  - Logged D-053. Updated the README.
- **Files affected:**
  - `apps/web/src/domain/permissions.ts` (new), `apps/web/src/domain/permissions.test.ts` (new)
  - `apps/web/src/domain/types.ts`, `apps/web/src/state/store.tsx`, `apps/web/src/components/BlockedNotice.tsx`
  - `apps/web/src/App.tsx`, `components/TopBar.tsx`, `data/seed.ts`, `screens/HostLanding.tsx`, `screens/organiser/BookingDetail.tsx` (role rename)
  - `docs/prototype/DECISIONS.md`, `docs/prototype/README.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): RBAC permission module checked before every rule

  Add can(role, action, ctx?) modelling the RBAC matrix (ADR 008): Y,
  O (ownership), S (scope), A (admin) and denied. The role picks the row;
  ownership is checked against the user. Store actions check permission
  before the domain guard and return code RBAC on denial. Rename the
  venue_operator role to venueOperator to match the class diagram's
  AppRole. Unit tests for every role and action plus ownership cases.


  ```

---

## 2026-11-20 · ADR alignment P1.3: ADR 010 / ADR 013 position in the prototype

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Item 3: bring the ADR 010 position into the prototype and docs without adding an LLM: label insights as suggestions next to their numbers, explain the ADR relationship in `insights.ts`, replace the README's "ADR 010 says otherwise" note. Reading the ADR PDF showed ADR 010 is already superseded by ADR 013 (18 Nov 2026); the project owner chose to cite ADR 013 and not draft an ADR 010 revision.
- **Work done:**
  - Added a "Suggestion · check the figures" label to each insight (styled like the synthetic-data badge, 5.56:1 contrast).
  - Rewrote the `insights.ts` header to explain ADR 010 → ADR 013.
  - Updated the README known-gaps line, added a resolution note to D-044, and logged D-054.
  - No ADR document edited; no LLM added; insight wording unchanged.
- **Files affected:**
  - `apps/web/src/screens/analytics/Analytics.tsx`, `apps/web/src/styles/analytics.css`, `apps/web/src/analytics/insights.ts`
  - `docs/prototype/README.md`, `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): label insights as suggestions; cite ADR 013

  Each analytics insight now carries a "Suggestion" label above its
  sentence, with the supporting figures beneath it. The insights module
  and README cite ADR 013 (in-house statistics and templates, no external
  LLM), which supersedes ADR 010. Insight wording is unchanged.


  ```

---

## 2026-11-20 · ADR alignment P1.4: ADR alignment table in the README

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Item 4: add "How the prototype maps to the ADR" to the README, one row per ADR with the real system, the prototype's stand-in and its Increment 1+ replacement, honest about what isn't shown. Project owner chose rows 001–013 with ADR 010 marked superseded.
- **Work done:**
  - Read each ADR's Decision section in the ADR PDF (18 Nov revision) and checked each claim about the prototype against the code.
  - Added the 13-row table to the README, before "Known gaps".
  - Logged D-055.
- **Files affected:**
  - `docs/prototype/README.md`, `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  docs(prototype): map the prototype to each ADR

  Add a README table with one row per ADR (001-013): what the real
  system will do, what the prototype does instead, and what replaces it
  from Increment 1. ADR 010 is marked superseded by ADR 013. States
  plainly that ADR 006 concurrency can't be shown in one browser.


  ```

---

## 2026-11-20 · ADR alignment P2.5: service layer

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Item 5: create `src/services/` (booking, event, ticket, community) with pure `(db, actor, input) → result` functions that run RBAC then the guard, each naming its future endpoint; make `store.tsx` a thin adapter; no behaviour change, all e2e tests still pass.
- **Work done:**
  - Moved every rule-bearing store action into a service function, keeping order of checks (404, RBAC, guard) and the resulting data identical.
  - Added an injected `env` (clock, ids, tokens) so services are pure for a given env.
  - Rewrote `store.tsx` as an adapter; it re-exports the helpers and types screens already import.
  - Added a fixed test env and 17 service tests: purity, RBAC before the guard, and journeys 1–3 run against the seed through services alone (226 unit tests in total).
  - Logged D-056. Updated the README layout and the ADR 002 and ADR 011 rows.
- **Files affected:**
  - `apps/web/src/services/{common,bookingService,eventService,ticketService,communityService}.ts` (new), `apps/web/src/services/services.test.ts` (new)
  - `apps/web/src/test/env.ts` (new)
  - `apps/web/src/state/store.tsx`
  - `docs/prototype/README.md`, `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  refactor(web): service layer between the store and the rules

  Add src/services (booking, event, ticket, community) mirroring the
  future Express modules. Each function is pure: it takes the data, the
  actor and the input, checks RBAC then the domain guard, and returns the
  new data or a refusal. JSDoc names the endpoint it becomes. store.tsx is
  now a thin adapter. No behaviour change; service tests run journeys 1-3
  against the seed.


  ```

---

## 2026-11-20 · ADR alignment P2.6: ADR 006 mechanisms in the services

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Item 6: model ticket reservation as a single all-or-nothing conditional decrement commented with its SQL, do the booking overlap check at the moment of approval like the exclusion constraint, keep the guard codes, and add service-level tests.
- **Work done:**
  - Added `reserveStock` (conditional decrement, all or nothing, lines applied in turn) and used it in `reserveTickets`.
  - Added `approveRow` (conditional update under the exclusion constraint) and used it in `approveBooking`.
  - Commented the pay and release steps with their conditional updates.
  - Found and fixed an oversell gap during testing: two lines for the same ticket type were checked separately.
  - Added 18 tests in `adr006.test.ts` (244 unit tests in total). Checked they bite: removing the capacity condition fails 4 of them.
  - Logged D-057. Updated the README's ADR 006 row.
- **Files affected:**
  - `apps/web/src/services/ticketService.ts`, `apps/web/src/services/bookingService.ts`
  - `apps/web/src/services/adr006.test.ts` (new)
  - `docs/prototype/README.md`, `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  feat(web): model ADR 006 concurrency mechanisms in the services

  Ticket reservation goes through reserveStock, an all-or-nothing
  conditional decrement (UPDATE ... WHERE sold + n <= total). Booking
  approval goes through approveRow, a conditional update checked against
  the exclusion constraint at write time. Both carry the SQL they stand
  in for; guards keep their codes. Tests model the race with a stale
  check followed by a write on the current table.


  ```

---

## 2026-11-22 · Test-run troubleshooting: Corepack error and headed Playwright failures

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Explain why `corepack pnpm test:unit` fails with `Cannot find module ...pnpm\12.18.0\bin\pnpm.cjs`, how to run the Playwright tests headed, and why most of them fail in headed mode.
- **Work done:**
  - **Corepack error:** the command was run outside `apps/web`, so Corepack didn't see the `packageManager` pin (`pnpm@10.18.3`). It fell back to pnpm 12.18.0, which ships `bin/pnpm.mjs`, while Corepack 0.34 looks for `bin/pnpm.cjs`. Run from `apps/web`, all 244 unit tests passed.
  - **Headed mode:** no config change is needed. `corepack pnpm test:e2e --headed` passes the flag through, and `--workers=1`, `--ui` and `--debug` are also available.
  - **Headed failures, diagnosed as load and not bugs:**
    - Headed with the default workers, 26 failed and 5 passed (8.9 min). Nearly every failure was a 30 s timeout on `page.goto` or on a click whose element was already visible and stable. No assertion failed on the page content.
    - Headless, 30 passed and 1 failed (3.6 min). The failure was the 360px "Checkout and My tickets" axe test, which passes on its own but takes 18.9 s of its 30 s budget.
    - Cause: `fullyParallel: true` starts one headed Chromium per core against a single Vite dev server, which compiles modules on demand. The axe scans add CPU load on top.
  - The run that would have confirmed `--headed --workers=1` was stopped partway through, so that fix is not yet verified.
  - Suggested fixes, not applied: run headed with `--workers=1` or `--ui`; raise `timeout` in `playwright.config.ts` to `60_000` and/or cap `workers`; add a root `packageManager` pin or a README note that commands run from `apps/web`.
- **Files affected:**
  - `AI_LOG.md` (no code or config changed)
- **Suggested commit message:**

  ```
  docs(prototype): log test-run troubleshooting

  Record why corepack fails outside apps/web (falls back to pnpm 12,
  whose bin/pnpm.mjs Corepack 0.34 can't load) and why the Playwright
  suite times out headed (parallel headed browsers against one Vite dev
  server). No code changed; fixes suggested, not applied.


  ```

---

## 2026-11-22 · Fix 15px horizontal overflow at 360px in headed mode

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Explain the 7 headed failures (all 360px no-horizontal-scroll checks, `Received: 15`), then make the fix and log it; the project owner will rerun the tests.
- **Work done:**
  - **Cause:** `body { min-width: 360px }`. Headed Windows Chromium draws a classic 15px vertical scrollbar, which leaves 345px for the page, so the body overflowed by 15px. Headless Playwright hides scrollbars, so those tests passed headless. Phones use overlay scrollbars and weren't affected.
  - **Fix:** lowered the body `min-width` to 320px, the WCAG 1.4.10 reflow width. NFR 20's 360px lower bound is unchanged.
  - Logged D-058, which supersedes the `min-width` line in PLAN §7.
  - The headed run the project owner pasted showed only these 7 failures and none of the earlier timeouts. The paste didn't include the run's pass count or the flags used.
  - **Verified:** the project owner reran the e2e tests after the fix and they all passed.
- **Files affected:**
  - `apps/web/src/styles/base.css`
  - `docs/prototype/DECISIONS.md`
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  fix(web): lower body min-width to 320px to stop 360px overflow

  With a classic 15px scrollbar (headed Chromium on Windows), a 360px
  viewport leaves 345px, so the 360px body min-width caused horizontal
  scroll and failed the 360px reflow checks. 320px is the WCAG 1.4.10
  reflow width; NFR 20's 360px design target is unchanged (D-058).


  ```

---

## 2026-11-26 · Prepare the prototype for submission

- **Tool:** Claude Code (Claude Opus 5.5)
- **Prompt summary:** Prepare the prototype zip for submission: clean up comments and Markdown files and make sure everything is ready for marking. Also mark the spatial schema as a draft for the proof of concept. Then remove references to an author handle.
- **Work done:**
  - **Comments:** replaced four `eslint-disable-next-line` directives with plain comments explaining why each effect's dependency list is deliberately narrow (the project has no ESLint, so they did nothing). Reflowed one over-long JSDoc line. No code changed.
  - **Spatial schema:** added a header note that `docs/converge_spatial_schema.sql` is a work-in-progress draft for the proof of concept and isn't used by the prototype.
  - **PLAN.md:** status changed from "awaiting approval" to approved and built, with a pointer to the README and DECISIONS. Section 10's open questions now record how each was resolved (D-013, D-014, D-021, D-052). Noted where the plan was later superseded (D-058, analytics).
  - **README:** added a top-level `README.md` as the entry point for markers. In `docs/prototype/README.md`, gave the unit-test count and scope and added a `--workers=1` tip for slower machines.
  - Removed trailing whitespace from the Markdown docs.
  - Built the submission zip without `node_modules`, `dist`, `test-results` or the Figma Make tooling files (`.figma/`, `AGENTS.md`, `CLAUDE.md` in `design/figma-prototype/`).
  - **Verified:** `build` passed; `test:unit` passed 244 of 244; `test:e2e --workers=1` passed 31 of 31. With default parallel workers, 23 passed and 8 timed out under load, the same pattern logged on 2026-11-22.
- **Files affected:**
  - `README.md` (new)
  - `apps/web/src/components/TopBar.tsx`
  - `apps/web/src/screens/analytics/Analytics.tsx`
  - `apps/web/src/screens/attendee/EventPage.tsx`
  - `apps/web/src/screens/organiser/VenuePage.tsx`
  - `apps/web/src/services/ticketService.ts`
  - `docs/converge_spatial_schema.sql`
  - `docs/requirements.md` (removed an author handle from the byline)
  - `docs/prototype/PLAN.md`
  - `docs/prototype/README.md`
  - `docs/prototype/ANALYTICS-PLAN.md`, `docs/prototype/DECISIONS.md` (whitespace only)
  - `AI_LOG.md`
- **Suggested commit message:**

  ```
  chore(prototype): prepare for submission

  Add a top-level README, close out PLAN.md's open questions, mark the
  spatial schema as a draft, replace inert eslint directives with
  explanatory comments, and note the serial e2e option for slower
  machines.

  AI-assisted: Claude Code
  ```
