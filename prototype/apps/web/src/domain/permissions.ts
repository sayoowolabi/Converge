/**
 * Role-based access control for the prototype (ADR 008, FR 3).
 *
 * Identity is delegated (Supabase Auth in the real system); authorisation is
 * ours. `can(role, action, ctx)` is the stand-in for the Express RBAC
 * middleware plus the service-level ownership check (DECISIONS D-053):
 *
 * - The **role** decides which matrix row applies. The demo user holds three
 *   roles, so the current role view is passed in.
 * - **Ownership and scope** are checked against the **user** (`ctx.userId`),
 *   never the role, so switching view never grants access to someone else's
 *   venue or event.
 * - Called **without** `ctx`, it answers the role-level question only ("may an
 *   organiser publish events at all?"), like route middleware before the
 *   resource is loaded. Called **with** `ctx`, `O` and `S` rows also run the
 *   ownership or scope check, like the service once it has the row.
 *
 * Store actions call `can(...)` before the domain guard in rules.ts. A denial
 * changes nothing and returns the same RuleResult shape with code "RBAC".
 *
 * Access levels, from the RBAC matrix:
 *   Y  allowed
 *   O  own resources only (ownership check on ctx)
 *   S  scoped (e.g. holds a ticket for this event; the booking is for my venue)
 *   A  admin: allowed on any resource
 *   -  denied
 */
import type { RuleResult } from "./rules";
import type { AppRole } from "./types";

/** "guest" is someone not signed in; the rest are AppRole (class diagram). */
export type PermissionRole = "guest" | AppRole;

export const PERMISSION_ROLES: PermissionRole[] = ["guest", "attendee", "organiser", "venueOperator", "admin"];

/** One action per RBAC matrix row the prototype has. The community row is split so admin can view but not post. */
export type Action =
  | "venue.search"
  | "booking.request"
  | "booking.view"
  | "booking.decide"
  | "event.create"
  | "event.edit"
  | "event.publish"
  | "ticketType.configure"
  | "event.browse"
  | "ticket.purchase"
  | "ticket.viewOwn"
  | "community.view"
  | "community.participate"
  | "post.deleteOwn"
  | "analytics.view";

export type AccessLevel = "Y" | "O" | "S" | "A" | "-";

/** Facts about the resource, loaded by the caller. Ownership is always against `userId`. */
export interface PermissionContext {
  userId: string;
  /** Owner of the resource: the booking's or event's organiser, the post's author. */
  ownerId?: string;
  /** venue_members of the venue the resource belongs to. */
  venueMemberIds?: string[];
  /** Does the user hold a Paid or Checked In ticket for this event? (FR 58) */
  holdsTicket?: boolean;
}

/*                                            guest attendee organiser venueOp admin */
const MATRIX: Record<Action, [AccessLevel, AccessLevel, AccessLevel, AccessLevel, AccessLevel]> = {
  "venue.search":          ["-", "-", "Y", "Y", "Y"],
  "booking.request":       ["-", "-", "Y", "-", "-"],
  "booking.view":          ["-", "-", "O", "S", "A"],
  "booking.decide":        ["-", "-", "-", "O", "-"],
  "event.create":          ["-", "-", "O", "-", "-"],
  "event.edit":            ["-", "-", "O", "-", "A"],
  "event.publish":         ["-", "-", "O", "-", "A"],
  "ticketType.configure":  ["-", "-", "O", "-", "-"],
  "event.browse":          ["Y", "Y", "Y", "Y", "Y"],
  "ticket.purchase":       ["-", "Y", "Y", "Y", "-"],
  "ticket.viewOwn":        ["-", "O", "O", "O", "-"],
  "community.view":        ["-", "S", "S", "S", "A"],
  "community.participate": ["-", "S", "S", "S", "-"],
  "post.deleteOwn":        ["-", "O", "O", "O", "-"],
  "analytics.view":        ["-", "-", "O", "S", "A"],
};

interface Check {
  test: (ctx: PermissionContext) => boolean;
  /** Completes "You can only <action> …". */
  why: string;
}

const ownsResource: Check = { test: (c) => c.ownerId === c.userId, why: "that you own" };
const managesVenue: Check = {
  test: (c) => c.venueMemberIds?.includes(c.userId) ?? false,
  why: "for venues you manage",
};
const ticketHolderOrOrganiser: Check = {
  test: (c) => c.holdsTicket === true || c.ownerId === c.userId,
  why: "if you hold a ticket for this event or organise it",
};

/** What O and S mean for each row (defaults to ownsResource). */
const CHECKS: Partial<Record<Action, { O?: Check; S?: Check }>> = {
  "booking.view": { O: ownsResource, S: managesVenue },
  "booking.decide": { O: managesVenue },
  "community.view": { S: ticketHolderOrOrganiser },
  "community.participate": { S: ticketHolderOrOrganiser },
  "analytics.view": { O: ownsResource, S: managesVenue },
};

const ACTION_TEXT: Record<Action, string> = {
  "venue.search": "search venues",
  "booking.request": "request venue bookings",
  "booking.view": "view booking requests",
  "booking.decide": "approve or decline booking requests",
  "event.create": "create events",
  "event.edit": "edit events",
  "event.publish": "publish events",
  "ticketType.configure": "set up ticket types",
  "event.browse": "browse events",
  "ticket.purchase": "buy tickets",
  "ticket.viewOwn": "view tickets",
  "community.view": "view this community",
  "community.participate": "post in this community",
  "post.deleteOwn": "delete posts",
  "analytics.view": "view analytics",
};

const ROLE_TEXT: Record<PermissionRole, string> = {
  guest: "a guest",
  attendee: "an attendee",
  organiser: "an organiser",
  venueOperator: "a venue operator",
  admin: "an admin",
};

export function accessLevel(role: PermissionRole, action: Action): AccessLevel {
  return MATRIX[action][PERMISSION_ROLES.indexOf(role)];
}

const allow: RuleResult = { ok: true };

export function can(role: PermissionRole, action: Action, ctx?: PermissionContext): RuleResult {
  const level = accessLevel(role, action);
  if (level === "-") {
    return {
      ok: false,
      code: "RBAC",
      title: "Not available in this view",
      reason: `As ${ROLE_TEXT[role]} you can't ${ACTION_TEXT[action]}.`,
    };
  }
  if (level === "Y" || level === "A" || !ctx) return allow;
  const check = CHECKS[action]?.[level] ?? ownsResource;
  if (check.test(ctx)) return allow;
  return {
    ok: false,
    code: "RBAC",
    title: level === "S" ? "Not open to you" : "Not yours",
    reason: `You can only ${ACTION_TEXT[action]} ${check.why}.`,
  };
}

