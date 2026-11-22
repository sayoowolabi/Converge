/**
 * ADR 006 mechanisms at the service level (NFR 13, D-057).
 *
 * The browser can't send two requests at once, so these tests model the race
 * directly: a request is checked against a stale snapshot (what the user saw)
 * and then written against the current table (what the database holds at
 * write time). The write steps, reserveStock and approveRow, must refuse even
 * when the snapshot check passed, just as the conditional UPDATE and the
 * exclusion constraint will in Postgres.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createSeed, DEMO_USER_ID } from "../data/seed";
import { canApprove, canReserve } from "../domain/rules";
import type { Booking, Db } from "../domain/types";
import { booking, event, OPERATOR, SLOT, ticketType, venue } from "../test/fixtures";
import { testEnv } from "../test/env";
import { approveBooking, approveRow, requestBooking } from "./bookingService";
import type { Actor, ServiceResult } from "./common";
import { reserveStock, reserveTickets } from "./ticketService";

const code = (r: ServiceResult | { ok: boolean; code?: string }) => (r.ok ? "ok" : (r as { code: string }).code);
let env: ReturnType<typeof testEnv>;
beforeEach(() => {
  env = testEnv();
});

/* ------------------------------------------------- Conditional decrement */

describe("reserveStock: conditional decrement (UPDATE … WHERE sold + n <= total)", () => {
  it("TX2: reserving the last ticket succeeds, and the next reservation fails", () => {
    const table = [ticketType({ quantityTotal: 60, quantitySold: 59 })];
    const after = reserveStock(table, [{ ticketTypeId: "tt-1", quantity: 1 }]);
    expect(after?.[0].quantitySold).toBe(60);
    expect(reserveStock(after!, [{ ticketTypeId: "tt-1", quantity: 1 }])).toBeNull();
  });

  it("TX2: all or nothing: if one line can't be taken, no line is (ROLLBACK)", () => {
    const table = [
      ticketType({ id: "tt-a", quantityTotal: 10, quantitySold: 0 }),
      ticketType({ id: "tt-b", quantityTotal: 10, quantitySold: 9 }),
    ];
    const before = JSON.stringify(table);
    expect(
      reserveStock(table, [
        { ticketTypeId: "tt-a", quantity: 3 },
        { ticketTypeId: "tt-b", quantity: 2 },
      ]),
    ).toBeNull();
    expect(JSON.stringify(table)).toBe(before); // nothing partially applied, input untouched
  });

  it("TX2: two lines for the same ticket type are applied in turn, so together they can't oversell", () => {
    const table = [ticketType({ quantityTotal: 10, quantitySold: 6 })];
    expect(
      reserveStock(table, [
        { ticketTypeId: "tt-1", quantity: 3 },
        { ticketTypeId: "tt-1", quantity: 3 },
      ]),
    ).toBeNull();
  });

  it("TX2: a line for a ticket type that doesn't exist updates no row, so nothing is taken", () => {
    expect(reserveStock([ticketType()], [{ ticketTypeId: "tt-missing", quantity: 1 }])).toBeNull();
  });

  it("TX2: a stale view of stock can't oversell: the write uses the stock at write time", () => {
    const published = event({ status: "Published" });
    const seen = ticketType({ quantityTotal: 60, quantitySold: 59 }); // both buyers see 1 left
    expect(canReserve(published, [{ ticketType: seen, quantity: 1 }]).ok).toBe(true); // buyer A's check
    expect(canReserve(published, [{ ticketType: seen, quantity: 1 }]).ok).toBe(true); // buyer B's check
    const afterA = reserveStock([seen], [{ ticketTypeId: "tt-1", quantity: 1 }]);
    expect(afterA).not.toBeNull();
    expect(reserveStock(afterA!, [{ ticketTypeId: "tt-1", quantity: 1 }])).toBeNull(); // buyer B loses
  });

  it("TX2 via the service: two buyers race for the last two Early Entry tickets", () => {
    const db: Db = createSeed();
    const buyer = (userId: string): Actor => ({ userId, role: "attendee" });
    // e-afterdark early entry: 40 total, 27 sold, max 2 per order → 13 left. Leave exactly 2.
    const tight: Db = {
      ...db,
      ticketTypes: db.ticketTypes.map((t) => (t.id === "tt-afterdark-early" ? { ...t, quantitySold: 38 } : t)),
    };
    const a = reserveTickets(tight, buyer(DEMO_USER_ID), { eventId: "e-afterdark", quantities: { "tt-afterdark-early": 2 } }, env);
    expect(code(a)).toBe("ok");
    if (!a.ok) return;
    expect(a.db.ticketTypes.find((t) => t.id === "tt-afterdark-early")?.quantitySold).toBe(40);
    const b = reserveTickets(a.db, buyer("u-nadia"), { eventId: "e-afterdark", quantities: { "tt-afterdark-early": 1 } }, env);
    expect(code(b)).toBe("TX2");
  });
});

/* ------------------------------------------------ Exclusion constraint */

describe("approveRow: approval under the exclusion constraint", () => {
  const v = venue();
  const pending = booking({ id: "b-mine" });
  const rival = (over: Partial<Booking>) => booking({ id: "b-rival", organiserId: "u-rival", ...over });

  it("BT2: approves a Pending booking with no clash", () => {
    const r = approveRow([pending], "b-mine", OPERATOR, env);
    expect(r.ok && r.bookings[0].status).toBe("Approved");
  });

  it("BX2: cannot approve a booking that overlaps an Approved booking, even if the operator's view was stale", () => {
    const seen = [pending, rival({ status: "Pending" })]; // what the operator saw: no clash
    expect(canApprove(pending, seen, OPERATOR, v).ok).toBe(true);
    const now = [pending, rival({ status: "Approved" })]; // another approval landed first
    expect(code(approveRow(now, "b-mine", OPERATOR, env))).toBe("BX2");
  });

  it("BX2: an overlapping Confirmed booking also violates the constraint", () => {
    expect(code(approveRow([pending, rival({ status: "Confirmed" })], "b-mine", OPERATOR, env))).toBe("BX2");
  });

  it.each(["Pending", "Rejected", "Cancelled", "Expired"] as const)(
    "BX2: an overlapping %s booking is outside the constraint (WHERE status IN approved, confirmed)",
    (status) => {
      expect(code(approveRow([pending, rival({ status })], "b-mine", OPERATOR, env))).toBe("ok");
    },
  );

  it("BX2: bookings that touch end-to-start are not overlapping (half-open tstzrange)", () => {
    const before = rival({ status: "Approved", startsAt: "2026-12-12T15:00:00Z", endsAt: SLOT.startsAt });
    const after = booking({ id: "b-after", status: "Approved", startsAt: SLOT.endsAt, endsAt: "2026-12-13T01:00:00Z" });
    expect(code(approveRow([before, pending, after], "b-mine", OPERATOR, env))).toBe("ok");
  });

  it("BX2: an Approved booking at a different venue doesn't clash (venue_id WITH =)", () => {
    expect(code(approveRow([pending, rival({ status: "Approved", venueId: "v-2" })], "b-mine", OPERATOR, env))).toBe("ok");
  });

  it("BX6: the conditional UPDATE … WHERE status = 'pending' finds no row once it's decided", () => {
    expect(code(approveRow([booking({ id: "b-mine", status: "Approved" })], "b-mine", OPERATOR, env))).toBe("BX6");
    expect(code(approveRow([booking({ id: "b-mine", status: "Rejected" })], "b-mine", OPERATOR, env))).toBe("BX6");
  });

  it("leaves its input untouched", () => {
    const table = [pending];
    const before = JSON.stringify(table);
    approveRow(table, "b-mine", OPERATOR, env);
    expect(JSON.stringify(table)).toBe(before);
  });

  it("BX2 via the service: of two overlapping requests, only the first approval succeeds", () => {
    const organiser: Actor = { userId: DEMO_USER_ID, role: "organiser" };
    const operator: Actor = { userId: DEMO_USER_ID, role: "venueOperator" };
    const req = requestBooking(
      createSeed(),
      organiser,
      { venueId: "v-lockkeeper", packageId: "pk-lock-evening", startsAt: "2026-12-12T19:00:00Z", endsAt: "2026-12-12T23:00:00Z", expectedGuests: 60, message: "" },
      env,
    );
    if (!req.ok) throw new Error(req.code);
    const first = approveBooking(req.db, operator, { bookingId: "b-niamh" }, env); // the seeded rival, 18:00–23:00
    expect(code(first)).toBe("ok");
    if (!first.ok) return;
    expect(code(approveBooking(first.db, operator, { bookingId: req.result.id }, env))).toBe("BX2");
  });
});
