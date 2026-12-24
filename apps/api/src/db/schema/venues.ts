import { sql } from "drizzle-orm";
import { pgSchema, text, timestamp, uuid, check, integer, index, primaryKey, jsonb, boolean, smallint, numeric, unique } from "drizzle-orm/pg-core";
// Enum values come from shared so the API and web app use the same lists
import { listingStatuses, locationSources, venueMemberRoles, venueFacilityGrouping, pricingModels, type PackageInclusions } from "@converge/shared";
import { geographyPoint, tstzrange, citext } from "./types";
import { users } from "./accounts";

export const venuesSchema = pgSchema("venues");

// Enums for various venue related statuses and types
export const listingStatus = venuesSchema.enum("listing_status", listingStatuses);
export const locationSource = venuesSchema.enum("location_source", locationSources);
export const venueMemberRole = venuesSchema.enum("member_role", venueMemberRoles);
export const facilityGrouping = venuesSchema.enum("facility_grouping", venueFacilityGrouping);
export const pricingModel = venuesSchema.enum("pricing_model", pricingModels);

// The venues table stores information about a venue
export const venues = venuesSchema.table("venues", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    slug: text("slug").notNull().unique(),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city").notNull(),
    county: text("county").notNull(),
    eircode: text("eircode"),
    location: geographyPoint("location"),
    locationSource: locationSource("location_source"),
    capacityStanding: integer("capacity_standing").notNull(),
    capacitySeated: integer("capacity_seated").notNull(),
    cancellationCutoffHours: integer("cancellation_cutoff_hours"),
    contactEmail: citext("contact_email").notNull(), // citext to match accounts.users.email, so comparisons ignore case
    contactPhone: text("contact_phone"),
    status: listingStatus("status").notNull().default("draft"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
    },
    (t) => [
        check("archived_status_matches", sql`(${t.status} = 'archived') = (${t.archivedAt} IS NOT NULL)`), // ensures that if a venue is marked as archived, the archivedAt timestamp must be set, and vice versa
        check("published_has_location", sql`${t.status} <> 'published' OR ${t.location} IS NOT NULL`), // drafts can be saved before geocoding, but a published venue has to appear on the map
        check("valid_capacity", sql `(${t.capacityStanding} >= 0 AND ${t.capacitySeated} >= 0) AND (${t.capacityStanding} > 0 OR ${t.capacitySeated} > 0)`), // ensures that neither capacity is negative and at least one is above 0. A standing only venue would have 0 seated.
        check("location_source_matches", sql`(${t.location} IS NULL) = (${t.locationSource} IS NULL)`), // a location always records how it was found
        check("location_within_ireland", sql`(${t.location} IS NULL) OR (ST_X(${t.location}::geometry) BETWEEN -10.7 AND -5.4 AND ST_Y(${t.location}::geometry) BETWEEN 51.3 AND 55.5)`), // ensures that the location is within the bounding box of Ireland
        check("cutoff_hours_non_negative", sql`${t.cancellationCutoffHours} IS NULL OR ${t.cancellationCutoffHours} >= 0`), // 0 means cancellation is allowed right up to the start, and a negative cutoff has no meaning
        check("slug_format", sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`), // lowercase only, so two slugs can't differ by case alone and the unique constraint holds
        // partial gist index on the location column only for published venues, used for spatial searches
        index("venues_location_gist")
            .using("gist", t.location)
            .where(sql`${t.status} = 'published'`),
    ],

);

// The venue members table stores information on the members of a venue, their roles, and who added them. Each member is a user in the users table.
export const venueMembers = venuesSchema.table("venue_members", {
    venueId: uuid("venue_id").notNull().references(() => venues.id, { onDelete: "restrict" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    role: venueMemberRole("role").notNull(),
    addedBy: uuid("added_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.venueId, t.userId] }), // one role per person per venue
    index("venue_members_user_id_idx").on(t.userId), // for finding all the venues a user manages
  ],
)

// The facilities table stores information on the various facilities that a venue can have access
export const facilities = venuesSchema.table("facilities", {
    // smallint because facilities are a short curated list, and it keeps venue_facilities rows small
    id: smallint("id").primaryKey().generatedByDefaultAsIdentity(), // "by default" still lets a seed script insert fixed ids
    // citext so "Projector" and "projector" can't both exist
    name: citext("name").notNull().unique(),
    grouping: facilityGrouping("grouping").notNull(),
})

// The venue facilities table stores information on the facilities that a venue has access to
export const venueFacilities = venuesSchema.table("venue_facilities", {
    venueId: uuid("venue_id").notNull().references(() => venues.id, {onDelete: "restrict"}),
    facilityId: smallint("facility_id").notNull().references(() => facilities.id, {onDelete: "restrict"}),
    quantity: integer("quantity").notNull(),
    notes: text("notes"),
  },
  (t) => [
    primaryKey({ columns: [t.venueId, t.facilityId] }), // a venue lists each facility once, with a quantity
    check("quantity_positive", sql`${t.quantity} >= 1`), // a venue without the facility shouldn't list it
    index("venue_facilities_facility_id_idx").on(t.facilityId), // for filtering venues by facility. venue_id lookups use the primary key
  ],
)

// The venue packages table stores information on the various packages that a venue offers
export const venuePackages = venuesSchema.table("venue_packages", {
    id: uuid("id").primaryKey().defaultRandom(),
    venueId: uuid("venue_id").notNull().references(() => venues.id, {onDelete: "restrict"}),
    name: text("name").notNull(),
    description: text("description"),
    pricingModel: pricingModel("pricing_model").notNull(),
    // null for revenue share, so those packages never show as free in search
    priceCents: integer("price_cents"),
    // a percentage, not money, so numeric rather than integer cents. Only set for revenue share
    revenueSharePct: numeric("revenue_share_pct", { precision: 5, scale: 2, mode: "number" }),
    depositCents: integer("deposit_cents").notNull(),
    minGuests: integer("min_guests").notNull(),
    maxGuests: integer("max_guests").notNull(),
    inclusions: jsonb("inclusions").$type<PackageInclusions>().notNull().default([]),
    // a draft venue already hides its packages, so new packages are active by default
    isActive: boolean("is_active").notNull().default(true),
    currency: text("currency").notNull().default("EUR"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    unique("venue_packages_venue_id_name_key").on(t.venueId, t.name), // also serves lookups of a venue's packages, so no separate venue_id index
    check("pricing_model_fields_match", sql`(${t.pricingModel} = 'revenue_share') = (${t.priceCents} IS NULL) AND (${t.pricingModel} = 'revenue_share') = (${t.revenueSharePct} IS NOT NULL)`), // revenue share has a percentage and no price, every other model has a price and no percentage
    check("price_positive", sql`${t.priceCents} IS NULL OR ${t.priceCents} > 0`), // a priced package can't be free
    check("revenue_share_pct_range", sql`${t.revenueSharePct} IS NULL OR (${t.revenueSharePct} > 0 AND ${t.revenueSharePct} <= 100)`), // numeric(5,2) would otherwise allow up to 999.99
    check("deposit_positive", sql`${t.depositCents} > 0`), // a booking is only Confirmed once the deposit is paid (BT6), so a zero deposit would leave it stuck at Approved
    check("deposit_within_flat_fee", sql`${t.pricingModel} <> 'flat_fee' OR ${t.depositCents} <= ${t.priceCents}`), // only comparable for flat fees, since per person and minimum spend totals depend on the booking
    check("guest_limits_valid", sql`${t.minGuests} >= 1 AND ${t.maxGuests} >= ${t.minGuests}`),
    check("currency_is_eur", sql`${t.currency} = 'EUR'`), // EUR is the only currency for now
    check("inclusions_is_array", sql`jsonb_typeof(${t.inclusions}) = 'array'`), // jsonb accepts any JSON, and the Zod schema only runs on API requests
  ],
)

// The venue availability table stores information on the availability of a venue
export const venueAvailability = venuesSchema.table("venue_availability", {
    id: uuid("id").primaryKey().defaultRandom(),
    venueId: uuid("venue_id").notNull().references(() => venues.id, {onDelete: "restrict"}),
    // a window when the venue can be booked. A booking must fit inside one window
    available: tstzrange("available").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    // [) brackets so a window ending at 12:00 and one starting at 12:00 are adjacent, not overlapping.
    // The overlap and adjacency exclusion constraints are added in a custom migration, since Drizzle can't express EXCLUDE
    check("available_is_bounded_half_open", sql`NOT isempty(${t.available}) AND NOT lower_inf(${t.available}) AND NOT upper_inf(${t.available}) AND lower_inc(${t.available}) AND NOT upper_inc(${t.available})`),
  ],
)