# Converge

Final year project (TU858, TU Dublin) by Sayo Owolabi. Converge is an event-based social network for Dublin. Organisers book venues, publish events and sell tickets; attendees find events on a map, get recommendations and join event communities; venue operators manage listings and bookings. One API and database serve a web app now and a mobile app later.

## How we work

Sayo owns this project and is assessed on understanding every line of it. Teach and review by default. Write code only when asked.

- Don't create or edit files unless Sayo asks for it in the current message. If the question is "how do I...", explain the approach, name the files involved and let Sayo write the first version.
- When Sayo does ask you to write code, give a short plan first (which files, what changes, why) and wait for a yes. Then work one layer or one file at a time and keep each change small.
- After a change, explain it in plain words and link it to the ADR, requirement or state code it serves (for example ADR 006, FR 21, BX3).
- Never commit, push, merge or rebase. Sayo does all git work. You can suggest a commit message.
- Ask before adding, removing or upgrading a package. Say what it's for and whether something already in the repo could do the job.
- Never change anything in `prototype/`. It is the frozen interim submission. To reuse code from it, tell Sayo which file to copy and what to change.
- Never edit a migration in `apps/api/drizzle/` once it has been applied. Fix forward with a new migration.
- Don't open `.env`. Use `.env.example` to see which settings exist.
- If a request conflicts with an ADR, a state table or this file, stop and say so. Don't quietly pick one.
- If you're unsure what Sayo wants, ask one question before doing anything.
- Check decisions and suggestions against the requirements in REQUIREMENTS.md
- After a session where you wrote or changed code, draft an entry for `docs/AI_LOG.md` (date, what was asked, files changed, how it was checked) and show it to Sayo. Only save it if asked. This is required by ADR 012.

## Stack

- TypeScript everywhere (ADR 001). New code uses TypeScript 7.
- API: Express 5 in layers, routes → controllers → services → repositories (ADR 002). Zod validates every request.
- Web: React with Vite, package `@converge/web-app` (ADR 003). The Expo mobile app comes later as `apps/mobile`.
- Database: Postgres 17 and PostGIS, in Docker locally and on Supabase in production (ADR 004). Drizzle ORM 0.45 (ADR 005).
- Auth: Supabase Auth for sign-in, our own RBAC in Express middleware (ADR 008).
- Hosting: API on Azure Container Apps (ADR 014, still to be written).
- pnpm workspaces with no Turborepo (ADR 003, repository setup amendment).
- Linting: Oxlint, currently in the web app only.

## Layout

```
apps/api/         Express API. Schema in src/db/schema/, migrations in drizzle/
apps/web/         React web app
packages/shared/  Status lists and Zod schemas used by both apps. No database or React code
docs/             DECISIONS.md, AI_LOG.md and REQUIREMENTS.md for the real build
prototype/        Frozen interim prototype with its own pnpm root. Read only
```

## Commands

Run from the repo root.

```
pnpm install
pnpm typecheck                               # all packages
pnpm dev:api                                 # http://localhost:3000
pnpm dev:web
pnpm db:up | db:down | db:reset | db:psql    # local Postgres in Docker
pnpm --filter @converge/api db:generate      # new migration from schema changes
pnpm --filter @converge/api db:migrate       # apply migrations
pnpm --filter @converge/web-app lint
```

Run `pnpm typecheck` after every change. Don't say something works until it passes.

## Rules from the design

- All data goes through the Express API. Clients never query the database (ADR 011).
- Business rules live in services. Controllers only deal with HTTP. Repositories only run queries.
- Validate every body, query string and route param with a Zod schema from shared. Invalid input returns 422.
- Status codes: 401 not signed in, 403 wrong role or not the owner, 404 not found, 409 state conflict or clash, 422 invalid input.
- The database enforces concurrency, not application code (ADR 006). Use exclusion constraints for overlapping time ranges and a conditional `UPDATE ... WHERE` for stock. Never check and then insert.
- States and transitions come from the booking, event and ticket state transition tables (codes BT, BX, ET, EX, TT, TX). Don't add, rename or skip states.
- Status and enum lists are defined once in shared as `as const` arrays. Database enum values are snake_case.
- Money is stored as integer cents with a currency column (EUR). Times are timestamptz stored in UTC and shown in Europe/Dublin.
- Never store a user's location (GDPR, NFR 11). Venue locations are `geography(Point, 4326)`.
- The users schema is called `accounts`, because Supabase already owns `auth`.

## Tests

Vitest and Supertest in `apps/api`, against a throwaway test database (planned for week 11). Name tests after the state code they cover, for example "BX3: two approvals at once, only one succeeds".

## Writing

This applies to docs, PR descriptions, commit messages and code comments.

- Plain, specific and short. Sentence case headings.
- No em dashes. No filler words such as robust, seamless, crucial, leverage or delve. No "it's important to note". No summary line at the end.
- Don't use notation like `index.html` to refer to code or files, just leave it as plain text.
- Conventional commits, for example `feat(api): add venue routes`.
- Code comments explain why something is done, not what the code does.

## More detail

- Database and migration rules: `.claude/rules/database.md` (loads when working on the schema or migrations)
- Decision log: `docs/DECISIONS.md`
- The ERD, state tables, ADRs and requirements live outside the repo. Ask Sayo for the relevant one rather than guessing.
- Ignore the RLS rules in the Postgres skill. Access control lives in the Express API (ADR 011)
