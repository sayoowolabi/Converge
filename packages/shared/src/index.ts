import { z } from "zod";

// Statuses and Roles

// Booking Statuses 
export const bookingStatuses = ["pending", "approved", "confirmed", "rejected", "cancelled", "expired", "completed"] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

// Venue listing statuses
export const listingStatuses = ["draft", "published", "archived"] as const;
export type ListingStatus = (typeof listingStatuses)[number];

// The various user roles in the application
export const appRoles = ["attendee", "organiser", "venue_operator", "admin"] as const;
export type AppRole = (typeof appRoles)[number];

// User account statuses
export const userStatuses = ["active", "suspended", "deleted"] as const;
export type UserStatus = (typeof userStatuses)[number];

// Zod Schemas

// Zod schema for creating a venue, ensuring that the name is a non-empty string and capacityStanding is a positive integer.
export const createVenueSchema = z.object({
  name: z.string().trim().min(1),
  capacityStanding: z.number().int().positive(),
});
export type CreateVenueInput = z.infer<typeof createVenueSchema>;