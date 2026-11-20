/**
 * Shared shapes for the service layer (ADR 002, ADR 011, DECISIONS D-056).
 *
 * Each service function stands in for an Express service: it takes the
 * current data, the actor and the request input, runs the RBAC check
 * (ADR 008) and then the domain guard, and returns the new data without
 * touching React. In Increment 1 the same functions run on the server, with
 * `db` replaced by Drizzle queries and `env` by the real clock and UUIDs.
 *
 *   (db, actor, input, env) → { ok: true, db: next, result } | RuleResult failure
 *
 * `env` holds everything impure (clock, ids, random tokens), so the functions
 * are pure for a given env and unit tests pass a fixed one.
 */
import { DEMO_NOW, newId, randomToken } from "../domain/format";
import { can, type Action, type PermissionContext } from "../domain/permissions";
import type { RuleResult } from "../domain/rules";
import type { Db, Notification, Role } from "../domain/types";

/** Who is making the request. In the real API: the verified token's user plus their active role. */
export interface Actor {
  userId: string;
  role: Role;
}

export interface ServiceEnv {
  /** Real wall-clock epoch ms (the 10-minute hold uses the real clock, D-024). */
  nowMs(): number;
  nowIso(): string;
  /** Booking history stamp: the demo's date with the real time of day. */
  demoStamp(): string;
  newId(prefix: string): string;
  token(bytes?: number): string;
}

export const realEnv: ServiceEnv = {
  nowMs: () => Date.now(),
  nowIso: () => new Date().toISOString(),
  demoStamp() {
    const real = new Date();
    const d = new Date(DEMO_NOW);
    d.setUTCHours(real.getUTCHours(), real.getUTCMinutes(), real.getUTCSeconds());
    return d.toISOString();
  },
  newId,
  token: randomToken,
};

export type Failure = Extract<RuleResult, { ok: false }>;

export type ServiceResult<R = { id: string }> = { ok: true; db: Db; result: R } | Failure;

export const success = <R>(db: Db, result: R): ServiceResult<R> => ({ ok: true, db, result });

export const notFound = (title = "Not found", reason = ""): Failure => ({ ok: false, code: "404", title, reason });

/** RBAC first (ADR 008, D-053): the role picks the matrix row, ownership is checked against the user. */
export function authorise(actor: Actor, action: Action, ctx?: Omit<PermissionContext, "userId">): RuleResult {
  return can(actor.role, action, ctx && { userId: actor.userId, ...ctx });
}

/** A notification for the demo user's inbox, tagged with the role view it belongs to. */
export function notification(
  env: ServiceEnv,
  userId: string,
  text: string,
  forRole: Role,
  link?: string,
): Notification {
  return { id: env.newId("n"), userId, text, link, forRole, at: env.nowIso(), read: false };
}
