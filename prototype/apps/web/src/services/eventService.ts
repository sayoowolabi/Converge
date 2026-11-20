/**
 * Event service (FR 26–FR 29; event state table ET1, ET2, EX1–EX3) and ticket
 * types (FR 28). Stand-in for the Express events module (ADR 002, D-056).
 */
import { canCreateEvent, canPublish, checkEventTimes, checkTicketType, type TicketTypeInput } from "../domain/rules";
import type { ConvergeEvent, Db } from "../domain/types";
import { authorise, notFound, notification, realEnv, success, type Actor, type ServiceEnv, type ServiceResult } from "./common";

export type EventPatch = Partial<
  Pick<ConvergeEvent, "title" | "description" | "category" | "startsAt" | "endsAt" | "coverImage" | "welcomingSolo">
>;

/** POST /bookings/:id/event: ET1 Create a Draft from a Confirmed booking (EX1). */
export function createEventFromBooking(
  db: Db,
  actor: Actor,
  input: { bookingId: string | undefined },
  env: ServiceEnv = realEnv,
): ServiceResult {
  const booking = db.bookings.find((b) => b.id === input.bookingId);
  // With no booking there's nothing to own yet: role-level check only, then EX1 explains (journey 2 step 1).
  const permitted = authorise(actor, "event.create", booking && { ownerId: booking.organiserId });
  if (!permitted.ok) return permitted;
  const check = canCreateEvent(booking, db.events, actor.userId);
  if (!check.ok) return check;
  if (!booking) return notFound(); // unreachable: canCreateEvent refuses a missing booking with EX1
  const venue = db.venues.find((v) => v.id === booking.venueId)!;
  const event: ConvergeEvent = {
    id: env.newId("e"),
    bookingId: booking.id,
    venueId: venue.id, // location comes from the venue (a trigger does this in the real DB)
    organiserId: actor.userId,
    category: "Food & drink",
    title: "",
    description: "",
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    status: "Draft",
    coverImage: venue.photos[0],
    welcomingSolo: true,
  };
  return success({ ...db, events: [...db.events, event] }, { id: event.id });
}

/** PATCH /events/:id: edit details. Times must stay inside the booking (FR 26). */
export function updateEvent(db: Db, actor: Actor, input: { eventId: string; patch: EventPatch }): ServiceResult {
  const { eventId, patch } = input;
  const event = db.events.find((e) => e.id === eventId);
  if (!event) return notFound();
  const permitted = authorise(actor, "event.edit", { ownerId: event.organiserId });
  if (!permitted.ok) return permitted;
  const next = { ...event, ...patch };
  if (patch.startsAt || patch.endsAt) {
    const booking = db.bookings.find((b) => b.id === event.bookingId)!;
    const check = checkEventTimes(next, booking);
    if (!check.ok) return check;
  }
  return success({ ...db, events: db.events.map((e) => (e.id === eventId ? next : e)) }, { id: eventId });
}

export type TicketTypeRequest = TicketTypeInput & { description: string };

/** POST /events/:id/ticket-types: FR 28. */
export function addTicketType(
  db: Db,
  actor: Actor,
  input: { eventId: string } & TicketTypeRequest,
  env: ServiceEnv = realEnv,
): ServiceResult {
  const { eventId, ...fields } = input;
  const event = db.events.find((e) => e.id === eventId);
  if (!event) return notFound();
  const permitted = authorise(actor, "ticketType.configure", { ownerId: event.organiserId });
  if (!permitted.ok) return permitted;
  const check = checkTicketType(fields);
  if (!check.ok) return check;
  const id = env.newId("tt");
  return success(
    { ...db, ticketTypes: [...db.ticketTypes, { id, eventId, ...fields, name: fields.name.trim(), quantitySold: 0 }] },
    { id },
  );
}

/** DELETE /ticket-types/:id */
export function removeTicketType(db: Db, actor: Actor, input: { ticketTypeId: string }): ServiceResult {
  const tt = db.ticketTypes.find((t) => t.id === input.ticketTypeId);
  const event = tt && db.events.find((e) => e.id === tt.eventId);
  if (!tt || !event) return notFound();
  const permitted = authorise(actor, "ticketType.configure", { ownerId: event.organiserId });
  if (!permitted.ok) return permitted;
  return success({ ...db, ticketTypes: db.ticketTypes.filter((t) => t.id !== tt.id) }, { id: tt.id });
}

/** POST /events/:id/publish: ET2 Publish (EX2, EX3). */
export function publishEvent(db: Db, actor: Actor, input: { eventId: string }, env: ServiceEnv = realEnv): ServiceResult {
  const event = db.events.find((e) => e.id === input.eventId);
  if (!event) return notFound();
  const permitted = authorise(actor, "event.publish", { ownerId: event.organiserId });
  if (!permitted.ok) return permitted;
  const booking = db.bookings.find((b) => b.id === event.bookingId);
  const check = canPublish(event, booking, db.ticketTypes);
  if (!check.ok) return check;
  return success(
    {
      ...db,
      events: db.events.map((e) => (e.id === event.id ? { ...e, status: "Published", publishedAt: env.nowIso() } : e)),
      notifications: [
        notification(env, actor.userId, `${event.title} is live on the map.`, "organiser", `/events/${event.id}`),
        ...db.notifications,
      ],
    },
    { id: event.id },
  );
}
