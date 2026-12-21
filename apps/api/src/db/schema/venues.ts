import { sql } from "drizzle-orm";
import { pgSchema, text, timestamp, uuid, check, integer, jsonb, index, primaryKey } from "drizzle-orm/pg-core";
// Enum values come from shared so the API and web app use the same lists
import { listingStatuses, locationSources, venueMemberRoles, venueFacilityGrouping } from "@converge/shared";
import { geographyPoint } from "./types";
import { users } from "./accounts";

export const venuesSchema = pgSchema("venues");

// Enums for various venue related statuses and types
export const listingStatus = venuesSchema.enum("listing_status", listingStatuses);
export const locationSource = venuesSchema.enum("location_source", locationSources);
export const venueMemberRole = venuesSchema.enum("member_role", venueMemberRoles);
export const facilityGrouping = venuesSchema.enum("facility_grouping", venueFacilityGrouping);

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
    contactEmail: text("contact_email").notNull(),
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