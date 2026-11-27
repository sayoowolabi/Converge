-- =====================================================================
-- Converge: spatial schema and indexes
-- PostgreSQL 16 + PostGIS 3.4 (tested on PostGIS 3.4.2)
--
-- STATUS: WORK IN PROGRESS. DRAFT FOR THE PROOF OF CONCEPT ONLY.
--   This is a draft of the planned spatial design, included for reference
--   alongside the clickable prototype. It is not used by the prototype,
--   which runs on in-memory mock data with no database (see
--   docs/prototype/README.md). Tables, constraints and indexes may change
--   when the real schema is written in Drizzle (ADR 005) in Increment 1.
--
-- Scope: the spatial parts of the Converge data model (Option B ERD).
-- Only the columns needed by spatial features are shown for venues and
-- events; the remaining columns are as in the ERD.
--
-- Design summary
--   * One stored point per venue: geography(Point, 4326), metres, WGS 84
--     longitude/latitude as returned by Mapbox / Google geocoding.
--   * Events copy their venue's point (trigger) so the map query is a
--     single-table, index-only spatial filter.
--   * Two reference layers loaded from open data: geo.areas (polygons for
--     area filters and analytics) and geo.transit_stops (NTA GTFS stops).
--   * Precomputed lookups (venue -> area, venue -> nearest stop) so that
--     hot queries never run point-in-polygon or nearest-stop at read time.
--   * No stored user coordinates (GDPR data minimisation).
--
-- Benchmark (PostGIS 3.4.2, 200,000 events / 159,779 published, 3,000 venues,
-- 300 random Dublin centres, 2 km radius + 30-day window, mean per query):
--   GiST (location, starts_at), partial      1.7 ms   <- chosen
--   GiST (location) + B-tree (starts_at)     8.0 ms
--   SP-GiST (location)                      25.6 ms   (no KNN on geography)
--   geometry(Point, 2157) ITM, multicolumn   1.1 ms   (same results; see notes)
--   no spatial index                       140.4 ms
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- also used by the booking EXCLUDE constraint

CREATE SCHEMA IF NOT EXISTS geo;
CREATE SCHEMA IF NOT EXISTS venues;
CREATE SCHEMA IF NOT EXISTS events;

-- Rough bounding box of the island of Ireland, used as a data-quality check.
-- (EPSG:2157 area of use is 51.39..55.43 N, -10.56..-5.34 E; padded slightly.)
CREATE OR REPLACE FUNCTION geo.ireland_bbox() RETURNS geography
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$ SELECT ST_MakeEnvelope(-10.8, 51.2, -5.2, 55.6, 4326)::geography $$;


-- ---------------------------------------------------------------------
-- 1. Reference layer: areas (counties, Dublin postal districts, LEAs ...)
--    Loaded from Tailte Eireann / data.gov.ie boundary files with ogr2ogr,
--    transformed from ITM (EPSG:2157) to EPSG:4326 on import.
--    Stored as geometry (planar) because polygons are only used for
--    point-in-polygon lookups at write time, where geometry is faster
--    and has the full function set.
-- ---------------------------------------------------------------------
CREATE TABLE geo.areas (
    id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        text        NOT NULL,
    kind        text        NOT NULL CHECK (kind IN ('county', 'dublin_district', 'local_electoral_area', 'neighbourhood')),
    parent_id   integer     REFERENCES geo.areas (id),
    source      text        NOT NULL,                   -- e.g. 'Tailte Eireann Counties 2019'
    geom        geometry(MultiPolygon, 4326) NOT NULL,
    UNIQUE (kind, name)
);
CREATE INDEX areas_geom_gist ON geo.areas USING gist (geom);
CREATE INDEX areas_parent_idx ON geo.areas (parent_id);


-- ---------------------------------------------------------------------
-- 2. Reference layer: public transport stops (NTA GTFS stops.txt)
--    Refreshed by a scheduled import job; CC BY 4.0 attribution required.
-- ---------------------------------------------------------------------
CREATE TABLE geo.transit_stops (
    id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gtfs_stop_id text       NOT NULL UNIQUE,
    name        text        NOT NULL,
    mode        text        NOT NULL CHECK (mode IN ('bus', 'luas', 'dart', 'rail', 'other')),
    location    geography(Point, 4326) NOT NULL,
    imported_at timestamptz NOT NULL DEFAULT now()
);
-- GiST supports both ST_DWithin and KNN ordering (<->) on geography.
CREATE INDEX transit_stops_location_gist ON geo.transit_stops USING gist (location);


-- ---------------------------------------------------------------------
-- 3. Venues: the single source of truth for location
-- ---------------------------------------------------------------------
CREATE TABLE venues.venues (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name                text NOT NULL,
    status              text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    capacity_standing   integer,
    capacity_seated     integer,
    eircode             text,
    -- Spatial columns ------------------------------------------------
    location            geography(Point, 4326),             -- NULL allowed while a draft
    location_source     text CHECK (location_source IN ('geocoded_eircode', 'geocoded_address', 'pin_dropped')),
    location_updated_at timestamptz,
    area_id             integer REFERENCES geo.areas (id),          -- derived by trigger
    nearest_stop_id     integer REFERENCES geo.transit_stops (id),  -- derived by trigger
    nearest_stop_m      integer,                                     -- metres to nearest_stop_id
    created_at          timestamptz NOT NULL DEFAULT now(),
    -- A published venue must have a location, and it must be in Ireland.
    CONSTRAINT venues_location_required CHECK (status <> 'published' OR location IS NOT NULL),
    CONSTRAINT venues_location_in_ireland CHECK (location IS NULL OR ST_Intersects(location, geo.ireland_bbox()))
);

-- Main spatial index. Partial: only published venues are ever searched (FR13),
-- so drafts and archived listings do not bloat the index.
CREATE INDEX venues_location_published_gist
    ON venues.venues USING gist (location)
    WHERE status = 'published';

CREATE INDEX venues_area_idx ON venues.venues (area_id) WHERE status = 'published';


-- ---------------------------------------------------------------------
-- 4. Events: copy of the venue point for single-table map queries
-- ---------------------------------------------------------------------
CREATE TABLE events.events (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id    uuid NOT NULL REFERENCES venues.venues (id),
    category_id smallint NOT NULL,
    title       text NOT NULL,
    status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
    starts_at   timestamptz NOT NULL,
    ends_at     timestamptz NOT NULL,
    min_price_cents integer,                   -- cheapest ticket, maintained from ticket_types (FR28)
    -- Spatial columns (copied from the venue by trigger, never set by the API)
    location    geography(Point, 4326) NOT NULL,
    area_id     integer REFERENCES geo.areas (id),
    CHECK (ends_at > starts_at)
);

-- Map and radius search over upcoming published events (FR26, FR27, NFR1).
-- Multicolumn GiST (needs btree_gist): one index answers
-- "within X metres AND starting between A and B" without a bitmap merge.
CREATE INDEX events_published_location_time_gist
    ON events.events USING gist (location, starts_at)
    WHERE status = 'published';

-- Non-spatial companions for the same screens.
CREATE INDEX events_published_starts_idx ON events.events (starts_at) WHERE status = 'published';
CREATE INDEX events_venue_idx ON events.events (venue_id);
CREATE INDEX events_area_starts_idx ON events.events (area_id, starts_at) WHERE status = 'published';


-- ---------------------------------------------------------------------
-- 5. Triggers that keep derived spatial data correct
-- ---------------------------------------------------------------------

-- 5a. Venue: derive area and nearest stop whenever the point changes.
CREATE OR REPLACE FUNCTION venues.derive_venue_geo() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.location IS NULL THEN
        NEW.area_id := NULL; NEW.nearest_stop_id := NULL; NEW.nearest_stop_m := NULL;
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' OR NEW.location IS DISTINCT FROM OLD.location THEN
        NEW.location_updated_at := now();

        -- Smallest containing area wins (a Dublin district beats the county).
        SELECT a.id INTO NEW.area_id
        FROM geo.areas a
        WHERE ST_Covers(a.geom, NEW.location::geometry)
        ORDER BY ST_Area(a.geom) ASC
        LIMIT 1;

        -- Nearest stop by KNN (index-assisted), bounded to 2 km.
        SELECT s.id, round(ST_Distance(s.location, NEW.location))::int
          INTO NEW.nearest_stop_id, NEW.nearest_stop_m
        FROM geo.transit_stops s
        WHERE ST_DWithin(s.location, NEW.location, 2000)
        ORDER BY s.location <-> NEW.location
        LIMIT 1;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER venues_derive_geo
    BEFORE INSERT OR UPDATE OF location ON venues.venues
    FOR EACH ROW EXECUTE FUNCTION venues.derive_venue_geo();

-- 5b. Event: always take location and area from the venue.
CREATE OR REPLACE FUNCTION events.copy_venue_location() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    SELECT v.location, v.area_id INTO NEW.location, NEW.area_id
    FROM venues.venues v WHERE v.id = NEW.venue_id;
    IF NEW.location IS NULL THEN
        RAISE EXCEPTION 'Venue % has no location', NEW.venue_id;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER events_copy_location
    BEFORE INSERT OR UPDATE OF venue_id ON events.events
    FOR EACH ROW EXECUTE FUNCTION events.copy_venue_location();

-- 5c. If a venue moves, its events move with it.
CREATE OR REPLACE FUNCTION venues.propagate_location() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE events.events e
       SET location = NEW.location, area_id = NEW.area_id
     WHERE e.venue_id = NEW.id;
    RETURN NULL;
END $$;

CREATE TRIGGER venues_propagate_location
    AFTER UPDATE OF location ON venues.venues
    FOR EACH ROW WHEN (NEW.location IS DISTINCT FROM OLD.location AND NEW.location IS NOT NULL)
    EXECUTE FUNCTION venues.propagate_location();

-- 5d. When stops are reloaded from GTFS, recompute nearest stops in bulk.
CREATE OR REPLACE FUNCTION geo.refresh_nearest_stops() RETURNS void
LANGUAGE sql AS $$
    UPDATE venues.venues v
       SET nearest_stop_id = ns.id, nearest_stop_m = ns.dist
      FROM venues.venues v2
      LEFT JOIN LATERAL (
            SELECT s.id, round(ST_Distance(s.location, v2.location))::int AS dist
            FROM geo.transit_stops s
            WHERE ST_DWithin(s.location, v2.location, 2000)
            ORDER BY s.location <-> v2.location
            LIMIT 1) ns ON true
     WHERE v.id = v2.id AND v2.location IS NOT NULL;
$$;


-- =====================================================================
-- 6. The queries the indexes are designed for
--    ($lon, $lat) always comes from the client for the current request
--    and is never stored.
-- =====================================================================

-- Q1  FR27 + FR28: published events within a radius, in a date window,
--     nearest first. Uses events_published_location_time_gist.
-- SELECT e.id, e.title, e.starts_at,
--        round(ST_Distance(e.location, p.pt))::int AS distance_m
-- FROM events.events e,
--      (SELECT ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography AS pt) p
-- WHERE e.status = 'published'
--   AND ST_DWithin(e.location, p.pt, $radius_m)
--   AND e.starts_at BETWEEN $from AND $to
--   AND ($category IS NULL OR e.category_id = $category)
--   AND ($max_price IS NULL OR e.min_price_cents <= $max_price)
-- ORDER BY distance_m
-- LIMIT 50;

-- Q2  FR26: everything inside the current map viewport (bounding box
--     from Mapbox/Google: west, south, east, north). && is index-assisted.
-- SELECT e.id, e.title, ST_X(e.location::geometry) AS lon, ST_Y(e.location::geometry) AS lat
-- FROM events.events e
-- WHERE e.status = 'published'
--   AND e.location && ST_MakeEnvelope($west, $south, $east, $north, 4326)::geography
--   AND e.starts_at >= now()
-- LIMIT 2000;

-- Q3  FR13: venue search by radius + capacity + facilities; the
--     availability and facility filters are ordinary joins.
-- SELECT v.id, v.name, round(ST_Distance(v.location, p.pt))::int AS distance_m,
--        v.nearest_stop_m
-- FROM venues.venues v,
--      (SELECT ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography AS pt) p
-- WHERE v.status = 'published'
--   AND ST_DWithin(v.location, p.pt, $radius_m)
--   AND v.capacity_standing >= $guests
-- ORDER BY distance_m
-- LIMIT 50;

-- Q4  "Closest N events" with no radius (KNN). Index-assisted only when
--     the point is a literal/parameter, not a column from a subquery.
-- SELECT e.id, e.title
-- FROM events.events e
-- WHERE e.status = 'published' AND e.starts_at >= now()
-- ORDER BY e.location <-> ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography
-- LIMIT 20;

-- Q5  FR31: distance-decay weight for recommendations (power law,
--     after Ye et al. 2011). Candidates are bounded first with ST_DWithin.
-- SELECT e.id,
--        1.0 / power(1 + ST_Distance(e.location, p.pt) / 1000.0, 1.5) AS geo_weight
-- FROM events.events e, (SELECT ST_SetSRID(ST_MakePoint($lon, $lat), 4326)::geography AS pt) p
-- WHERE e.status = 'published' AND e.starts_at >= now()
--   AND ST_DWithin(e.location, p.pt, 25000);

-- Q6  FR46 / analytics: tickets sold per area (no spatial work at read time).
-- SELECT a.name, count(t.*) AS tickets
-- FROM events.events e JOIN geo.areas a ON a.id = e.area_id
-- JOIN ticketing.tickets t ON t.event_id = e.id
-- GROUP BY a.name ORDER BY tickets DESC;
