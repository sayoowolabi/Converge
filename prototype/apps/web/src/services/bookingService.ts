/**
 * Booking service (FR 19–FR 22; booking state table BT1–BT6, BX1, BX2, BX6).
 * Stand-in for the Express bookings module (ADR 002, D-056).
 */
import { formatDay } from "../domain/format";
import { canApprove, canConfirm, canDecline, canRequestBooking, clashingBookings } from "../domain/rules";
import type { Booking, BookingStatus, Db } from "../domain/types";
import {
  authorise,
  notFound,
  notification,
  realEnv,
  success,
  type Actor,
  type Failure,
  type ServiceEnv,
  type ServiceResult,
} from "./common";

export interface BookingRequest {
  venueId: string;
  packageId?: string;
  startsAt: string;
  endsAt: string;
  expectedGuests: number;
  message: string;
}

function withStatus(b: Booking, status: BookingStatus, by: string, env: ServiceEnv, note?: string): Booking {
  return { ...b, status, history: [...b.history, { status, at: env.demoStamp(), by, note }] };
}

/**
 * ADR 006: the approval write, checked the way the database will check it.
 * Stands in for a conditional UPDATE under an exclusion constraint:
 *
 *   ALTER TABLE bookings.bookings ADD CONSTRAINT bookings_no_overlap
 *     EXCLUDE USING gist (venue_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
 *     WHERE (status IN ('approved', 'confirmed'));      -- needs btree_gist
 *
 *   UPDATE bookings.bookings SET status = 'approved'
 *    WHERE id = $1 AND status = 'pending'
 *   RETURNING id;   -- no row → BX6; exclusion_violation (23P01) → BX2
 *
 * It checks the table as it is at the moment of approval, not as the
 * operator saw it, so two approvals of overlapping requests can't both
 * succeed. Ranges are half-open, as tstzrange is: back-to-back bookings don't
 * clash. canApprove runs first only to give a clear message.
 */
export function approveRow(
  bookings: Booking[],
  bookingId: string,
  by: string,
  env: ServiceEnv,
): { ok: true; bookings: Booking[] } | Failure {
  const row = bookings.find((b) => b.id === bookingId && b.status === "Pending");
  if (!row) {
    return { ok: false, code: "BX6", title: "Already decided", reason: "This request is no longer Pending." };
  }
  const approved = withStatus(row, "Approved", by, env);
  if (clashingBookings(approved, bookings).length > 0) {
    return {
      ok: false,
      code: "BX2",
      title: "Clashes with another booking",
      reason:
        "This time overlaps a booking you've already approved. Two approved or confirmed bookings can't overlap at one venue.",
    };
  }
  return { ok: true, bookings: bookings.map((b) => (b.id === bookingId ? approved : b)) };
}

/** POST /bookings: BT1 Request. */
export function requestBooking(db: Db, actor: Actor, input: BookingRequest, env: ServiceEnv = realEnv): ServiceResult {
  const venue = db.venues.find((v) => v.id === input.venueId);
  if (!venue) return notFound("Venue not found");
  const permitted = authorise(actor, "booking.request");
  if (!permitted.ok) return permitted;
  const check = canRequestBooking({ venue, ...input }, db.bookings);
  if (!check.ok) return check;
  const pkg = venue.packages.find((p) => p.id === input.packageId);
  const quoted = pkg ? (pkg.model === "per_person" ? pkg.priceCents * input.expectedGuests : pkg.priceCents) : 0;
  const booking: Booking = {
    id: env.newId("b"),
    venueId: venue.id,
    packageId: input.packageId,
    organiserId: actor.userId,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    expectedGuests: input.expectedGuests,
    message: input.message,
    status: "Pending",
    quotedPriceCents: quoted,
    depositCents: pkg?.depositCents ?? 0,
    history: [{ status: "Pending", at: env.demoStamp(), by: actor.userId }],
  };
  return success(
    {
      ...db,
      bookings: [...db.bookings, booking],
      interactions: [...db.interactions, { userId: actor.userId, kind: "enquiry", venueId: venue.id, at: env.nowIso() }],
      notifications: [
        notification(
          env,
          actor.userId,
          `New booking request for ${venue.name} on ${formatDay(booking.startsAt)}.`,
          "venueOperator",
          `/venue/bookings/${booking.id}`,
        ),
        ...db.notifications,
      ],
    },
    { id: booking.id },
  );
}

/** POST /bookings/:id/approve: BT2 Approve. BX2 is enforced at the moment of approval by approveRow (ADR 006). */
export function approveBooking(db: Db, actor: Actor, input: { bookingId: string }, env: ServiceEnv = realEnv): ServiceResult {
  const booking = db.bookings.find((b) => b.id === input.bookingId);
  const venue = booking && db.venues.find((v) => v.id === booking.venueId);
  if (!booking || !venue) return notFound();
  const permitted = authorise(actor, "booking.decide", { venueMemberIds: venue.memberIds });
  if (!permitted.ok) return permitted;
  const check = canApprove(booking, db.bookings, actor.userId, venue);
  if (!check.ok) return check;
  const write = approveRow(db.bookings, booking.id, actor.userId, env);
  if (!write.ok) return write;
  return success(
    {
      ...db,
      bookings: write.bookings,
      notifications:
        booking.organiserId === actor.userId
          ? [
              notification(
                env,
                actor.userId,
                `${venue.name} approved your booking for ${formatDay(booking.startsAt)}. Pay the deposit to confirm it.`,
                "organiser",
                `/organiser/bookings/${booking.id}`,
              ),
              ...db.notifications,
            ]
          : db.notifications,
    },
    { id: booking.id },
  );
}

/** POST /bookings/:id/decline: BT3 Decline, with a reason (FR 20). */
export function declineBooking(
  db: Db,
  actor: Actor,
  input: { bookingId: string; reason: string },
  env: ServiceEnv = realEnv,
): ServiceResult {
  const booking = db.bookings.find((b) => b.id === input.bookingId);
  const venue = booking && db.venues.find((v) => v.id === booking.venueId);
  if (!booking || !venue) return notFound();
  const permitted = authorise(actor, "booking.decide", { venueMemberIds: venue.memberIds });
  if (!permitted.ok) return permitted;
  const check = canDecline(booking, input.reason, actor.userId, venue);
  if (!check.ok) return check;
  const reason = input.reason.trim();
  return success(
    {
      ...db,
      bookings: db.bookings.map((b) =>
        b.id === booking.id ? { ...withStatus(b, "Rejected", actor.userId, env, reason), declineReason: reason } : b,
      ),
      notifications:
        booking.organiserId === actor.userId
          ? [
              notification(
                env,
                actor.userId,
                `${venue.name} declined your booking request.`,
                "organiser",
                `/organiser/bookings/${booking.id}`,
              ),
              ...db.notifications,
            ]
          : db.notifications,
    },
    { id: booking.id },
  );
}

/** POST /bookings/:id/deposit: BT6 Confirm once the deposit is paid (Stripe test mode in the real system). */
export function confirmBooking(db: Db, actor: Actor, input: { bookingId: string }, env: ServiceEnv = realEnv): ServiceResult {
  const booking = db.bookings.find((b) => b.id === input.bookingId);
  if (!booking) return notFound();
  // Paying the deposit has no matrix row of its own; it's part of the organiser's booking request (D-053).
  const permitted = authorise(actor, "booking.request", { ownerId: booking.organiserId });
  if (!permitted.ok) return permitted;
  const check = canConfirm(booking, actor.userId);
  if (!check.ok) return check;
  const venue = db.venues.find((v) => v.id === booking.venueId)!;
  return success(
    {
      ...db,
      bookings: db.bookings.map((b) =>
        b.id === booking.id ? withStatus(b, "Confirmed", actor.userId, env, "Deposit paid (test mode)") : b,
      ),
      notifications: [
        notification(
          env,
          actor.userId,
          `Deposit received: the booking at ${venue.name} on ${formatDay(booking.startsAt)} is Confirmed.`,
          "venueOperator",
          `/venue/bookings/${booking.id}`,
        ),
        ...db.notifications,
      ],
    },
    { id: booking.id },
  );
}
