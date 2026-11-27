# Converge clickable prototype: plan

Date: 2026-11-14 · Branch: `prototype` · Status: **approved 2026-11-14 and built**

> This is the original plan, kept as a record of what was agreed before the build. For what was actually built, see [README.md](README.md). Changes made during the build are logged in [DECISIONS.md](DECISIONS.md), and later work (analytics, RBAC, the service layer and unit tests) is described in [ANALYTICS-PLAN.md](ANALYTICS-PLAN.md) and the README's ADR table.

## 1. Purpose and boundaries

This is a front-end-only proof of concept that makes three Converge journeys clickable. It follows the visual language of the Figma Make export in `design/figma-prototype/` and the rules in `docs/requirements.md`. It is not production code.

| In | Out (see section 9) |
| --- | --- |
| React + TypeScript + Vite app in `apps/web` | Express API, PostgreSQL/PostGIS, Drizzle, Supabase, Stripe, Mapbox |
| Mock Dublin data, in-memory state (resets on reload) | Persistence, real sign-in, email |
| Role switcher (Attendee / Organiser / Venue operator) | Real RBAC and 403s from a server |
| State names and blocked actions from the state tables | Concurrency guarantees (these are DB constraints in the real system) |
| WCAG 2.1 AA fixes to the export | Mobile app (`apps/mobile`) |

Only one new runtime dependency is planned: **React Router**. Section 10 asked about tests; Playwright and axe-core were chosen (D-021), and Vitest was added later for unit tests (D-052).

## 2. Folder layout

```
prototype/
  AI_LOG.md                       ← AI citation log (CLAUDE.md, ADR 012)
  apps/web/                       ← the prototype (ADR 003 layout)
    package.json                  ← packageManager: pnpm@10, run with `corepack pnpm`
    vite.config.ts  tsconfig.json  index.html
    src/
      main.tsx                    ← mounts <App/> inside <BrowserRouter> + <StoreProvider>
      App.tsx                     ← route table + app shell (top bar, skip link, toasts)
      domain/
        types.ts                  ← entity types (stand-in for packages/shared)
        rules.ts                  ← pure guard functions: canPublish, canCreateEvent…
        format.ts                 ← money (cents → €), Europe/Dublin dates, distance
      data/
        seed.ts                   ← venues, stops, events, ticket types, bookings, posts
      state/
        store.tsx                 ← React context + useReducer; actions call rules.ts
      components/                 ← TopBar, ProfileMenu, Icon, EventCard, MapPanel,
                                    TicketModal, Dialog (focus trap), FilterBar,
                                    FilterDrawer, StatusPill, BlockedNotice, QrPlaceholder,
                                    NotificationsMenu, Toast
      screens/
        attendee/  WhatsOn, EventPage, Checkout, MyTickets, CommunityIndex, Community
        organiser/ OrganiserHome, VenueSearch, VenuePage, BookingDetail, EventEditor
        venue/     VenueHome, BookingReview
        HostLanding, NotFound
      styles/
        tokens.css                ← colours, type, spacing, focus ring
        base.css                  ← reset, focus-visible, reduced motion, skip link
        explore.css               ← ported from the export (top bar, search, cards, map, modal)
        screens.css               ← new screens in the same language
  docs/prototype/
    PLAN.md  DECISIONS.md  README.md (at the end)
```

`design/figma-prototype/` is read-only. Its CSS is copied across and adapted, not imported. Nothing in `.figma/` is used.

## 3. Routes

| Route | Screen | Role view |
| --- | --- | --- |
| `/` | What's on: list + illustrated map, search, chips, filter drawer | Attendee (also guest-like default) |
| `/events/:eventId` | Event page; ticket modal opens from here | Any |
| `/checkout` | Mock checkout with 10-min Reserved hold and full price | Attendee |
| `/tickets` | My tickets (Paid / Checked In), QR placeholder | Attendee |
| `/community` | Communities I can join (events I hold tickets for) | Attendee |
| `/events/:eventId/community` | Event community: posts, reply, attending-alone toggle | Ticket holder / organiser |
| `/host` | "For venues & organisers" landing: explains roles, switch buttons | Any |
| `/organiser` | Organiser home: my bookings, my events, "Create event" (EX1 guard) | Organiser |
| `/organiser/venues` | Venue search (guests, date, distance, nearest stop) | Organiser |
| `/venues/:venueId` | Venue page + booking request form | Organiser |
| `/organiser/bookings/:bookingId` | Booking detail: status timeline, confirm deposit, create event | Organiser |
| `/organiser/events/:eventId` | Event editor: details, ticket types, publish (EX3 guard) | Organiser |
| `/venue` | Venue operator home: incoming requests by status | Venue operator |
| `/venue/bookings/:bookingId` | Review a request: approve / decline (with reason), clash warning | Venue operator |
| `*` | Not found | |

The top bar shows different tabs for each role view (FR 4):
- **Attendee:** What's on · My tickets · Community
- **Organiser:** Dashboard · Find a venue · My events
- **Venue operator:** Requests · My venue

The active tab uses `aria-current="page"`. Switching role sends you to that role's home screen.

## 4. Screens, components and what they demonstrate

### Journey 1: Attendee, discover and buy (priority 1)

| Screen | Contents | Requirements |
| --- | --- | --- |
| What's on | Export layout. The What/Where/When panel becomes real inputs: keyword, area, date range. Category chips plus a "Saved" chip. Filter drawer: max price slider, "welcoming if you're coming on your own" switch. Event cards (category pill, save heart, "X going", price). Illustrated map with pins named for screen readers and a detail card. "Coming on your own?" banner. Empty state when filters match nothing. | FR 37 (map, illustrated), FR 39, FR 41, FR 42 (view/save logged in memory) |
| Event page | New screen. Hero image, category, date in Europe/Dublin time, venue, area, **nearest transport stop + walking distance**, organiser and rating, description, ticket types with availability (remaining / Sold Out), small illustrated location map, save, "Get tickets". Community link once a ticket is held. | FR 40, FR 32 (Sold Out shown), FR 46 TX1 (can't buy Draft/Sold Out) |
| Ticket modal | Export modal, now with ticket-type rows, a quantity counter capped at the per-order maximum and stock, and a running total. Accessible dialog. | FR 28 (max per order), FR 46 |
| Checkout | New screen. Order summary, **subtotal / promo discount (none) / booking fee (included) / total** before the pay button. "Tickets held for 10:00" countdown; the tickets are **Reserved**. "Pay €X (test mode)" → **Paid**. If the countdown expires, they're **Released** and the screen explains why. Clear "no card details are collected" note. | FR 46 (TT1, TT2), FR 47, FR 49 (TT3), NFR 8, NFR 15 |
| My tickets | New screen. Tickets grouped by event, status pill (Paid / Checked In), placeholder QR drawn from a random token, order reference. Seed data includes one past **Checked In** ticket so history shows. | FR 50, FR 51 |

### Journey 2: Organiser and venue, book and publish (priority 2)

| Screen | Contents | Requirements |
| --- | --- | --- |
| Host landing | Explains that one account holds several roles. Buttons switch to the Organiser or Venue operator view. | FR 4 |
| Organiser home | My bookings (with state pills) and my events (Draft / Published). "Create event" is always visible; with no Confirmed booking it opens a **blocked notice: "You need a Confirmed booking first: book a venue"** (EX1). | FR 26, EX1 |
| Venue search | Filters: guests, date, max distance from a chosen point (city centre / Smithfield / Dún Laoghaire), budget. Results list shows distance, standing/seated capacity, price guide, **nearest stop + metres**. Illustrated map with venue pins. Venues too small for the guest count are hidden; venues with a clash on that date show "Not available on this date". | FR 15, FR 16 (partial) |
| Venue page | Photos, facilities, packages with price and deposit, availability windows, nearest stop, map. Booking request form: date, start and end time inside an availability window, package, guests, message → **Pending**. | FR 16, FR 11, FR 19 (BT1) |
| Venue operator home | *(after switching role)* Requests grouped Pending / Approved / Confirmed / other. | FR 20 |
| Booking review | Request details, **clashing bookings listed**, Approve → **Approved** (BT2), Decline with a required reason → **Rejected** (BT3). Approving is blocked when it would overlap another Approved or Confirmed booking. | FR 20, FR 21 (BX2) |
| Booking detail (organiser) | Status timeline Pending → Approved → Confirmed. "Confirm with deposit €X (test mode)" → **Confirmed** (BT6). "Create event from this booking" is enabled only when Confirmed; otherwise a blocked notice explains why. | FR 22, FR 26 (ET1, EX1) |
| Event editor | Creates a **Draft** event pre-filled from the booking (venue, times, location copied from the venue). Fields: title, category, description, start/end (validated inside the booking range), cover image picked from presets with alt text. Ticket types: add name, price, quantity, max per order. **Publish is blocked with "Add at least one ticket type" (EX3)** until one exists; also blocked if the booking isn't Confirmed (EX2). Publish → **Published** → link "See it on the map". | FR 26, FR 27, FR 28, FR 29 (ET2, EX2, EX3) |
| What's on | The new event appears as a card and a map pin at its venue. | FR 37 |

### Journey 3: Community (nice to have)

| Screen | Contents | Requirements |
| --- | --- | --- |
| Community index | Lists communities for events where you hold a Paid ticket. Empty state links back to What's on. | FR 58 |
| Event community | Gate: without a ticket, a blocked notice says "Only ticket holders and the organiser can see this community". With a ticket: posts (seeded), new post, reply, delete own post. **"I'm attending alone"** and **"Open to messages"** switches; the attendee list shows who's going alone. Closing date shown ("Closes to new posts on …", end + 7 days). | FR 58, FR 59 (no realtime: posts appear immediately in local state), FR 60 |

### Shared components

- **TopBar:** brand mark and wordmark "converge", role-aware tabs with `aria-current`, "For venues & organisers", notifications bell (labelled, shows in-memory notifications such as "Booking approved"), and a profile button that opens the menu with the role switcher. Below 760px everything goes into the hamburger panel, including the role switcher (the export hides the profile on mobile).
- **Dialog:** `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, Escape to close, focus returned to the opener, background scroll locked.
- **BlockedNotice:** an inline panel that names the rule (e.g. "EX3 · Can't publish yet"), explains it and links to the fix. Buttons stay focusable and use `aria-disabled` plus `aria-describedby`, so screen-reader users hear why an action is blocked.
- **StatusPill:** one colour scheme per state family (booking / event / ticket), with text, never colour alone.
- **QrPlaceholder:** an SVG grid generated from the ticket's random token, labelled "QR code placeholder for ticket …".
- **Toast:** an `aria-live="polite"` region announcing state changes ("Booking moved to Approved").

## 5. Mock data shape (`domain/types.ts`)

The types follow the ERD's field names in camelCase. Money is in integer cents, times are ISO UTC strings, and dates are shown in `Europe/Dublin`.

```ts
type Role = 'attendee' | 'organiser' | 'venue_operator';
type BookingStatus = 'Pending' | 'Approved' | 'Confirmed' | 'Rejected' | 'Cancelled' | 'Expired' | 'Completed';
type EventStatus   = 'Draft' | 'Published' | 'Sold Out' | 'Completed' | 'Cancelled';
type TicketStatus  = 'Reserved' | 'Paid' | 'Checked In' | 'Released' | 'Refunded' | 'No Show';

interface TransitStop { id; name; mode: 'Luas' | 'DART' | 'Dublin Bus'; line? }
interface Venue { id; name; description; address; area; eircode; lat; lon;
  map: { x: number; y: number };            // % position on the illustrated map
  nearestStopId; nearestStopM;               // in the real system a trigger derives these
  capacityStanding; capacitySeated; facilities: string[]; photos: {url; alt}[];
  packages: VenuePackage[]; availability: { startsAt; endsAt }[]; operatorId }
interface VenuePackage { id; name; model: 'flat_fee'|'per_person'|'minimum_spend';
  priceCents; depositCents; minGuests; maxGuests; inclusions: string[] }
interface Booking { id; venueId; packageId; organiserId; startsAt; endsAt;
  expectedGuests; message; status: BookingStatus; declineReason?; history: {status; at}[] }
interface ConvergeEvent { id; bookingId; venueId; organiserId; category; title; description;
  startsAt; endsAt; status: EventStatus; coverImage: {url; alt}; goingCount; welcomingSolo: boolean }
interface TicketType { id; eventId; name; description; priceCents; quantityTotal;
  quantitySold; maxPerOrder }
interface Order { id; eventId; items: {ticketTypeId; quantity; unitPriceCents}[];
  subtotalCents; discountCents; feeCents; totalCents; status; expiresAt; paymentRef? }
interface Ticket { id; orderId; eventId; ticketTypeId; holderId; qrToken; status: TicketStatus }
interface Post { id; eventId; authorId; parentId?; body; createdAt }
interface AttendeeStatus { eventId; userId; attendingAlone; openToMessages }
interface Interaction { userId; eventId?; venueId?; kind: 'view'|'save'|'purchase'|...; at }
```

**Seed data (believable Dublin):**
- **Users:** one demo account, *Aoife Kelly* ("AK", matching the export avatar), with all three roles. Plus a handful of other attendees and a second organiser for the clash scenario.
- **Venues:**
  - The four from the export: The Cobblestone (Luas Smithfield), The Fumbally (Dublin Bus, Clanbrassil St), The National Stadium (Dublin Bus, South Circular Rd) and East Pier (DART Dún Laoghaire).
  - Three **fictional** bookable venues for journey 2: a canal-side function room near Portobello, a warehouse studio in Dublin 8 near Luas James's, and a loft above a bar near Tara Street DART. These have packages, deposits and availability windows.
- **Events:** the four from the export, all Published. Same titles, venues, prices, images and descriptions, but **re-dated into late November 2026** (today is 14 November 2026; August would already be past).
- **Ticket types:** General admission per event, plus one second type on one event to show multiple types. One event is nearly sold out.
- **Bookings:** the operator-side seed includes one Pending request from another organiser that will clash with the demo booking, so FR 21 can be shown.
- **Posts:** three or four community posts per event.

## 6. State and rules

- **One store, `useReducer` + context.** Actions like `requestBooking`, `approveBooking`, `confirmDeposit`, `createEventFromBooking`, `addTicketType`, `publishEvent`, `reserveTickets`, `payOrder` and `releaseOrder` each call a guard in `domain/rules.ts` first. If the guard fails, the store doesn't change and the UI shows the reason. This mirrors the service layer in ADR 002 and the "no side effects" rule in FR 3.
- **Guards map 1:1 to the state tables:**
  - BT1/BX1: request inside availability, not over a Confirmed slot
  - BT2/BX2: approve only if no overlapping Approved or Confirmed booking
  - BT3: decline needs a reason
  - BT6: confirm only from Approved
  - ET1/EX1: create an event only from my Confirmed booking with no event yet
  - ET2/EX2/EX3: publish only from Draft, with a Confirmed booking and at least one ticket type
  - TT1/TX1: reserve only for Published events within stock and the per-order maximum
  - TT2: pay only a Reserved order before it expires
  - TT3: expiry releases the hold
  - ET5: last ticket sold → Sold Out
- The **current role** is a UI view only (FR 4). Role-gated screens show "Switch to Organiser to see this" instead of a server 403.

## 7. Accessibility plan (NFR 21) and responsive plan (NFR 20)

| Export issue | Fix |
| --- | --- |
| Clickable `<article>` cards aren't keyboard reachable | The card title is a real `<a>` (router `Link`) to the event page, stretched over the card with a pseudo-element. The save button stays a separate `<button>`, so there are no nested interactive elements. |
| No focus styles | Global `:focus-visible` with a 3px ink outline and 2px offset. On dark surfaces (search panel, ink buttons) the outline is yellow. |
| Modal lacks dialog semantics | Shared `Dialog` component (section 4). |
| Tabs lack `aria-current` | `NavLink` sets `aria-current="page"`. |
| Map pins say only "€22" | `aria-label="The Corner House Sessions, Sat 21 Nov, from €22"` and `aria-pressed` for the selected pin. The map gets `role="region"` and `aria-label="Illustrated map of events"`, and the list stays the primary route. |
| Profile and zoom buttons unnamed | "Account and role menu" (`aria-haspopup`, `aria-expanded`); "Zoom in" / "Zoom out" (these scale the illustration). |
| Filter toggle unlabelled, no state | `aria-expanded` + `aria-controls` on the Filters button. The drawer's toggle becomes `role="switch"` with `aria-checked` and a visible label. The price slider is a real `<input type="range">` with a label and value text. |
| Mobile menu button | `aria-expanded`, a label that changes ("Open menu" / "Close menu"). |

**Contrast** (measured with the WCAG formula; values to change in bold):

| Pair | Ratio | Action |
| --- | --- | --- |
| muted `#66716b` on paper | 4.58 | OK for text on paper. **Fails on the filter drawer `#ebe8de` (4.14)** → use `#59645e` there (5.56). |
| nav tab `#77766f` on paper | **4.11** | Use muted `#66716b` (4.58). |
| date / orange text `#e24e34`, h1 em `#d84f2f` on paper | **3.53 / 3.73** | Text-orange token `#b8401f` (5.00). The brand orange `#e8633a` stays for fills and decoration only. |
| white on orange `#e8633a` (saved heart) | 3.35 | OK as a non-text icon (≥3:1). |
| yellow `#f2c84b` on paper | **1.44** | Never used for text or as the only focus cue on paper. Ink on yellow is 7.99 ✓, yellow on ink is 7.99 ✓. |
| map labels `#81857c` on map `#dedfd7` | **2.80** | Darken to `#5d6158` (4.72). |
| search labels `#a4a59d` on ink | 5.14 | OK. |

Also planned:
- Raise the export's 7–9px micro-labels to at least 11px.
- Keep the British English copy.
- Give every image alt text; decorative images use `alt=""`.
- Add a skip link to `<main>`.
- `prefers-reduced-motion: reduce` turns off transitions, the hover zoom, the drawer and modal animations and smooth scrolling.

**Responsive:**
- Keep the export breakpoints of 1000px, 760px and 420px, and test at 360, 420, 760, 1000, 1440 and 1920px.
- Set the body `min-width` to 360px. *(Later lowered to 320px, D-058.)*
- Limit `main` to 1410px wide.
- Stack the new screens' forms and tables into cards below 760px.
- Stop horizontal page scroll; the chip row still scrolls on its own.

## 8. Branding

Rename "gather" to **Converge**. The wordmark is lower-case "converge" to match the export's style, and the three-dot mark stays. "Gather home" becomes "Converge home". Logged in DECISIONS.md.

## 9. Deliberately left out

| Item | Why |
| --- | --- |
| Express API, DB, Supabase, Stripe, Mapbox, keys | You asked for front-end only. The real system follows ADR 002/004/007/008/011. |
| Real map, clustering, viewport loading (FR 37 detail), real radius queries | The illustrated map stays (ADR 007 deviation, logged). Distance in venue search uses a haversine over mock lat/lon. In the real system PostGIS `ST_DWithin` does this. |
| Sign-in, email verification (FR 1–2) | Role switcher only, as you asked. |
| Recommendations (FR 43–45) | No ML. Event order is by date. |
| Booking messages, withdraw/cancel, expiry jobs (FR 23–25) | Not on the critical path. States exist in types but have no buttons, except "Decline". |
| Refunds, check-in scanner, transfers (FR 52–57) | Not in the requested journeys. One seed ticket is Checked In to show the state. |
| Analytics, admin, promo codes, reviews, DMs, moderation, reports | Outside the three journeys. *(Analytics was added later; see ANALYTICS-PLAN.md.)* |
| Realtime | Posts appear instantly because state is local. NFR 18's fallback isn't meaningful here. |
| Persistence | State resets on reload. The profile menu has a "Reset demo" item. |
| Automated tests (NFR 28) | Decided in section 10. |

## 10. Open questions and how they were resolved

1. **Tests.** CLAUDE.md asks for tests on state transitions, and NFR 28 requires them. **Resolved:** Playwright journey tests with axe-core accessibility scans (D-021, approved 2026-11-14), then Vitest unit tests for every guard in `domain/rules.ts` (D-052, 2026-11-20).
2. **Seed venues.** Real names for the four export venues (as the export does) and fictional names for the three bookable venues, because their packages and prices are invented. **Resolved:** approved (D-014).
3. **Event dates.** Move the four export events from August to 21–28 November 2026. **Resolved:** approved (D-013).

## 11. Build order

1. Scaffold `apps/web` (Vite, React 19, TS, React Router). Port tokens and export CSS, plus focus, reduced-motion and contrast fixes. Add the top bar with the role switcher.
2. Seed data + store + rules.
3. **Journey 1:** What's on → event page → ticket modal → checkout → My tickets. Check that `corepack pnpm dev` and `corepack pnpm build` (typecheck) pass. **Stop for your click-through.**
4. **Journey 2:** host landing, organiser home, venue search, venue page, operator review, booking detail, event editor, publish → map.
5. **Journey 3:** community index + community page.
6. `docs/prototype/README.md` with run steps, click-through scripts and known gaps.

