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

## 2026-12-21: venues location check and schema name

**Asked:** Add a check that a published venue has a location, and fix the schema name.

**Changed:**
- apps/api/src/db/schema/venues.ts: added the published_has_location check and renamed the Postgres schema from venuesSchema to venues to match drizzle.config.ts. Sayo had written the rest of the table at that point, including the archived_status_matches check.

**Checked:**
- pnpm typecheck passes for shared, api and web.
- Ran the exported SQL in local Postgres inside a rolled-back transaction. Both checks accepted valid rows and rejected invalid ones.
- Found that drizzle-kit export quotes geography(Point, 4326), which Postgres rejects. The quotes were removed for the test and need removing from the generated migration before it is applied.

## 2026-12-21: venues schema (Claude on the web)

**Asked:** A plan to finish issue 3, how to check and apply a migration, and reviews of the venues and venue_members tables.

**Changed:**
- apps/api/src/db/schema/venues.ts: Sayo wrote the venues table and revised it after AI review. The AI wrote the GiST index, the location_source_matches check and the first version of venue_members, using the columns in Sayo's ERD.
- docs/DECISIONS.md: 21st December entries, drafted by AI and edited by Sayo.

**Checked:** pnpm typecheck passes. The venues migration has not been generated or run yet.
