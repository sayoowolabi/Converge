/**
 * Unit tests for the domain guards (ADR 002, ADR 006, ADR 012, NFR 28).
 *
 * Tests are named after the state-table codes they cover (BX1, EX3, TT3…).
 * All times are fixed (src/test/fixtures.ts); nothing reads the real clock.
 * The ADR 006 edge cases are called out: bookings that touch end-to-start
 * don't overlap (tstzrange is half-open, [start, end)), the last ticket can be
 * reserved but not the one after it, and a hold that ends exactly at `now` is
 * refused.
 */
import { describe, expect, it } from "vitest";
import { booking, event, NOW_MS, OPERATOR, order, ORGANISER, OTHER, SLOT, ticketType, venue } from "../test/fixtures";
import {
  canApprove,
  canConfirm,
  canCreateEvent,
  canDecline,
  canPay,
  canPublish,
  canRequestBooking,
  canReserve,
  checkEventTimes,
  checkTicketType,
  clashingBookings,
  overlaps,
  pendingOverlaps,
  remaining,
  within,
  type RuleResult,
} from "./rules";

const code = (r: RuleResult) => (r.ok ? "ok" : r.code);

/* ------------------------------------------------------------ Time helpers */

describe("overlaps (half-open ranges, as tstzrange && in ADR 006)", () => {
  it.each([
    ["identical ranges overlap", "2026-12-12T19:00Z", "2026-12-12T23:00Z", "2026-12-12T19:00Z", "2026-12-12T23:00Z", true],
    ["partial overlap", "2026-12-12T19:00Z", "2026-12-12T23:00Z", "2026-12-12T22:00Z", "2026-12-13T01:00Z", true],
    ["one inside the other", "2026-12-12T18:00Z", "2026-12-12T23:00Z", "2026-12-12T19:00Z", "2026-12-12T20:00Z", true],
    ["touching end-to-start does NOT overlap", "2026-12-12T15:00Z", "2026-12-12T19:00Z", "2026-12-12T19:00Z", "2026-12-12T23:00Z", false],
    ["touching start-to-end does NOT overlap", "2026-12-12T19:00Z", "2026-12-12T23:00Z", "2026-12-12T15:00Z", "2026-12-12T19:00Z", false],
    ["separate days", "2026-12-12T19:00Z", "2026-12-12T23:00Z", "2026-12-13T19:00Z", "2026-12-13T23:00Z", false],
  ])("%s", (_name, aS, aE, bS, bE, expected) => {
    expect(overlaps(aS, aE, bS, bE)).toBe(expected);
  });
});

describe("within", () => {
  it.each([
    ["exactly the same range", "2026-12-12T19:00Z", "2026-12-12T23:00Z", true],
    ["strictly inside", "2026-12-12T20:00Z", "2026-12-12T22:00Z", true],
    ["starts before", "2026-12-12T18:59Z", "2026-12-12T22:00Z", false],
    ["ends after", "2026-12-12T20:00Z", "2026-12-12T23:01Z", false],
  ])("%s", (_name, s, e, expected) => {
    expect(within(s, e, "2026-12-12T19:00Z", "2026-12-12T23:00Z")).toBe(expected);
  });
});

describe("remaining", () => {
  it.each([
    [60, 0, 60],
    [60, 59, 1],
    [60, 60, 0],
    [60, 61, 0], // never negative, even if data were inconsistent
  ])("total %i, sold %i → %i left", (total, sold, left) => {
    expect(remaining(ticketType({ quantityTotal: total, quantitySold: sold }))).toBe(left);
  });
});

/* ----------------------------------------------------------------- Tickets */

describe("canReserve (TT1)", () => {
  const published = event({ status: "Published" });

  it.each([
    ["TT1: reserves on a Published event", published, 2, {}, "ok"],
    ["TX1: cannot reserve on a Draft event", event({ status: "Draft" }), 1, {}, "TX1"],
    ["TX1: cannot reserve on a Sold Out event", event({ status: "Sold Out" }), 1, {}, "TX1"],
    ["TX1: cannot reserve on a Completed event", event({ status: "Completed" }), 1, {}, "TX1"],
    ["QTY: zero tickets is refused", published, 0, {}, "QTY"],
    ["MAX: more than the per-order maximum is refused (FR 46)", published, 7, { maxPerOrder: 6 }, "MAX"],
    ["TX2: more than are left is refused (FR 48)", published, 3, { quantitySold: 58 }, "TX2"],
  ])("%s", (_name, ev, qty, ttOver, expected) => {
    expect(code(canReserve(ev, [{ ticketType: ticketType(ttOver), quantity: qty }]))).toBe(expected);
  });

  it("TX2: reserving the last ticket succeeds, and the next reservation fails (ADR 006)", () => {
    const last = ticketType({ quantityTotal: 60, quantitySold: 59 });
    expect(code(canReserve(published, [{ ticketType: last, quantity: 1 }]))).toBe("ok");
    // The hold counts against stock immediately, as the conditional UPDATE does.
    const after = { ...last, quantitySold: last.quantitySold + 1 };
    expect(code(canReserve(published, [{ ticketType: after, quantity: 1 }]))).toBe("TX2");
  });

  it("TX2: checks every line, not just the first", () => {
    const lines = [
      { ticketType: ticketType({ id: "tt-a" }), quantity: 1 },
      { ticketType: ticketType({ id: "tt-b", quantityTotal: 10, quantitySold: 10 }), quantity: 1 },
    ];
    expect(code(canReserve(published, lines))).toBe("TX2");
  });
});

describe("canPay (TT2 / TT3)", () => {
  it.each([
    ["TT2: pays a Reserved order inside its hold", order(), NOW_MS, "ok"],
    ["TT2: pays one millisecond before the hold ends", order({ holdExpiresAtMs: NOW_MS + 1 }), NOW_MS, "ok"],
    ["TT3: a hold that expired exactly at now is refused", order({ holdExpiresAtMs: NOW_MS }), NOW_MS, "TT3"],
    ["TT3: a hold that expired earlier is refused", order({ holdExpiresAtMs: NOW_MS - 1 }), NOW_MS, "TT3"],
    ["TT3: a Released order can't be paid", order({ status: "Released" }), NOW_MS, "TT3"],
    ["TX-PAID: a Paid order can't be paid twice", order({ status: "Paid" }), NOW_MS, "TX-PAID"],
  ])("%s", (_name, o, now, expected) => {
    expect(code(canPay(o, now))).toBe(expected);
  });
});

/* ---------------------------------------------------------------- Bookings */

describe("canRequestBooking (BT1)", () => {
  const v = venue();
  const base = { venue: v, packageId: "pk-1", ...SLOT, expectedGuests: 40 };

  it.each([
    ["BT1: a request inside availability is accepted", {}, [], "ok"],
    ["LISTING: an unlisted venue can't be booked", { venue: venue({ listed: false }) }, [], "LISTING"],
    ["TIME: end must be after start", { endsAt: SLOT.startsAt }, [], "TIME"],
    ["AVAIL: outside the availability window (FR 19)", { startsAt: "2026-12-12T11:00:00Z" }, [], "AVAIL"],
    ["GUESTS: at least one guest", { expectedGuests: 0 }, [], "GUESTS"],
    ["GUESTS: no more than venue capacity", { expectedGuests: 81 }, [], "GUESTS"],
    ["PACKAGE: guests outside the package range", { expectedGuests: 10 }, [], "PACKAGE"],
    [
      "BX1: cannot request over a Confirmed booking",
      {},
      [booking({ id: "b-other", organiserId: OTHER, status: "Confirmed" })],
      "BX1",
    ],
    [
      "BX1: a Pending booking at the same time does not block a request",
      {},
      [booking({ id: "b-other", organiserId: OTHER, status: "Pending" })],
      "ok",
    ],
    [
      "BX1: a Confirmed booking that ends as this one starts does not block it",
      {},
      [booking({ id: "b-other", status: "Confirmed", startsAt: "2026-12-12T15:00:00Z", endsAt: SLOT.startsAt })],
      "ok",
    ],
    [
      "BX1: a Confirmed booking at a different venue does not block it",
      {},
      [booking({ id: "b-other", venueId: "v-2", status: "Confirmed" })],
      "ok",
    ],
  ])("%s", (_name, over, bookings, expected) => {
    expect(code(canRequestBooking({ ...base, ...over }, bookings))).toBe(expected);
  });
});

describe("clashingBookings and pendingOverlaps (FR 20, FR 21)", () => {
  const me = booking();
  const all = [
    me,
    booking({ id: "b-approved", status: "Approved" }),
    booking({ id: "b-confirmed", status: "Confirmed" }),
    booking({ id: "b-pending", status: "Pending" }),
    booking({ id: "b-rejected", status: "Rejected" }),
    booking({ id: "b-elsewhere", venueId: "v-2", status: "Approved" }),
    booking({ id: "b-touching", status: "Approved", startsAt: SLOT.endsAt, endsAt: "2026-12-13T01:00:00Z" }),
  ];

  it("clashingBookings returns only overlapping Approved/Confirmed bookings at the same venue", () => {
    expect(clashingBookings(me, all).map((b) => b.id)).toEqual(["b-approved", "b-confirmed"]);
  });

  it("pendingOverlaps returns only other overlapping Pending bookings at the same venue", () => {
    expect(pendingOverlaps(me, all).map((b) => b.id)).toEqual(["b-pending"]);
  });
});

describe("canApprove (BT2)", () => {
  const v = venue();
  const pending = booking();

  it.each([
    ["BT2: the venue's operator approves a Pending request", pending, [pending], OPERATOR, "ok"],
    ["403: an operator who isn't a member of the venue can't approve", pending, [pending], OTHER, "403"],
    ["BX6: an Approved booking can't be approved again", booking({ status: "Approved" }), [], OPERATOR, "BX6"],
    ["BX6: a Rejected booking can't be approved", booking({ status: "Rejected" }), [], OPERATOR, "BX6"],
    [
      "BX2: cannot approve a booking that overlaps an Approved booking",
      pending,
      [pending, booking({ id: "b-2", organiserId: OTHER, status: "Approved" })],
      OPERATOR,
      "BX2",
    ],
    [
      "BX2: cannot approve a booking that overlaps a Confirmed booking",
      pending,
      [pending, booking({ id: "b-2", organiserId: OTHER, status: "Confirmed" })],
      OPERATOR,
      "BX2",
    ],
    [
      "BX2: an overlapping Pending booking does not block approval",
      pending,
      [pending, booking({ id: "b-2", organiserId: OTHER, status: "Pending" })],
      OPERATOR,
      "ok",
    ],
    [
      "BX2: an Approved booking that ends as this one starts is not a clash",
      pending,
      [pending, booking({ id: "b-2", status: "Approved", startsAt: "2026-12-12T15:00:00Z", endsAt: SLOT.startsAt })],
      OPERATOR,
      "ok",
    ],
  ])("%s", (_name, b, all, user, expected) => {
    expect(code(canApprove(b, all, user, v))).toBe(expected);
  });
});

describe("canDecline (BT3)", () => {
  const v = venue();

  it.each([
    ["BT3: declines a Pending request with a reason", booking(), "Fully booked that night", OPERATOR, "ok"],
    ["403: a non-member can't decline", booking(), "Fully booked", OTHER, "403"],
    ["BX6: an Approved booking can't be declined", booking({ status: "Approved" }), "Changed plans", OPERATOR, "BX6"],
    ["REASON: a reason is required (FR 20)", booking(), "   ", OPERATOR, "REASON"],
    ["REASON: two characters isn't a reason", booking(), "no", OPERATOR, "REASON"],
  ])("%s", (_name, b, reason, user, expected) => {
    expect(code(canDecline(b, reason, user, v))).toBe(expected);
  });
});

describe("canConfirm (BT6)", () => {
  it.each([
    ["BT6: the organiser confirms an Approved booking", booking({ status: "Approved" }), ORGANISER, "ok"],
    ["403: someone else can't confirm the organiser's booking", booking({ status: "Approved" }), OTHER, "403"],
    ["BX-CONFIRM: a Pending booking can't be confirmed yet", booking({ status: "Pending" }), ORGANISER, "BX-CONFIRM"],
    ["BX-CONFIRM: a Rejected booking can't be confirmed", booking({ status: "Rejected" }), ORGANISER, "BX-CONFIRM"],
    ["BX-CONFIRM: a Confirmed booking can't be confirmed again", booking({ status: "Confirmed" }), ORGANISER, "BX-CONFIRM"],
  ])("%s", (_name, b, user, expected) => {
    expect(code(canConfirm(b, user))).toBe(expected);
  });

  it("BX-CONFIRM: tells a Pending organiser to wait for the venue", () => {
    const r = canConfirm(booking({ status: "Pending" }), ORGANISER);
    expect(!r.ok && r.reason).toMatch(/venue needs to approve/);
  });
});

/* ------------------------------------------------------------------ Events */

describe("canCreateEvent (ET1)", () => {
  const confirmed = booking({ status: "Confirmed" });

  it.each([
    ["ET1: creates an event from my Confirmed booking", confirmed, [], ORGANISER, "ok"],
    ["EX1: no booking at all", undefined, [], ORGANISER, "EX1"],
    ["EX1: a Pending booking isn't enough", booking({ status: "Pending" }), [], ORGANISER, "EX1"],
    ["EX1: an Approved booking isn't enough (deposit not paid)", booking({ status: "Approved" }), [], ORGANISER, "EX1"],
    ["403: someone else's Confirmed booking", confirmed, [], OTHER, "403"],
    ["ET1: one event per booking", confirmed, [event({ bookingId: "b-1", status: "Draft" })], ORGANISER, "ET1"],
    [
      "ET1: a Cancelled event frees the booking for a new event",
      confirmed,
      [event({ bookingId: "b-1", status: "Cancelled" })],
      ORGANISER,
      "ok",
    ],
  ])("%s", (_name, b, events, user, expected) => {
    expect(code(canCreateEvent(b, events, user))).toBe(expected);
  });
});

describe("checkEventTimes (FR 26)", () => {
  const b = booking({ status: "Confirmed" });

  it.each([
    ["the booked time exactly", SLOT.startsAt, SLOT.endsAt, "ok"],
    ["inside the booked time", "2026-12-12T19:30:00Z", "2026-12-12T22:30:00Z", "ok"],
    ["TIME: end before start", "2026-12-12T22:00:00Z", "2026-12-12T20:00:00Z", "TIME"],
    ["TIME: end equal to start", "2026-12-12T20:00:00Z", "2026-12-12T20:00:00Z", "TIME"],
    ["TIME: starts before the booking", "2026-12-12T18:00:00Z", "2026-12-12T22:00:00Z", "TIME"],
    ["TIME: ends after the booking", "2026-12-12T20:00:00Z", "2026-12-13T00:00:00Z", "TIME"],
  ])("%s", (_name, startsAt, endsAt, expected) => {
    expect(code(checkEventTimes({ startsAt, endsAt }, b))).toBe(expected);
  });
});

describe("canPublish (ET2)", () => {
  const confirmed = booking({ status: "Confirmed" });
  const draft = event();
  const tts = [ticketType()];

  it.each([
    ["ET2: publishes a complete Draft", draft, confirmed, tts, "ok"],
    ["EX-STATE: a Published event can't be published again", event({ status: "Published" }), confirmed, tts, "EX-STATE"],
    ["EX2: the booking must be Confirmed", draft, booking({ status: "Approved" }), tts, "EX2"],
    ["EX2: the booking must exist", draft, undefined, tts, "EX2"],
    ["DETAILS: a title is required", event({ title: "  " }), confirmed, tts, "DETAILS"],
    [
      "TIME: event times must sit inside the booking",
      event({ endsAt: "2026-12-13T00:30:00Z" }),
      confirmed,
      tts,
      "TIME",
    ],
    ["EX3: cannot publish without a ticket type", draft, confirmed, [], "EX3"],
    [
      "EX3: another event's ticket type doesn't count",
      draft,
      confirmed,
      [ticketType({ eventId: "e-other" })],
      "EX3",
    ],
  ])("%s", (_name, ev, b, types, expected) => {
    expect(code(canPublish(ev, b, types))).toBe(expected);
  });
});

describe("checkTicketType (FR 28)", () => {
  const good = { name: "Supper seat", priceCents: 3_500, quantityTotal: 60, maxPerOrder: 6 };

  it.each([
    ["a valid paid ticket type", {}, "ok"],
    ["a free ticket type is fine", { priceCents: 0 }, "ok"],
    ["max per order equal to quantity is fine", { quantityTotal: 6, maxPerOrder: 6 }, "ok"],
    ["TT-NAME: a name is required", { name: " " }, "TT-NAME"],
    ["TT-PRICE: negative price", { priceCents: -1 }, "TT-PRICE"],
    ["TT-PRICE: price must be a number", { priceCents: Number.NaN }, "TT-PRICE"],
    ["TT-QTY: quantity of zero", { quantityTotal: 0 }, "TT-QTY"],
    ["TT-QTY: fractional quantity", { quantityTotal: 10.5 }, "TT-QTY"],
    ["TT-MAX: max per order of zero", { maxPerOrder: 0 }, "TT-MAX"],
    ["TT-MAX: max per order above quantity", { quantityTotal: 4, maxPerOrder: 5 }, "TT-MAX"],
  ])("%s", (_name, over, expected) => {
    expect(code(checkTicketType({ ...good, ...over }))).toBe(expected);
  });
});
