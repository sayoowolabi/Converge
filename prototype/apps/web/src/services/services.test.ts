/**
 * Service-layer tests (ADR 002, ADR 011, D-056). They run the README journeys
 * against the seed data through the service functions alone, with no React,
 * and check that services never mutate their input, that RBAC runs before the
 * domain guard, and that each refusal keeps its state-table code.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createSeed, DEMO_USER_ID } from "../data/seed";
import type { Db, Role } from "../domain/types";
import { testEnv } from "../test/env";
import { approveBooking, confirmBooking, declineBooking, requestBooking } from "./bookingService";
import type { Actor, ServiceResult } from "./common";
import { addPost, deletePost, holdsTicket, setAttendeeStatus } from "./communityService";
import { addTicketType, createEventFromBooking, publishEvent, removeTicketType, updateEvent } from "./eventService";
import { HOLD_MS, payOrder, releaseOrder, reserveTickets } from "./ticketService";

const as = (role: Role): Actor => ({ userId: DEMO_USER_ID, role });
const attendee = as("attendee");
const organiser = as("organiser");
const operator = as("venueOperator");

/** Unwrap a success, failing the test with the refusal if there is one. */
function ok(r: ServiceResult): { db: Db; id: string } {
  if (!r.ok) throw new Error(`${r.code}: ${r.title}. ${r.reason}`);
  return { db: r.db, id: r.result.id };
}
const code = (r: ServiceResult) => (r.ok ? "ok" : r.code);

const DEMO_SLOT = {
  venueId: "v-lockkeeper",
  packageId: "pk-lock-evening",
  startsAt: "2026-12-12T19:00:00Z",
  endsAt: "2026-12-12T23:00:00Z",
  expectedGuests: 60,
  message: "Winter supper club",
};

let env: ReturnType<typeof testEnv>;
let seed: Db;
beforeEach(() => {
  env = testEnv();
  seed = createSeed();
});

describe("service purity", () => {
  it("a successful call returns new data and leaves its input untouched", () => {
    const before = JSON.stringify(seed);
    const r = ok(requestBooking(seed, organiser, DEMO_SLOT, env));
    expect(JSON.stringify(seed)).toBe(before);
    expect(r.db).not.toBe(seed);
    expect(r.db.bookings).toHaveLength(seed.bookings.length + 1);
  });

  it("a refusal changes nothing (FR 3)", () => {
    const before = JSON.stringify(seed);
    expect(code(createEventFromBooking(seed, organiser, { bookingId: undefined }, env))).toBe("EX1");
    expect(JSON.stringify(seed)).toBe(before);
  });
});

describe("RBAC runs before the domain guard (ADR 008)", () => {
  it.each<[string, () => ServiceResult]>([
    ["an attendee can't request a booking", () => requestBooking(seed, attendee, DEMO_SLOT, env)],
    ["an organiser can't approve a booking", () => approveBooking(seed, organiser, { bookingId: "b-niamh" }, env)],
    ["an organiser can't decline a booking", () => declineBooking(seed, organiser, { bookingId: "b-niamh", reason: "Full" }, env)],
    ["a venue operator can't create an event", () => createEventFromBooking(seed, operator, { bookingId: "b-advent" }, env)],
    ["an attendee can't publish an event", () => publishEvent(seed, attendee, { eventId: "e-midwinter" }, env)],
    ["an organiser can't edit someone else's event", () => updateEvent(seed, organiser, { eventId: "e-cornerhouse", patch: { title: "Mine now" } })],
    ["an organiser can't remove someone else's ticket type", () => removeTicketType(seed, organiser, { ticketTypeId: "tt-cornerhouse-ga" })],
    ["an attendee without a ticket can't post in a community", () => addPost(seed, attendee, { eventId: "e-cornerhouse", body: "Hi" }, env)],
    ["an attendee without a ticket can't join the coming-alone list", () => setAttendeeStatus(seed, attendee, { eventId: "e-cornerhouse", patch: { attendingAlone: true } })],
    ["a user can't delete someone else's post", () => deletePost(seed, attendee, { postId: "p-1" })],
  ])("RBAC: %s", (_name, call) => {
    expect(code(call())).toBe("RBAC");
  });

  it("RBAC refuses an operator before EX1 would (role first, then rule)", () => {
    expect(code(createEventFromBooking(seed, operator, { bookingId: undefined }, env))).toBe("RBAC");
    expect(code(createEventFromBooking(seed, organiser, { bookingId: undefined }, env))).toBe("EX1");
  });
});

describe("journey 2 through the services: book, approve, confirm, create, publish", () => {
  it("BT1 → BT2 → BX2 → BT6 → ET1 → EX3 → ET2", () => {
    let db = seed;
    const booking = ok(requestBooking(db, organiser, DEMO_SLOT, env));
    db = booking.db;
    expect(db.bookings.find((b) => b.id === booking.id)?.status).toBe("Pending");
    expect(db.notifications[0].forRole).toBe("venueOperator");

    db = ok(approveBooking(db, operator, { bookingId: booking.id }, env)).db;
    expect(db.bookings.find((b) => b.id === booking.id)?.status).toBe("Approved");

    // The seeded Dublin Board Gamers request now clashes (FR 21).
    expect(code(approveBooking(db, operator, { bookingId: "b-niamh" }, env))).toBe("BX2");
    expect(code(declineBooking(db, operator, { bookingId: "b-niamh", reason: "" }, env))).toBe("REASON");

    expect(code(createEventFromBooking(db, organiser, { bookingId: booking.id }, env))).toBe("EX1");
    db = ok(confirmBooking(db, organiser, { bookingId: booking.id }, env)).db;
    expect(db.bookings.find((b) => b.id === booking.id)?.status).toBe("Confirmed");

    const event = ok(createEventFromBooking(db, organiser, { bookingId: booking.id }, env));
    db = event.db;
    const draft = db.events.find((e) => e.id === event.id)!;
    expect(draft).toMatchObject({ status: "Draft", venueId: "v-lockkeeper", startsAt: DEMO_SLOT.startsAt, endsAt: DEMO_SLOT.endsAt });

    db = ok(updateEvent(db, organiser, { eventId: event.id, patch: { title: "Liberties Winter Supper Club" } })).db;
    expect(code(updateEvent(db, organiser, { eventId: event.id, patch: { endsAt: "2026-12-13T00:30:00Z" } }))).toBe("TIME");
    expect(code(publishEvent(db, organiser, { eventId: event.id }, env))).toBe("EX3");

    const tt = ok(
      addTicketType(db, organiser, { eventId: event.id, name: " Supper seat ", description: "", priceCents: 3500, quantityTotal: 60, maxPerOrder: 6 }, env),
    );
    db = tt.db;
    expect(db.ticketTypes.find((t) => t.id === tt.id)?.name).toBe("Supper seat");

    db = ok(publishEvent(db, organiser, { eventId: event.id }, env)).db;
    expect(db.events.find((e) => e.id === event.id)?.status).toBe("Published");
  });
});

describe("journeys 1 and 3 through the services: buy, then join the community", () => {
  it("TT1 → TT2, then post, reply and delete own post", () => {
    let db = seed;
    const order = ok(reserveTickets(db, attendee, { eventId: "e-cornerhouse", quantities: { "tt-cornerhouse-ga": 2 } }, env));
    db = order.db;
    expect(db.orders.find((o) => o.id === order.id)).toMatchObject({ status: "Reserved", totalCents: 4400 });
    expect(db.ticketTypes.find((t) => t.id === "tt-cornerhouse-ga")?.quantitySold).toBe(150);
    expect(holdsTicket(db, DEMO_USER_ID, "e-cornerhouse")).toBe(false); // Reserved isn't enough (FR 58)

    db = ok(payOrder(db, attendee, { orderId: order.id }, env)).db;
    expect(db.tickets.filter((t) => t.orderId === order.id).map((t) => t.status)).toEqual(["Paid", "Paid"]);
    expect(holdsTicket(db, DEMO_USER_ID, "e-cornerhouse")).toBe(true);
    expect(code(payOrder(db, attendee, { orderId: order.id }, env))).toBe("TX-PAID");

    const post = ok(addPost(db, attendee, { eventId: "e-cornerhouse", body: "  See you there  " }, env));
    db = post.db;
    expect(db.posts.find((p) => p.id === post.id)?.body).toBe("See you there");
    expect(code(addPost(db, attendee, { eventId: "e-cornerhouse", body: "   " }, env))).toBe("POST");
    const reply = ok(addPost(db, attendee, { eventId: "e-cornerhouse", body: "Me too", parentId: "p-3" }, env));
    db = reply.db;

    db = ok(setAttendeeStatus(db, attendee, { eventId: "e-cornerhouse", patch: { attendingAlone: true } })).db;
    expect(db.attendeeStatus.find((a) => a.userId === DEMO_USER_ID)).toMatchObject({ attendingAlone: true, openToMessages: false });

    db = ok(deletePost(db, attendee, { postId: post.id })).db;
    expect(db.posts.some((p) => p.id === post.id)).toBe(false);
  });

  it("TX1: a Sold Out event can't be reserved", () => {
    expect(code(reserveTickets(seed, attendee, { eventId: "e-latestudio", quantities: { "tt-latestudio-easel": 1 } }, env))).toBe("TX1");
  });

  it("TT3: paying after the hold has ended is refused; releasing returns the stock", () => {
    const order = ok(reserveTickets(seed, attendee, { eventId: "e-cornerhouse", quantities: { "tt-cornerhouse-ga": 2 } }, env));
    env.advance(HOLD_MS);
    expect(code(payOrder(order.db, attendee, { orderId: order.id }, env))).toBe("TT3");
    const released = ok(releaseOrder(order.db, { orderId: order.id })).db;
    expect(released.orders.find((o) => o.id === order.id)?.status).toBe("Released");
    expect(released.ticketTypes.find((t) => t.id === "tt-cornerhouse-ga")?.quantitySold).toBe(148);
    expect(code(releaseOrder(released, { orderId: order.id }))).toBe("TX-RELEASE");
  });
});
