import { z } from "zod";

// Booking Statuses saved as constant array to ensure type safety and prevent typos in the codebase.
export const bookingStatuses = ["Pending", "Approved", "Confirmed", "Rejected", "Cancelled", "Expired", "Completed"] as const;
export type BookingStatus = (typeof bookingStatuses)[number];

// Zod schema for creating a venue, ensuring that the name is a non-empty string and capacityStanding is a positive integer.
export const createVenueSchema = z.object({
  name: z.string().trim().min(1),
  capacityStanding: z.number().int().positive(),
});
export type CreateVenueInput = z.infer<typeof createVenueSchema>;