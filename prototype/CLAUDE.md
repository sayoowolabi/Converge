Converge — project context for Claude Code

Final Year Project (FYP) by F. Owolabi (C23354821). Converge is an event and venue platform for Ireland: venue listing and booking, event creation and ticketing, map-based discovery, recommendations, event communities and analytics.

Full design docs live in docs/ (see "Reference docs" at the bottom). When this file and a doc disagree, the doc with the later date wins; flag the conflict to me.

Stack (from the ADRs — do not swap without asking)
TypeScript everywhere (ADR 001). Strict mode can be loosened early on, tightened later.
Monorepo (ADR 003): apps/api (Express), apps/web (React), apps/mobile (React Native + Expo, dev build not Expo Go), packages/shared (entity types + Zod schemas).
API: Express, layered: routes → controllers → services → data access (ADR 002, NFR 26). One module per domain: accounts, venues, bookings, events, ticketing, communities, recommendations, analytics.
DB: PostgreSQL 16 + PostGIS 3.4. Supabase-hosted in prod; local dev uses Docker Compose with a postgis/postgis image (ADR 004). One Postgres schema per module: auth, venues, bookings, events, ticketing, community, platform, analytics, geo, ml.
ORM: Drizzle + drizzle-kit (ADR 005). schema.ts is the single source of types. Geography columns use a small custom type. Spatial queries and EXCLUDE constraints are raw SQL via Drizzle's sql tag / hand-written migrations — mark them as deliberate exceptions.
Auth: Supabase Auth for identity only. Express verifies the access token on every request, then loads roles from Converge's own tables. RBAC is ours, in Express middleware (ADR 008).
Clients never touch the DB directly — all data goes through the Express API (ADR 011, NFR 7).
Maps: Mapbox GL JS (web), Mapbox RN SDK (mobile). PostGIS decides what's in range; Mapbox only displays. Tokens via env vars, never committed (ADR 007, NFR 10).
Payments: Stripe test mode only. Never store card data, only payment/refund IDs (NFR 8, WN 1).
Realtime: Supabase Realtime for community posts; must degrade to refresh (ADR 009, NFR 18).
ML: separate Python 3.12 FastAPI service converge-ml (scikit-learn, PyTorch, pandas). Batch jobs only; never on the request path. No external LLM for core features.
Domain rules that must hold (enforced in the DB, not just the app — NFR 13)
Roles: guest, attendee, organiser, venue_operator, admin. One user may hold several. Scope checks: venue_members (owner/manager/staff), organisation_members (owner/admin/member). Anything outside permissions → 403, no side effects.
Booking states: Pending → Approved → Confirmed (deposit paid) → Completed; also Rejected, Withdrawn/Cancelled, Expired (72 h with no response). No two Approved/Confirmed bookings may overlap at a venue: EXCLUDE USING gist (venue_id WITH =, during WITH &&) WHERE status IN ('approved','confirmed'). Bookings must sit inside venue_availability; availability windows can't overlap.
Event states: Draft → Published ⇄ Sold Out → Completed; Cancelled; Deleted (Draft only). An event needs a Confirmed booking (one event per booking), its times must fall inside the booking range, and its location is copied from the venue by trigger. Can't publish without a ticket type. Can't unpublish once tickets are sold.
Ticket states: Reserved (10-min hold) → Paid → Checked In; Released, Refunded, No Show. No overselling: CHECK (quantity_sold <= quantity_total) + atomic conditional UPDATE. QR tokens are random and unique; check-in is a single atomic UPDATE ... WHERE qr_token=$1 AND event_id=$2 AND status='paid' AND checked_in_at IS NULL RETURNING id. Log every scan in ticket_scans. Each Stripe webhook is processed exactly once (NFR 14).
Money: integer cents + char(3) currency (EUR). Time: timestamptz, stored UTC, shown in Europe/Dublin. Ranges use tstzrange.
IDs: UUID PKs for public entities, smallint for lookups, bigint identity for logs.
Statuses are Postgres enums. Use the state names above (state tables win over the older ERD).
Community: visible to ticket holders + organiser only; closes to new posts 7 days after the event.
Spatial rules
Points are geography(Point, 4326); area polygons geometry(MultiPolygon, 4326).
Venues are the location source of truth; events hold a trigger-maintained copy.
Triggers derive venues.area_id and nearest_stop_id / nearest_stop_m (KNN within 2 km).
Published venues must have a location; every location must be inside geo.ireland_bbox().
Indexes: partial GiST on events (location, starts_at) WHERE status='published' (needs btree_gist); partial GiST on published venues.
Use only index-friendly operators: ST_DWithin for radius (never ST_Distance < x), && for viewports, ORDER BY location <-> $point for nearest-N.
Never store user coordinates. The client sends lat/lon per request; discard after use (GDPR).
Reference SQL: docs/converge_spatial_schema.sql.
Recommendations (summary — full detail in docs/ml-design.md)
Events: candidates via SQL (published, next 60 days, ST_DWithin 25 km default), then score = a(n)·(w_cf·CF + w_cb·CB) + (1−a(n))·(w_p·POP + w_cbi·CB_interests) + w_g·GEO, with a(n) = n/(n+k), k≈10, and GEO = (1 + d/d0)^(-β). CF/CB precomputed hourly into ml.user_event_scores; GEO computed per request. Fallback: POP + GEO + CB_interests. Return the strongest component as the reason string.
Interaction weights: view 1, save 3, share 3, post 3, purchase 5, attend 5.
Log user_event_interactions and venue_interactions from the very first screen that shows events or venues — this data can't be back-filled.
How to work in this repo
This is a prototype: favour a thin vertical slice that runs end-to-end over breadth. Ask me before adding a dependency or a new service.
Validate every request body with the shared Zod schemas; parameterise all SQL.
Write tests for state transitions, booking clashes, overselling and permissions as you touch them (NFR 28).
AI citation (ADR 012, NFR 29): for every change you make, append an entry to AI_LOG.md — date, one-line prompt summary, files affected — and suggest a commit message.
Use British English in UI copy and docs.
Reference docs

Read these when a task needs the detail (they are not auto-loaded, to keep context small):

docs/requirements.md — FR 1–75, NFR 1–32, out-of-scope, open issues
docs/erd.md — all 45 tables, constraints, Mermaid ERD
docs/spatial-design.md and docs/converge_spatial_schema.sql
docs/ml-design.md — recommender, venue ranker, forecasting, evaluation
docs/Converge ADR.pdf — ADR 001–012