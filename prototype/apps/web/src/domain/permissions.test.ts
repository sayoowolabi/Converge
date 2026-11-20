/**
 * Unit tests for the RBAC module (ADR 008, FR 3, NFR 28).
 *
 * The expected matrix is transcribed here separately from permissions.ts, so a
 * typo in either one fails a test. Each action is tested for each role at
 * role level (no ctx), then the O and S rows are tested with ownership and
 * scope contexts. Ownership is always against the user, never the role view.
 */
import { describe, expect, it } from "vitest";
import { can, PERMISSION_ROLES, type Action, type PermissionContext, type PermissionRole } from "./permissions";

const ME = "u-me";
const SOMEONE = "u-someone";

/* Guest / Attendee / Organiser / Venue Operator / Admin, from the RBAC matrix. */
const EXPECTED: Record<Action, string> = {
  "venue.search": "- - Y Y Y",
  "booking.request": "- - Y - -",
  "booking.view": "- - O S A",
  "booking.decide": "- - - O -",
  "event.create": "- - O - -",
  "event.edit": "- - O - A",
  "event.publish": "- - O - A",
  "ticketType.configure": "- - O - -",
  "event.browse": "Y Y Y Y Y",
  "ticket.purchase": "- Y Y Y -",
  "ticket.viewOwn": "- O O O -",
  "community.view": "- S S S A",
  "community.participate": "- S S S -",
  "post.deleteOwn": "- O O O -",
  "analytics.view": "- - O S A",
};

const roleLevelCases = (Object.keys(EXPECTED) as Action[]).flatMap((action) =>
  EXPECTED[action].split(" ").map((level, i) => [action, PERMISSION_ROLES[i], level] as const),
);

describe("can(): role level, one case per role per action", () => {
  it.each(roleLevelCases)("%s as %s (%s)", (action, role, level) => {
    const r = can(role, action);
    expect(r.ok).toBe(level !== "-");
    if (!r.ok) expect(r.code).toBe("RBAC");
  });
});

const ctx = (over: Partial<PermissionContext>): PermissionContext => ({ userId: ME, ...over });

describe("can(): ownership (O) and scope (S) with a context", () => {
  it.each<[string, PermissionRole, Action, PermissionContext, boolean]>([
    // Bookings
    ["an operator can approve a booking for a venue they manage", "venueOperator", "booking.decide", ctx({ venueMemberIds: [ME] }), true],
    ["an operator cannot approve a booking for a venue they don't own", "venueOperator", "booking.decide", ctx({ venueMemberIds: [SOMEONE] }), false],
    ["an operator who requested the booking still can't decide it for someone else's venue", "venueOperator", "booking.decide", ctx({ ownerId: ME, venueMemberIds: [SOMEONE] }), false],
    ["an organiser can view their own booking request", "organiser", "booking.view", ctx({ ownerId: ME }), true],
    ["an organiser cannot view another organiser's booking request", "organiser", "booking.view", ctx({ ownerId: SOMEONE }), false],
    ["an operator can view a request for their venue", "venueOperator", "booking.view", ctx({ ownerId: SOMEONE, venueMemberIds: [ME] }), true],
    ["an operator cannot view a request for another venue", "venueOperator", "booking.view", ctx({ ownerId: SOMEONE, venueMemberIds: [SOMEONE] }), false],
    ["an admin can view any booking request", "admin", "booking.view", ctx({ ownerId: SOMEONE, venueMemberIds: [SOMEONE] }), true],
    // Events
    ["an organiser can create an event from their own booking", "organiser", "event.create", ctx({ ownerId: ME }), true],
    ["an organiser cannot create an event from someone else's booking", "organiser", "event.create", ctx({ ownerId: SOMEONE }), false],
    ["an organiser can edit their own event", "organiser", "event.edit", ctx({ ownerId: ME }), true],
    ["an organiser cannot edit someone else's event", "organiser", "event.edit", ctx({ ownerId: SOMEONE }), false],
    ["an admin can edit any event", "admin", "event.edit", ctx({ ownerId: SOMEONE }), true],
    ["an organiser cannot publish someone else's event", "organiser", "event.publish", ctx({ ownerId: SOMEONE }), false],
    ["an organiser cannot set up ticket types on someone else's event", "organiser", "ticketType.configure", ctx({ ownerId: SOMEONE }), false],
    ["an organiser can set up ticket types on their own event", "organiser", "ticketType.configure", ctx({ ownerId: ME }), true],
    // Tickets
    ["an attendee can view their own tickets", "attendee", "ticket.viewOwn", ctx({ ownerId: ME }), true],
    ["an attendee cannot view someone else's tickets", "attendee", "ticket.viewOwn", ctx({ ownerId: SOMEONE }), false],
    // Community
    ["an attendee with a ticket can post in a community", "attendee", "community.participate", ctx({ ownerId: SOMEONE, holdsTicket: true }), true],
    ["an attendee without a ticket cannot post in a community", "attendee", "community.participate", ctx({ ownerId: SOMEONE, holdsTicket: false }), false],
    ["an attendee without a ticket cannot view a community", "attendee", "community.view", ctx({ ownerId: SOMEONE, holdsTicket: false }), false],
    ["the event's organiser can post without a ticket", "organiser", "community.participate", ctx({ ownerId: ME, holdsTicket: false }), true],
    ["an organiser of a different event without a ticket cannot post", "organiser", "community.participate", ctx({ ownerId: SOMEONE, holdsTicket: false }), false],
    ["a venue operator with a ticket can post", "venueOperator", "community.participate", ctx({ ownerId: SOMEONE, holdsTicket: true }), true],
    ["the event's organiser can post while in attendee view (checked against the user)", "attendee", "community.participate", ctx({ ownerId: ME }), true],
    ["an admin can view any community", "admin", "community.view", ctx({ ownerId: SOMEONE, holdsTicket: false }), true],
    ["an admin cannot post in a community (view only)", "admin", "community.participate", ctx({ ownerId: SOMEONE, holdsTicket: true }), false],
    ["a user can delete their own post", "attendee", "post.deleteOwn", ctx({ ownerId: ME }), true],
    ["a user cannot delete someone else's post", "attendee", "post.deleteOwn", ctx({ ownerId: SOMEONE }), false],
    ["an organiser cannot delete an attendee's post in their community", "organiser", "post.deleteOwn", ctx({ ownerId: SOMEONE }), false],
    // Analytics
    ["an organiser can view analytics for their own events", "organiser", "analytics.view", ctx({ ownerId: ME }), true],
    ["an organiser cannot view another organiser's analytics", "organiser", "analytics.view", ctx({ ownerId: SOMEONE }), false],
    ["an operator can view analytics for a venue they manage", "venueOperator", "analytics.view", ctx({ venueMemberIds: [ME] }), true],
    ["an operator cannot view analytics for another venue", "venueOperator", "analytics.view", ctx({ venueMemberIds: [SOMEONE] }), false],
    // Y rows ignore ownership
    ["anyone signed in as attendee can buy tickets regardless of context", "attendee", "ticket.purchase", ctx({ ownerId: SOMEONE }), true],
    ["a guest can browse events", "guest", "event.browse", ctx({}), true],
    // "-" rows deny even with matching ownership
    ["a guest cannot buy tickets", "guest", "ticket.purchase", ctx({ ownerId: ME }), false],
    ["an attendee cannot request a venue booking", "attendee", "booking.request", ctx({ ownerId: ME }), false],
    ["an organiser cannot approve bookings, even at a venue they manage", "organiser", "booking.decide", ctx({ venueMemberIds: [ME] }), false],
  ])("%s", (_name, role, action, c, expected) => {
    expect(can(role, action, c).ok).toBe(expected);
  });
});

describe("can(): denial shape matches RuleResult for BlockedNotice", () => {
  it("role denial", () => {
    expect(can("attendee", "booking.decide")).toEqual({
      ok: false,
      code: "RBAC",
      title: "Not available in this view",
      reason: "As an attendee you can't approve or decline booking requests.",
    });
  });

  it("ownership denial", () => {
    expect(can("venueOperator", "booking.decide", ctx({ venueMemberIds: [SOMEONE] }))).toEqual({
      ok: false,
      code: "RBAC",
      title: "Not yours",
      reason: "You can only approve or decline booking requests for venues you manage.",
    });
  });

  it("scope denial", () => {
    expect(can("attendee", "community.participate", ctx({ holdsTicket: false }))).toEqual({
      ok: false,
      code: "RBAC",
      title: "Not open to you",
      reason: "You can only post in this community if you hold a ticket for this event or organise it.",
    });
  });
});
