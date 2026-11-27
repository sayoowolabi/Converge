# Converge — Database Design (ERD)

Option B: normalised PostgreSQL + PostGIS core, JSONB only for free-form data that is never filtered, joined or constrained. One PostgreSQL schema per module (NFR22): auth, venues, bookings, events, ticketing, community, platform, analytics, geo. 45 tables. Extensions: postgis, btree_gist, citext, pgcrypto. Spatial design and benchmarks: see *Spatial schema design*.

Published ERD page: https://claude.ai/artifact/XSm3oJHM4cUWhHbuDQ6GCT

## Key constraints
- No double bookings (FR10): booking_requests EXCLUDE USING gist (venue_id WITH =, during WITH &&) WHERE status = 'approved'.
- Bookings inside availability (FR8, FR15): trigger, during <@ venue_availability.available.
- No overlapping availability windows: EXCLUDE on venue_availability (venue_id, available).
- Event needs a confirmed booking (FR19): events UNIQUE(booking_id) + trigger (booking approved, event range <@ during), CHECK ends_at > starts_at.
- No overselling (FR34): CHECK quantity_sold <= quantity_total; atomic conditional UPDATE in the order transaction; job releases expired holds (orders.expires_at).
- Single-use QR (FR35–37): UNIQUE qr_token; check-in = UPDATE ... WHERE qr_token=$1 AND event_id=$2 AND status='valid' AND checked_in_at IS NULL RETURNING id; all attempts logged in ticket_scans.
- Permissions (FR3, FR12, NFR7): user_roles (global) + venue_members / organisation_members (scope), enforced in Express middleware.
- Community window (FR41): posts only while now() < events.community_closes_at (default end + 7 days).
- event_reviews UNIQUE(event_id, user_id), rating 1–5. promo_codes UNIQUE(event_id, code) on citext.
- venue_packages CHECK ((model = 'revenue_share') = (revenue_share_pct IS NOT NULL)).
- GDPR (FR5, NFR9): anonymise users rather than delete; keep order/ticket FKs.
- Event location follows venue: trigger copies venues.location and area_id into events on insert; venue moves propagate to its events.
- Derived spatial data: trigger sets venues.area_id (smallest covering geo.areas polygon, ST_Covers) and nearest_stop_id / nearest_stop_m (KNN within 2 km); geo.refresh_nearest_stops() after each GTFS import.
- Valid locations: CHECK (status <> 'published' OR location IS NOT NULL); CHECK (ST_Intersects(location, geo.ireland_bbox())).
- No stored user coordinates (NFR9): client position used per request only.

## Spatial indexes
- events: partial multicolumn GiST (location, starts_at) WHERE status = 'published' (btree_gist) — map, radius, date (FR26–28); 1.7 ms/query over 200k events in testing.
- venues: partial GiST (location) WHERE status = 'published' (FR13).
- geo.areas (geom), geo.transit_stops (location): GiST, used by the derivation triggers.
- events (area_id, starts_at) WHERE status = 'published': B-tree for area filters/analytics.
- Query patterns: ST_DWithin (radius), && (viewport), ORDER BY location <-> point (nearest N).

## JSONB columns
users.settings, organisations.social_links, venues.opening_hours, venues.house_rules, venue_packages.inclusions, booking_requests.requirements, events.details, messages.attachments, notifications.payload, admin_actions.details, ai_insights.content. Deliberately relational: facilities, package pricing, ticket quantities.

## Analytics views
v_event_sales_daily (FR45), v_organiser_dashboard (FR45), v_venue_dashboard (FR46, FR47), mv_event_popularity materialised hourly for cold start (FR32).

## Proposed additions not yet in requirements
- organisations / organisation_members: both interviewees organise as a group.
- venue_packages.model pricing model: inconsistent venue pricing in both interviews.
- event_reviews: Interview 2 asked for public star ratings.
- ticket_scans: supports FR37 and check-in analytics.
- geo.areas, geo.transit_stops, venues.nearest_stop_m: location and public-transport access were the top venue criteria in both interviews (NTA GTFS open data, CC BY 4.0).

## Conventions
UUID PKs for public entities, smallint for lookups, bigint identity for logs; money as integer cents + char(3) currency (EUR); timestamptz and tstzrange; geography(Point,4326) — venues are the source of truth, events hold a trigger-maintained copy; area polygons geometry(MultiPolygon,4326); PostgreSQL enums for statuses; created_at/updated_at on mutable tables.

## Mermaid source

### Overview
```mermaid
erDiagram
  users ||--o{ user_roles : "holds"
  users ||--o{ organisation_members : "joins"
  organisations ||--o{ organisation_members : "has"
  users ||--o{ venue_members : "manages"
  venues ||--o{ venue_members : "staffed by"
  venues ||--o{ venue_packages : "offers"
  venues ||--o{ venue_availability : "open during"
  venues ||--o{ booking_requests : "receives"
  users ||--o{ booking_requests : "submits"
  venue_packages |o--o{ booking_requests : "priced by"
  booking_requests ||--o| events : "confirmed as"
  booking_requests |o--o| conversations : "discussed in"
  categories ||--o{ events : "classifies"
  events ||--o{ ticket_types : "sells"
  users ||--o{ orders : "places"
  orders ||--|{ order_items : "contains"
  ticket_types ||--o{ order_items : "bought as"
  order_items ||--|{ tickets : "issues"
  events ||--o{ event_posts : "hosts"
  conversations ||--o{ messages : "contains"
  users ||--o{ user_event_interactions : "generates"
  events ||--o{ user_event_interactions : "receives"
  venues ||--o{ bar_sales : "records"
  areas |o--o{ venues : "contains"
  transit_stops |o--o{ venues : "nearest to"
```

### auth
```mermaid
erDiagram
  users {
    uuid id PK
    citext email UK
    text password_hash "bcrypt, NFR5"
    text full_name
    text avatar_url
    text bio
    user_status status "active, suspended, deleted"
    jsonb settings "privacy and notification prefs"
    timestamptz email_verified_at
    timestamptz last_login_at
    timestamptz deleted_at "set on anonymisation"
    timestamptz created_at
    timestamptz updated_at
  }
  user_roles {
    uuid user_id PK,FK
    app_role role PK "attendee, organiser, venue_operator, admin"
    timestamptz granted_at
  }
  auth_tokens {
    uuid id PK
    uuid user_id FK
    token_purpose purpose "refresh, password_reset, email_verify"
    text token_hash UK "never the raw token"
    timestamptz expires_at
    timestamptz used_at
    timestamptz revoked_at
    timestamptz created_at
  }
  organisations {
    uuid id PK
    text name
    text slug UK
    text description
    text logo_url
    jsonb social_links
    uuid created_by FK
    timestamptz created_at
  }
  organisation_members {
    uuid organisation_id PK,FK
    uuid user_id PK,FK
    org_role role "owner, admin, member"
    timestamptz joined_at
  }
  user_interests {
    uuid user_id PK,FK
    smallint category_id PK,FK
  }
  data_export_requests {
    uuid id PK
    uuid user_id FK
    export_status status "pending, ready, expired"
    text file_url
    timestamptz requested_at
    timestamptz completed_at
  }
  users ||--o{ user_roles : "holds"
  users ||--o{ auth_tokens : "is issued"
  users ||--o{ organisations : "creates"
  organisations ||--o{ organisation_members : "has"
  users ||--o{ organisation_members : "joins"
  users ||--o{ user_interests : "declares"
  categories ||--o{ user_interests : "chosen in"
  users ||--o{ data_export_requests : "requests"
```

### venues
```mermaid
erDiagram
  venues {
    uuid id PK
    text name
    text slug UK
    text description
    text address_line1
    text address_line2
    text city
    text county
    text eircode
    geography location "Point SRID 4326, partial GiST, nullable while draft"
    location_source location_source "geocoded_eircode, geocoded_address, pin_dropped"
    timestamptz location_updated_at
    int area_id FK "derived by trigger"
    int nearest_stop_id FK "derived by trigger, KNN within 2 km"
    int nearest_stop_m "metres to nearest stop"
    int capacity_standing
    int capacity_seated
    jsonb opening_hours
    jsonb house_rules
    text contact_email
    text contact_phone
    listing_status status "draft, published, archived"
    timestamptz created_at
    timestamptz updated_at
  }
  venue_members {
    uuid venue_id PK,FK
    uuid user_id PK,FK
    venue_role role "owner, manager, staff"
    uuid added_by FK
    timestamptz added_at
  }
  venue_photos {
    uuid id PK
    uuid venue_id FK
    text url
    text alt_text "NFR16"
    smallint sort_order
  }
  facilities {
    smallint id PK
    text name UK "projector, speakers, mics..."
    facility_group grouping "av, seating, catering, access"
  }
  venue_facilities {
    uuid venue_id PK,FK
    smallint facility_id PK,FK
    int quantity
    text notes
  }
  venue_packages {
    uuid id PK
    uuid venue_id FK
    text name
    text description
    pricing_model model "flat_fee, per_person, minimum_spend, revenue_share"
    int price_cents "fee, per-head rate or min spend"
    numeric revenue_share_pct "only for revenue_share"
    int deposit_cents
    int min_guests
    int max_guests
    jsonb inclusions
    boolean is_active
  }
  venue_availability {
    uuid id PK
    uuid venue_id FK
    tstzrange available "no overlapping windows per venue"
    text note
    timestamptz created_at
  }
  users ||--o{ venue_members : "manages"
  venues ||--o{ venue_members : "staffed by"
  venues ||--o{ venue_photos : "shows"
  venues ||--o{ venue_facilities : "has"
  facilities ||--o{ venue_facilities : "provided at"
  venues ||--o{ venue_packages : "offers"
  venues ||--o{ venue_availability : "open during"
  areas |o--o{ venues : "contains"
  transit_stops |o--o{ venues : "nearest to"
```

### bookings
```mermaid
erDiagram
  booking_requests {
    uuid id PK
    uuid venue_id FK
    uuid package_id FK "nullable"
    uuid organiser_id FK
    uuid organisation_id FK "nullable"
    tstzrange during "EXCLUDE overlap where approved"
    int expected_guests
    booking_status status "pending, approved, declined, cancelled, expired"
    text message
    jsonb requirements "equipment, layout, catering"
    int quoted_price_cents
    uuid decided_by FK
    timestamptz decided_at
    text decline_reason
    timestamptz created_at
    timestamptz updated_at
  }
  shortlisted_venues {
    uuid user_id PK,FK
    uuid venue_id PK,FK
    text note
    timestamptz added_at
  }
  venues ||--o{ booking_requests : "receives"
  venue_packages |o--o{ booking_requests : "priced by"
  users ||--o{ booking_requests : "submits"
  organisations |o--o{ booking_requests : "on behalf of"
  users ||--o{ shortlisted_venues : "shortlists"
  venues ||--o{ shortlisted_venues : "shortlisted in"
  booking_requests ||--o| events : "confirmed as"
  booking_requests |o--o| conversations : "discussed in"
```

### events
```mermaid
erDiagram
  categories {
    smallint id PK
    text name UK
    text slug UK
    text icon
  }
  events {
    uuid id PK
    uuid booking_id FK,UK "one event per approved booking"
    uuid venue_id FK "copied from booking for map queries"
    geography location "copied from venue by trigger"
    int area_id FK "copied from venue by trigger"
    uuid organiser_id FK
    uuid organisation_id FK "nullable"
    smallint category_id FK
    text title
    text slug UK
    text description
    timestamptz starts_at "inside booking range"
    timestamptz ends_at
    event_status status "draft, published, cancelled, completed"
    int min_price_cents "cheapest ticket, for price filter"
    text cover_image_url
    jsonb details "age limit, dress code, tags"
    timestamptz community_closes_at "default ends_at + 7 days"
    timestamptz published_at
    timestamptz cancelled_at
    text cancellation_reason
    tsvector search_vector "GIN index"
    timestamptz created_at
    timestamptz updated_at
  }
  event_images {
    uuid id PK
    uuid event_id FK
    text url
    text alt_text
    smallint sort_order
  }
  saved_events {
    uuid user_id PK,FK
    uuid event_id PK,FK
    timestamptz saved_at
  }
  announcements {
    uuid id PK
    uuid event_id FK
    uuid author_id FK
    text title
    text body
    timestamptz sent_at
  }
  event_reviews {
    uuid id PK
    uuid event_id FK
    uuid user_id FK
    smallint rating "1 to 5"
    text comment
    timestamptz created_at
  }
  booking_requests ||--o| events : "confirmed as"
  venues ||--o{ events : "hosts"
  users ||--o{ events : "organises"
  categories ||--o{ events : "classifies"
  events ||--o{ event_images : "shows"
  users ||--o{ saved_events : "saves"
  events ||--o{ saved_events : "saved in"
  events ||--o{ announcements : "broadcasts"
  events ||--o{ event_reviews : "rated in"
  users ||--o{ event_reviews : "writes"
  areas |o--o{ events : "contains"
```

### ticketing
```mermaid
erDiagram
  ticket_types {
    uuid id PK
    uuid event_id FK
    text name
    text description
    int price_cents
    char currency
    int quantity_total
    int quantity_sold "CHECK sold <= total"
    smallint max_per_order
    timestamptz sales_start_at
    timestamptz sales_end_at
    smallint sort_order
  }
  promo_codes {
    uuid id PK
    uuid event_id FK
    citext code "unique per event"
    discount_type discount "percent, fixed"
    int discount_value
    int max_uses
    int times_used
    timestamptz valid_from
    timestamptz valid_until
  }
  orders {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    uuid promo_code_id FK "nullable"
    order_status status "pending, paid, failed, expired, refunded"
    int subtotal_cents
    int discount_cents
    int fee_cents
    int total_cents
    char currency
    text stripe_payment_intent_id UK "no card data, NFR8"
    timestamptz expires_at "ticket hold"
    timestamptz paid_at
    timestamptz created_at
  }
  order_items {
    uuid id PK
    uuid order_id FK
    uuid ticket_type_id FK
    smallint quantity
    int unit_price_cents
  }
  tickets {
    uuid id PK
    uuid order_item_id FK
    uuid ticket_type_id FK
    uuid event_id FK
    uuid holder_id FK
    text qr_token UK "random, unguessable"
    ticket_status status "valid, cancelled, refunded"
    timestamptz checked_in_at "null until scanned"
    uuid checked_in_by FK
    timestamptz created_at
  }
  ticket_scans {
    bigint id PK
    uuid ticket_id FK "null if token unknown"
    uuid event_id FK
    uuid scanned_by FK
    scan_result result "accepted, already_used, invalid, wrong_event, cancelled"
    timestamptz scanned_at
  }
  refunds {
    uuid id PK
    uuid order_id FK
    int amount_cents
    text reason
    text stripe_refund_id UK
    refund_status status "pending, succeeded, failed"
    uuid initiated_by FK
    timestamptz created_at
  }
  events ||--o{ ticket_types : "sells"
  events ||--o{ promo_codes : "offers"
  users ||--o{ orders : "places"
  events ||--o{ orders : "sold through"
  promo_codes |o--o{ orders : "applied to"
  orders ||--|{ order_items : "contains"
  ticket_types ||--o{ order_items : "bought as"
  order_items ||--|{ tickets : "issues"
  users ||--o{ tickets : "holds"
  tickets ||--o{ ticket_scans : "scanned in"
  orders ||--o{ refunds : "refunded by"
```

### community
```mermaid
erDiagram
  event_posts {
    uuid id PK
    uuid event_id FK
    uuid author_id FK
    uuid parent_id FK "reply to, nullable"
    text body
    boolean is_pinned
    post_status status "visible, removed"
    uuid removed_by FK
    timestamptz removed_at
    timestamptz edited_at
    timestamptz created_at
  }
  event_attendee_status {
    uuid event_id PK,FK
    uuid user_id PK,FK
    boolean attending_alone
    boolean open_to_messages
    timestamptz updated_at
  }
  conversations {
    uuid id PK
    conversation_kind kind "direct, booking"
    uuid booking_id FK "nullable"
    uuid event_id FK "nullable, where a DM started"
    timestamptz created_at
  }
  conversation_participants {
    uuid conversation_id PK,FK
    uuid user_id PK,FK
    timestamptz joined_at
    timestamptz last_read_at
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    uuid sender_id FK
    text body
    jsonb attachments
    timestamptz created_at
    timestamptz deleted_at
  }
  user_blocks {
    uuid blocker_id PK,FK
    uuid blocked_id PK,FK
    timestamptz created_at
  }
  events ||--o{ event_posts : "hosts"
  users ||--o{ event_posts : "writes"
  event_posts |o--o{ event_posts : "replied to by"
  events ||--o{ event_attendee_status : "has"
  users ||--o{ event_attendee_status : "sets"
  booking_requests |o--o| conversations : "discussed in"
  conversations ||--|{ conversation_participants : "includes"
  users ||--o{ conversation_participants : "takes part"
  conversations ||--o{ messages : "contains"
  users ||--o{ messages : "sends"
  users ||--o{ user_blocks : "blocks"
```

### platform
```mermaid
erDiagram
  notifications {
    uuid id PK
    uuid user_id FK
    text kind "booking_approved, announcement, ..."
    jsonb payload
    timestamptz read_at
    timestamptz created_at
  }
  reports {
    uuid id PK
    uuid reporter_id FK
    report_target target_type "user, post, message, event, venue"
    uuid target_id "polymorphic, checked in app"
    report_reason reason
    text details
    report_status status "open, reviewing, actioned, dismissed"
    uuid reviewed_by FK
    timestamptz reviewed_at
    text resolution_note
    timestamptz created_at
  }
  admin_actions {
    bigint id PK
    uuid admin_id FK
    text action "suspend_user, unpublish_event, ..."
    text target_type
    uuid target_id
    jsonb details
    timestamptz created_at
  }
  users ||--o{ notifications : "receives"
  users ||--o{ reports : "files"
  users ||--o{ admin_actions : "performs"
```

### analytics
```mermaid
erDiagram
  user_event_interactions {
    bigint id PK
    uuid user_id FK
    uuid event_id FK
    interaction_kind kind "view, save, share, purchase, attend"
    timestamptz created_at
  }
  venue_interactions {
    bigint id PK
    uuid user_id FK
    uuid venue_id FK
    venue_interaction_kind kind "view, shortlist, enquire, book"
    timestamptz created_at
  }
  bar_sales_uploads {
    uuid id PK
    uuid venue_id FK
    uuid uploaded_by FK
    text filename
    int row_count
    timestamptz uploaded_at
  }
  bar_sales {
    bigint id PK
    uuid upload_id FK
    uuid venue_id FK
    uuid event_id FK "nullable, matched by time"
    timestamptz sold_at
    text item_name
    text item_category
    int quantity
    int amount_cents
  }
  ai_insights {
    uuid id PK
    insight_scope scope "event, venue, organisation"
    uuid scope_id
    tstzrange period
    text insight_type
    jsonb content
    text model
    timestamptz generated_at
  }
  users ||--o{ user_event_interactions : "generates"
  events ||--o{ user_event_interactions : "receives"
  users ||--o{ venue_interactions : "generates"
  venues ||--o{ venue_interactions : "receives"
  venues ||--o{ bar_sales_uploads : "imports"
  bar_sales_uploads ||--|{ bar_sales : "contains"
  venues ||--o{ bar_sales : "records"
  events |o--o{ bar_sales : "during"
```

### geo
```mermaid
erDiagram
  areas {
    int id PK
    text name
    area_kind kind "county, dublin_district, local_electoral_area, neighbourhood"
    int parent_id FK "e.g. district within county"
    text source "Tailte Eireann boundary dataset"
    geometry geom "MultiPolygon SRID 4326, GiST index"
  }
  transit_stops {
    int id PK
    text gtfs_stop_id UK
    text name
    transit_mode mode "bus, luas, dart, rail, other"
    geography location "Point SRID 4326, GiST index"
    timestamptz imported_at "NTA GTFS refresh"
  }
  areas |o--o{ areas : "contains"
  areas |o--o{ venues : "contains"
  areas |o--o{ events : "contains"
  transit_stops |o--o{ venues : "nearest to"
```
