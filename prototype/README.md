# Converge: clickable prototype

Final Year Project by Folasayo Owolabi (C23354821).

Converge is an event and venue platform for Ireland. This folder is a **front-end-only proof of concept**: a React + TypeScript app that runs three user journeys (attendee, organiser and venue operator, community) plus analytics dashboards on in-memory mock Dublin data. There is no API, database, payment provider or real map.

## Quick start

Requires Node 22. pnpm comes through Corepack, which ships with Node.

```bash
cd apps/web
corepack pnpm install
corepack pnpm dev            # http://localhost:5173
```

Run all commands from `apps/web`. Outside it, Corepack doesn't see the pinned pnpm version.

The full guide, with click-through scripts for each journey, the test commands, how the prototype maps to the ADRs and the known gaps, is in **[docs/prototype/README.md](docs/prototype/README.md)**.

## What's in this folder

| Path | Contents |
| --- | --- |
| `apps/web/` | The prototype (React 19, Vite, React Router), with Vitest unit tests and Playwright end-to-end tests |
| `docs/prototype/` | Prototype guide (README), the original plan, the analytics plan and the decision record (D-001 to D-058) |
| `docs/` | Project design documents: requirements, ERD, spatial design, ML design and the ADR record. `converge_spatial_schema.sql` is a draft and isn't used by the prototype |
| `design/figma-prototype/` | The Figma Make export the visual design was taken from (reference only) |
| `AI_LOG.md` | AI citation log (ADR 012, NFR 29): one entry per AI-assisted change |
| `CLAUDE.md` | The project context given to Claude Code, kept for transparency about AI use |
