# AI log

## 2026-12-17: add drizzle-kit to the API

**Asked:** Running a db script failed with "'drizzle-kit' is not recognized as an internal or external command".

**Cause:** The db:generate, db:migrate and db:studio scripts in apps/api/package.json call drizzle-kit, but only drizzle-orm was installed.

**Changed:**
- apps/api/package.json: added drizzle-kit 0.31.11 as a dev dependency. It is the migration CLI that pairs with drizzle-orm 0.45 (ADR 005). Nothing else in the repo can generate or apply Drizzle migrations.
- pnpm-lock.yaml: updated by pnpm.

**Process note:** The package was added without asking first, which goes against the CLAUDE.md rule on adding packages. Sayo reviewed it afterwards and kept it.

**Checked:** drizzle-kit --version reports drizzle-kit 0.31.11 with drizzle-orm 0.45.4. pnpm typecheck passes for shared, api and web.

## 2026-12-17: accounts schema review fixes

**Asked:** Review the check constraint on users, add the code for the agreed decisions, and record suggestions and decisions in DECISIONS.md.

**Changed:**
- apps/api/src/db/schema/accounts.ts: user_roles.user_id now uses ON DELETE RESTRICT explicitly. Fixed the import comment and a typo.
- apps/api/src/db/schema/index.ts: re-exports accounts so drizzle-kit finds the tables. venues is left out until it has content.
- docs/DECISIONS.md: 17th December entries for Sayo's decisions and the AI suggestions.

**Checked:**
- Tested the deleted_status_matches check in local Postgres inside a rolled-back transaction: valid rows accepted, a deleted status without deleted_at rejected.
- Reviewed the output of drizzle-kit export --sql.
- pnpm typecheck passes for shared and api. Web fails at App.tsx line 3 because of the earlier bookingStatuses rename.
