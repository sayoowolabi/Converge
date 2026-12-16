# Decisions made by me:
#### 14th December
- pnpm workspaces with no Turborepo or Nx, because three packages and one developer
- don't need build caching
- shared used straight from its TypeScript source, with no build step
- the Drizzle schema kept in apps/api, so the clients can't import database code (ADR 011)
- the prototype frozen in prototype/ as its own pnpm root, with reused code copied across
- the API bundled for its Docker image

#### 16th December 
- The project will use Postgres 17 instead of 16 to align with Supabase which now uses 17