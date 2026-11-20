/**
 * Community service (FR 58–FR 60). Stand-in for the Express communities
 * module (ADR 002, D-056). In the real system a saved post is followed by a
 * Supabase Realtime "new message" notice and clients refetch (ADR 009).
 */
import type { AttendeeStatus, Db } from "../domain/types";
import { authorise, notFound, realEnv, success, type Actor, type ServiceEnv, type ServiceResult } from "./common";

/** Does the user hold a Paid or Checked In ticket for this event? (FR 58 gate) */
export function holdsTicket(db: Db, userId: string, eventId: string): boolean {
  return db.tickets.some(
    (t) => t.eventId === eventId && t.holderId === userId && (t.status === "Paid" || t.status === "Checked In"),
  );
}

function participate(db: Db, actor: Actor, eventId: string) {
  const event = db.events.find((e) => e.id === eventId);
  if (!event) return notFound();
  return authorise(actor, "community.participate", {
    ownerId: event.organiserId,
    holdsTicket: holdsTicket(db, actor.userId, eventId),
  });
}

/** POST /events/:id/posts (FR 59). */
export function addPost(
  db: Db,
  actor: Actor,
  input: { eventId: string; body: string; parentId?: string },
  env: ServiceEnv = realEnv,
): ServiceResult {
  const permitted = participate(db, actor, input.eventId);
  if (!permitted.ok) return permitted;
  const body = input.body.trim();
  if (!body) return { ok: false, code: "POST", title: "Write something first", reason: "Your post is empty." };
  const id = env.newId("p");
  return success(
    {
      ...db,
      posts: [
        ...db.posts,
        { id, eventId: input.eventId, authorId: actor.userId, parentId: input.parentId, body, createdAt: env.nowIso() },
      ],
    },
    { id },
  );
}

/** DELETE /posts/:id: own posts only. Replies go with it. */
export function deletePost(db: Db, actor: Actor, input: { postId: string }): ServiceResult {
  const post = db.posts.find((p) => p.id === input.postId);
  if (!post) return notFound();
  const permitted = authorise(actor, "post.deleteOwn", { ownerId: post.authorId });
  if (!permitted.ok) return permitted;
  return success({ ...db, posts: db.posts.filter((p) => p.id !== post.id && p.parentId !== post.id) }, { id: post.id });
}

/** PUT /events/:id/attendee-status: "I'm coming on my own" joins the community list (FR 60). */
export function setAttendeeStatus(
  db: Db,
  actor: Actor,
  input: { eventId: string; patch: Partial<Pick<AttendeeStatus, "attendingAlone" | "openToMessages">> },
): ServiceResult {
  const { eventId, patch } = input;
  const permitted = participate(db, actor, eventId);
  if (!permitted.ok) return permitted;
  const mine = (a: AttendeeStatus) => a.eventId === eventId && a.userId === actor.userId;
  const next: AttendeeStatus = {
    eventId,
    userId: actor.userId,
    attendingAlone: false,
    openToMessages: false,
    ...db.attendeeStatus.find(mine),
    ...patch,
  };
  return success({ ...db, attendeeStatus: [...db.attendeeStatus.filter((a) => !mine(a)), next] }, { id: eventId });
}
