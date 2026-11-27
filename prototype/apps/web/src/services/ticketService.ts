/**
 * Ticketing service (FR 46–FR 49; ticket state table TT1–TT3, TX1, TX2).
 * Stand-in for the Express ticketing module (ADR 002, D-056).
 */
import { canPay, canReserve, remaining } from "../domain/rules";
import type { Db, TicketType } from "../domain/types";
import { authorise, notFound, notification, realEnv, success, type Actor, type ServiceEnv, type ServiceResult } from "./common";

export const HOLD_MS = 10 * 60 * 1000;

export interface StockLine {
  ticketTypeId: string;
  quantity: number;
}

/**
 * ADR 006: the conditional decrement that makes overselling impossible. It
 * stands in for one transaction with one conditional UPDATE per line:
 *
 *   BEGIN;
 *   UPDATE ticketing.ticket_types
 *      SET quantity_sold = quantity_sold + $qty
 *    WHERE id = $ticket_type_id
 *      AND quantity_sold + $qty <= quantity_total
 *   RETURNING id;                 -- no row returned → sold out → ROLLBACK
 *   ... (repeat per line) ...
 *   COMMIT;                       -- backed by CHECK (quantity_sold <= quantity_total)
 *
 * It's all or nothing: if any line can't be taken, no line is, and it returns
 * null. It reads the stock as it is at the moment of the write, not as the
 * buyer saw it, so a stale view can never oversell. canReserve (TX2) runs
 * first only to give a clear message.
 */
export function reserveStock(ticketTypes: TicketType[], lines: StockLine[]): TicketType[] | null {
  // Each line is applied to the result of the one before, like successive UPDATEs in one transaction,
  // so two lines for the same ticket type can't each fit separately and oversell together.
  let next = ticketTypes;
  for (const line of lines) {
    const row = next.find((tt) => tt.id === line.ticketTypeId);
    if (!row || line.quantity < 1 || row.quantitySold + line.quantity > row.quantityTotal) return null; // ROLLBACK
    next = next.map((tt) => (tt.id === row.id ? { ...tt, quantitySold: tt.quantitySold + line.quantity } : tt));
  }
  return next;
}

export interface ReserveInput {
  eventId: string;
  /** Quantity per ticket type id. */
  quantities: Record<string, number>;
}

/** POST /events/:id/orders: TT1 Reserve. Holds count against stock at once (FR 48). */
export function reserveTickets(db: Db, actor: Actor, input: ReserveInput, env: ServiceEnv = realEnv): ServiceResult {
  const { eventId, quantities } = input;
  const event = db.events.find((e) => e.id === eventId);
  if (!event) return notFound("Event not found", "This event no longer exists.");
  const permitted = authorise(actor, "ticket.purchase");
  if (!permitted.ok) return permitted;
  const lines = db.ticketTypes
    .filter((tt) => tt.eventId === eventId)
    .map((ticketType) => ({ ticketType, quantity: quantities[ticketType.id] ?? 0 }))
    .filter((l) => l.quantity > 0);
  const check = canReserve(event, lines);
  if (!check.ok) return check;
  // The hold counts against stock straight away, so two buyers can't take the last ticket (FR 48, ADR 006).
  const stock = reserveStock(
    db.ticketTypes,
    lines.map((l) => ({ ticketTypeId: l.ticketType.id, quantity: l.quantity })),
  );
  if (!stock) {
    return {
      ok: false,
      code: "TX2",
      title: "Not enough tickets left",
      reason: "Someone else has just taken the last of these tickets. Nothing was reserved.",
    };
  }
  const orderId = env.newId("o");
  const subtotal = lines.reduce((n, l) => n + l.quantity * l.ticketType.priceCents, 0);
  const tickets = lines.flatMap((l) =>
    Array.from({ length: l.quantity }, () => ({
      id: env.newId("t"),
      orderId,
      eventId,
      ticketTypeId: l.ticketType.id,
      holderId: actor.userId,
      qrToken: env.token(),
      status: "Reserved" as const,
    })),
  );
  return success(
    {
      ...db,
      ticketTypes: stock,
      orders: [
        ...db.orders,
        {
          id: orderId,
          userId: actor.userId,
          eventId,
          lines: lines.map((l) => ({
            ticketTypeId: l.ticketType.id,
            quantity: l.quantity,
            unitPriceCents: l.ticketType.priceCents,
          })),
          subtotalCents: subtotal,
          discountCents: 0,
          feeCents: 0,
          totalCents: subtotal,
          status: "Reserved",
          createdAt: env.nowIso(),
          holdExpiresAtMs: env.nowMs() + HOLD_MS,
        },
      ],
      tickets: [...db.tickets, ...tickets],
    },
    { id: orderId },
  );
}

/**
 * POST /orders/:id/pay: TT2 Pay (in the real system, confirmed by the Stripe
 * test-mode webhook, processed exactly once, NFR 14). ET5: the event becomes
 * Sold Out when nothing is left. ADR 006 orders this as reserve first, confirm
 * on payment: `UPDATE ticketing.orders SET status = 'paid' WHERE id = $1 AND
 * status = 'reserved' AND hold_expires_at > now()`, where no row means TT3.
 * A TT3 refusal is returned as is; the caller releases the expired hold with
 * releaseOrder, as the hold-expiry job would.
 */
export function payOrder(db: Db, actor: Actor, input: { orderId: string }, env: ServiceEnv = realEnv): ServiceResult {
  const { orderId } = input;
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return notFound("Order not found", "This order no longer exists.");
  const permitted = authorise(actor, "ticket.purchase");
  if (!permitted.ok) return permitted;
  const check = canPay(order, env.nowMs());
  if (!check.ok) return check;
  const event = db.events.find((e) => e.id === order.eventId)!;
  const soldOut = db.ticketTypes.filter((tt) => tt.eventId === event.id).every((tt) => remaining(tt) === 0);
  const qty = order.lines.reduce((n, l) => n + l.quantity, 0);
  return success(
    {
      ...db,
      orders: db.orders.map((o) =>
        o.id === orderId ? { ...o, status: "Paid", paymentRef: `pi_test_${env.token(8)}` } : o,
      ),
      tickets: db.tickets.map((t) => (t.orderId === orderId ? { ...t, status: "Paid" } : t)),
      events: db.events.map((e) => (e.id === event.id && soldOut ? { ...e, status: "Sold Out" } : e)),
      interactions: [...db.interactions, { userId: actor.userId, kind: "purchase", eventId: event.id, at: env.nowIso() }],
      notifications: [
        notification(
          env,
          actor.userId,
          `You're going! ${qty} ticket${qty > 1 ? "s" : ""} for ${event.title} are in My tickets.`,
          "attendee",
          "/tickets",
        ),
        ...db.notifications,
      ],
    },
    { id: orderId },
  );
}

/**
 * POST /orders/:id/release (the buyer cancels) and the hold-expiry job (TT3).
 * Returns the held stock; ET6: a Sold Out event goes back to Published. Not
 * permission-checked: expiry is a system action (D-053). In SQL:
 * `UPDATE ticketing.orders SET status = 'released' WHERE id = $1 AND status =
 * 'reserved'`, then `quantity_sold = quantity_sold - $qty` per line, in one
 * transaction.
 */
export function releaseOrder(db: Db, input: { orderId: string }): ServiceResult {
  const order = db.orders.find((o) => o.id === input.orderId);
  if (!order) return notFound("Order not found", "This order no longer exists.");
  if (order.status !== "Reserved") {
    return { ok: false, code: "TX-RELEASE", title: "Nothing to release", reason: `This order is ${order.status}.` };
  }
  return success(
    {
      ...db,
      ticketTypes: db.ticketTypes.map((tt) => {
        const line = order.lines.find((l) => l.ticketTypeId === tt.id);
        return line ? { ...tt, quantitySold: Math.max(0, tt.quantitySold - line.quantity) } : tt;
      }),
      events: db.events.map((e) =>
        e.id === order.eventId && e.status === "Sold Out" ? { ...e, status: "Published" as const } : e,
      ),
      orders: db.orders.map((o) => (o.id === order.id ? { ...o, status: "Released" as const } : o)),
      tickets: db.tickets.map((t) => (t.orderId === order.id ? { ...t, status: "Released" as const } : t)),
    },
    { id: order.id },
  );
}
