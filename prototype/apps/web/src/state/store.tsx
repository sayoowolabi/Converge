/**
 * In-memory store for the prototype (DECISIONS D-004).
 *
 * One context holds the mock database, the current role view and the toast
 * queue. It's a thin adapter over the service layer (src/services, ADR 002,
 * ADR 011, D-056): each action calls a service with the demo user as actor,
 * commits the new data if the service succeeds, and returns the result. The
 * services check permission with can() (ADR 008, D-053) and then the guard in
 * domain/rules.ts; on refusal nothing changes and the reason comes back for
 * the UI to show. In Increment 1 each action becomes a call to the matching
 * Express endpoint. Everything resets on reload or via "Reset demo".
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createSeed, DEMO_USER_ID } from "../data/seed";
import { newId } from "../domain/format";
import type { RuleResult, TicketTypeInput } from "../domain/rules";
import type { AttendeeStatus, Db, InteractionKind, Role } from "../domain/types";
import * as bookingService from "../services/bookingService";
import type { BookingRequest } from "../services/bookingService";
import type { Actor, ServiceResult } from "../services/common";
import * as communityService from "../services/communityService";
import * as eventService from "../services/eventService";
import type { EventPatch } from "../services/eventService";
import * as ticketService from "../services/ticketService";

export { holdsTicket } from "../services/communityService";
export { HOLD_MS } from "../services/ticketService";
export type { BookingRequest } from "../services/bookingService";
export type { EventPatch } from "../services/eventService";

export type Result = RuleResult & { id?: string };

export interface Toast {
  id: string;
  text: string;
}

interface Actions {
  setRole(role: Role): void;
  resetDemo(): void;
  toast(text: string): void;
  dismissToast(id: string): void;
  markNotificationsRead(): void;
  logInteraction(kind: InteractionKind, ids: { eventId?: string; venueId?: string }): void;
  toggleSave(eventId: string): boolean;
  reserveTickets(eventId: string, quantities: Record<string, number>): Result;
  payOrder(orderId: string): Result;
  releaseOrder(orderId: string, why: "cancelled" | "expired"): void;
  requestBooking(input: BookingRequest): Result;
  approveBooking(bookingId: string): Result;
  declineBooking(bookingId: string, reason: string): Result;
  confirmBooking(bookingId: string): Result;
  createEventFromBooking(bookingId: string | undefined): Result;
  updateEvent(eventId: string, patch: EventPatch): Result;
  addTicketType(eventId: string, input: TicketTypeInput & { description: string }): Result;
  removeTicketType(ticketTypeId: string): Result;
  publishEvent(eventId: string): Result;
  addPost(eventId: string, body: string, parentId?: string): Result;
  deletePost(postId: string): Result;
  setAttendeeStatus(
    eventId: string,
    patch: Partial<Pick<AttendeeStatus, "attendingAlone" | "openToMessages">>,
  ): Result;
}

export interface Store extends Actions {
  db: Db;
  role: Role;
  userId: string;
  toasts: Toast[];
}

const StoreContext = createContext<Store | null>(null);

const nowIso = () => new Date().toISOString();

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db>(createSeed);
  const [role, setRoleState] = useState<Role>("attendee");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dbRef = useRef(db);
  dbRef.current = db;
  // Actions read the role through a ref so a permission check right after setRole sees the new view.
  const roleRef = useRef(role);

  const actions = useMemo<Actions>(() => {
    const userId = DEMO_USER_ID;
    const get = () => dbRef.current;
    const actor = (): Actor => ({ userId, role: roleRef.current });
    const commit = (next: Db) => {
      dbRef.current = next;
      setDb(next);
    };
    /** Commit a successful service result; pass a refusal straight back to the UI. */
    const run = (r: ServiceResult): Result => {
      if (!r.ok) return r;
      commit(r.db);
      return { ok: true, id: r.result.id };
    };
    const toast = (text: string) => {
      const id = newId("toast");
      setToasts([{ id, text }]); // one at a time, so toasts never stack over content
      window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
    };

    return {
      setRole(next) {
        roleRef.current = next;
        setRoleState(next);
      },
      resetDemo() {
        commit(createSeed());
        roleRef.current = "attendee";
        setRoleState("attendee");
        toast("Demo data reset.");
      },
      toast,
      dismissToast(id) {
        setToasts((t) => t.filter((x) => x.id !== id));
      },
      markNotificationsRead() {
        const s = get();
        if (!s.notifications.some((n) => !n.read)) return;
        commit({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) });
      },
      logInteraction(kind, ids) {
        const s = get();
        commit({ ...s, interactions: [...s.interactions, { userId, kind, ...ids, at: nowIso() }] });
      },
      toggleSave(eventId) {
        const s = get();
        const saved = s.savedEventIds.includes(eventId);
        commit({
          ...s,
          savedEventIds: saved ? s.savedEventIds.filter((id) => id !== eventId) : [...s.savedEventIds, eventId],
          interactions: [...s.interactions, { userId, kind: saved ? "unsave" : "save", eventId, at: nowIso() }],
        });
        return !saved;
      },

      /* ------------------------------------------------------- Ticketing */
      reserveTickets: (eventId, quantities) => run(ticketService.reserveTickets(get(), actor(), { eventId, quantities })),
      payOrder(orderId) {
        const r = ticketService.payOrder(get(), actor(), { orderId });
        // TT3: an expired hold is released straight away, as the hold-expiry job would.
        if (!r.ok && r.code === "TT3") run(ticketService.releaseOrder(get(), { orderId }));
        return run(r);
      },
      releaseOrder(orderId, why) {
        const r = run(ticketService.releaseOrder(get(), { orderId }));
        if (!r.ok) return;
        toast(why === "expired" ? "Your 10-minute hold ended. The tickets were released." : "Order cancelled. The tickets were released.");
      },

      /* -------------------------------------------------------- Bookings */
      requestBooking: (input) => run(bookingService.requestBooking(get(), actor(), input)),
      approveBooking: (bookingId) => run(bookingService.approveBooking(get(), actor(), { bookingId })),
      declineBooking: (bookingId, reason) => run(bookingService.declineBooking(get(), actor(), { bookingId, reason })),
      confirmBooking: (bookingId) => run(bookingService.confirmBooking(get(), actor(), { bookingId })),

      /* ---------------------------------------------------------- Events */
      createEventFromBooking: (bookingId) => run(eventService.createEventFromBooking(get(), actor(), { bookingId })),
      updateEvent: (eventId, patch) => run(eventService.updateEvent(get(), actor(), { eventId, patch })),
      addTicketType: (eventId, input) => run(eventService.addTicketType(get(), actor(), { eventId, ...input })),
      removeTicketType: (ticketTypeId) => run(eventService.removeTicketType(get(), actor(), { ticketTypeId })),
      publishEvent: (eventId) => run(eventService.publishEvent(get(), actor(), { eventId })),

      /* ------------------------------------------------------- Community */
      addPost: (eventId, body, parentId) => run(communityService.addPost(get(), actor(), { eventId, body, parentId })),
      deletePost: (postId) => run(communityService.deletePost(get(), actor(), { postId })),
      setAttendeeStatus: (eventId, patch) => run(communityService.setAttendeeStatus(get(), actor(), { eventId, patch })),
    };
  }, []);

  // Release holds whose 10 minutes are up (TT3), even if the checkout page isn't open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const expired = dbRef.current.orders.filter((o) => o.status === "Reserved" && Date.now() >= o.holdExpiresAtMs);
      expired.forEach((o) => actions.releaseOrder(o.id, "expired"));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [actions]);

  const value = useMemo<Store>(
    () => ({ db, role, userId: DEMO_USER_ID, toasts, ...actions }),
    [db, role, toasts, actions],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside <StoreProvider>");
  return store;
}

/* ------------------------------------------------------------ Selectors */

export function useEventView(eventId: string | undefined) {
  const { db } = useStore();
  return useMemo(() => {
    const event = db.events.find((e) => e.id === eventId);
    if (!event) return undefined;
    const venue = db.venues.find((v) => v.id === event.venueId)!;
    const stop = db.stops.find((s) => s.id === venue.nearestStopId)!;
    const organiser = db.users.find((u) => u.id === event.organiserId)!;
    const ticketTypes = db.ticketTypes.filter((t) => t.eventId === event.id);
    const going = ticketTypes.reduce((n, t) => n + t.quantitySold, 0);
    const fromCents = ticketTypes.length ? Math.min(...ticketTypes.map((t) => t.priceCents)) : 0;
    return { event, venue, stop, organiser, ticketTypes, going, fromCents };
  }, [db, eventId]);
}

export type EventView = NonNullable<ReturnType<typeof useEventView>>;
