/**
 * Small builders for unit tests (ADR 012, NFR 28). Every timestamp is fixed so
 * tests never depend on the real clock. Each builder returns a valid default
 * that a test overrides only where it matters.
 */
import type { Booking, ConvergeEvent, Order, TicketType, Venue } from "../domain/types";

export const OPERATOR = "u-op";
export const ORGANISER = "u-org";
export const OTHER = "u-other";

/** Fixed test "now": Wed 18 Nov 2026 10:00 UTC, matching the demo's today (D-024). */
export const NOW_MS = Date.parse("2026-11-18T10:00:00Z");

/** Sat 12 Dec 2026, 19:00–23:00 Dublin (UTC in winter). */
export const SLOT = { startsAt: "2026-12-12T19:00:00Z", endsAt: "2026-12-12T23:00:00Z" };

export function venue(over: Partial<Venue> = {}): Venue {
  return {
    id: "v-1",
    name: "Test Room",
    description: "",
    address: "1 Test St",
    area: "Dublin 8",
    eircodeRoutingKey: "D08",
    lat: 53.34,
    lon: -6.27,
    map: { x: 50, y: 50 },
    nearestStopId: "s-1",
    nearestStopM: 150,
    capacityStanding: 80,
    capacitySeated: 60,
    facilities: [],
    photos: [{ url: "x.jpg", alt: "" }],
    packages: [
      {
        id: "pk-1",
        name: "Evening hire",
        model: "flat_fee",
        priceCents: 50_000,
        depositCents: 10_000,
        minGuests: 20,
        maxGuests: 60,
        inclusions: [],
      },
    ],
    availability: [{ startsAt: "2026-12-12T12:00:00Z", endsAt: "2026-12-13T01:00:00Z" }],
    listed: true,
    memberIds: [OPERATOR],
    ...over,
  };
}

export function booking(over: Partial<Booking> = {}): Booking {
  return {
    id: "b-1",
    venueId: "v-1",
    packageId: "pk-1",
    organiserId: ORGANISER,
    ...SLOT,
    expectedGuests: 40,
    message: "",
    status: "Pending",
    quotedPriceCents: 50_000,
    depositCents: 10_000,
    history: [],
    ...over,
  };
}

export function event(over: Partial<ConvergeEvent> = {}): ConvergeEvent {
  return {
    id: "e-1",
    bookingId: "b-1",
    venueId: "v-1",
    organiserId: ORGANISER,
    category: "Food & drink",
    title: "Supper Club",
    description: "",
    ...SLOT,
    status: "Draft",
    coverImage: { url: "x.jpg", alt: "" },
    welcomingSolo: true,
    ...over,
  };
}

export function ticketType(over: Partial<TicketType> = {}): TicketType {
  return {
    id: "tt-1",
    eventId: "e-1",
    name: "Supper seat",
    description: "",
    priceCents: 3_500,
    quantityTotal: 60,
    quantitySold: 0,
    maxPerOrder: 6,
    ...over,
  };
}

export function order(over: Partial<Order> = {}): Order {
  return {
    id: "o-1",
    userId: OTHER,
    eventId: "e-1",
    lines: [{ ticketTypeId: "tt-1", quantity: 2, unitPriceCents: 3_500 }],
    subtotalCents: 7_000,
    discountCents: 0,
    feeCents: 0,
    totalCents: 7_000,
    status: "Reserved",
    createdAt: "2026-11-18T09:55:00Z",
    holdExpiresAtMs: NOW_MS + 5 * 60 * 1000,
    ...over,
  };
}
