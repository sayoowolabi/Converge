import { z } from "zod";

// Statuses and Roles

// Booking Statuses 
export const bookingStatuses = ["pending", "approved", "confirmed", "rejected", "cancelled", "expired", "completed"] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

// Venue listing statuses
export const listingStatuses = ["draft", "published", "archived"] as const;
export type ListingStatus = (typeof listingStatuses)[number];

// Venue location source types
export const locationSources = ["geocoded_eircode", "geocoded_address", "pin_dropped"] as const;
export type LocationSource = (typeof locationSources)[number];

// Venue member roles
export const venueMemberRoles = ["owner", "manager", "staff"] as const;
export type VenueMemberRole = (typeof venueMemberRoles)[number];

// Venue facilities
export const venueFacilityGrouping = ["av", "seating", "catering", "access"] as const;
export type VenueFacilityGrouping = (typeof venueFacilityGrouping)[number];

// The various user roles in the application
export const appRoles = ["attendee", "organiser", "venue_operator", "admin"] as const;
export type AppRole = (typeof appRoles)[number];

// User account statuses
export const userStatuses = ["active", "suspended", "deleted"] as const;
export type UserStatus = (typeof userStatuses)[number];

// Pricing models for venues to indicate how they charge for their services
export const pricingModels = ["flat_fee", "per_person", "minimum_spend", "revenue_share"] as const;
export type PricingModel = (typeof pricingModels)[number];

// Zod Schemas

// Zod schema for creating a venue, ensuring that the name is a non-empty string and capacityStanding is a positive integer.
export const createVenueSchema = z.object({
  name: z.string().trim().min(1),
  capacityStanding: z.number().int().positive(),
});
export type CreateVenueInput = z.infer<typeof createVenueSchema>;

// What the organiser gets for the package price (FR 11). Free text, because inclusions mix
// facilities, room time, staff and catering, which don't share a unit
export const packageInclusionSchema = z.strictObject({
  label: z.string().trim().min(1).max(100),
});

export const packageInclusionsSchema = z.array(packageInclusionSchema).max(30);
export type PackageInclusions = z.infer<typeof packageInclusionsSchema>;