# Decisions made by me:
#### 14th December
- pnpm workspaces with no Turborepo or Nx, because three packages and one developer
- don't need build caching
- shared used straight from its TypeScript source, with no build step
- the Drizzle schema kept in apps/api, so the clients can't import database code (ADR 011)
- the prototype frozen in prototype/ as its own pnpm root, with reused code copied across
- the API bundled for its Docker image

#### 16th December 
- The project will use Postgres 17 instead of 16 to align with Supabase which now uses 17.

Things that need to be addressed in Issue #3:
1. Rename the auth schema to accounts. The current ERD puts users in a Postgres schema called auth, but Supabase already uses a schema called auth for its own sign in tables (auth.users and others). 

2. Drop password_hash from users. Supabase Auth stores passwords (ADR 008), so Converge never sees one. users.id should be the same UUID that Supabase Auth gives the user, so it doesn't get a random default.

3. Add venue_members now. It isn't in the issue, but issue 4 needs to record who owns a venue, and the RBAC check in week 10 ("operator of venue X") depends on it. It's a small table: venue, user and role (owner, manager or staff).

#### 17th December
Decisions on the accounts schema (apps/api/src/db/schema/accounts.ts):

- Keep both status and deleted_at on users, with a check constraint called deleted_status_matches so they can't disagree. A user's status is deleted exactly when deleted_at is set.
- Leave the settings column out until there is a real setting to store. It will be added with a Zod schema in shared at the same time.
- Users are never hard-deleted. The deletion service (not part of issue 3) will overwrite the email with something like deleted-[user id]@invalid, clear the name, bio and avatar, set the status to deleted and fill in deleted_at, and delete the person from Supabase Auth. This frees the email for a new sign up and covers GDPR erasure.
- user_roles.user_id uses ON DELETE RESTRICT, not cascade. Since users are anonymised, a hard delete failing is a safety net, and cascade would remove it.
- Drop email_verified_at. Supabase Auth already stores this.
- Drop last_login_at for now. It can come back if a feature needs it.
- Open question for my supervisor: personalisation_enabled defaults to true. FR 45 ("turn off personalisation", Should) lets users turn it off, and the ML design says users who turn it off get popularity and distance only and are excluded from training. I want to discuss whether an opt-out default is legal under GDPR, or whether it has to be opt-in. 

# Decions suggested by AI
#### 17th December
From the review of the accounts schema:

- Move the user status list into shared as userStatuses, as CLAUDE.md requires for status lists. Accepted.
- bookingStatuses in shared uses PascalCase ("Pending"), but database enum values must be snake_case. Accepted: changed to snake_case.
- updated_at is only set on insert. Accepted: added $onUpdate, and kept defaultNow so inserts outside Drizzle (psql, seeds, tests) don't fail the NOT NULL.
- status and deleted_at can disagree. Accepted as a check constraint, tested against local Postgres: a deleted status without deleted_at is rejected.
- A soft-deleted user keeps their email under the UNIQUE constraint, which blocks re-sign-up and conflicts with GDPR. Accepted as anonymise-on-delete.
- Notes for the deletion service: anonymise in Postgres first, then delete from Supabase Auth, since the Supabase call can't be in the same transaction. The auth middleware (ADR 008) must reject users whose status is deleted or suspended, because a deleted user's token stays valid until Supabase removes them.
- personalisation_enabled defaulting to true may not count as consent under GDPR. Taken to the supervisor.
- Drop columns that copy Supabase Auth (email_verified_at, last_login_at). Accepted.
- Decide ON DELETE for user_roles.user_id. Cascade was rejected. Accepted writing restrict explicitly so the choice is visible in the code.
- Give settings a type with Drizzle's $type and a Zod schema. Column left out instead until it's needed.
- Re-export the schema files from schema/index.ts so drizzle-kit can find the tables. Accepted. venues.ts is not exported yet because it is empty.