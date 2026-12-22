# Contributing to DOGSRUN

## Setup

```bash
npm install
cp .env.example .env.local   # for tests use local keys (see CLAUDE.md); ask the project owner for anything else
npm run dev                  # → http://localhost:3000
```

## Workflow

No long-lived `dev` branch — branch straight off `main`, one logical change per branch:

```bash
git checkout main
git pull
git checkout -b feat/short-description   # feat/, fix/, chore/, refactor/
# make the change, verify locally
git push -u origin feat/short-description
# open a PR, check the Vercel preview URL, merge once green
```

Vercel auto-deploys `main` to https://dogsrun.org within about a minute of merge.

## Review

PRs are reviewed by risk, not by line count. The PR template asks for a risk tier, verification evidence, and a rollback plan; fill all three.

- **Tier 1 — full read:** auth/sessions, payments, DB migrations, deletes, public API/schema, security-sensitive, anything irreversible.
- **Tier 2 — skim + evidence:** business logic with tests, features behind a flag, refactors with green tests, dependency bumps.
- **Tier 3 — summary + green gate:** copy/content, isolated UI, new tests, docs, formatting.

Rules that hold for every tier: the session that wrote the code never reviews it (fresh-context review only), one logical change per PR, CI green before merge, and a rollback you can execute in minutes. When a bug escapes to production, the fix PR names which layer should have caught it and upgrades that layer (test, checklist item, or review note). Full method: the `risk-tiered-review` skill in [abelprasad/skills](https://github.com/abelprasad/skills).

## Before opening a PR

- `npm run lint`
- `npx tsc --noEmit`
- `npm run test:unit` (includes the palette-contrast gate: colour changes can fail it)
- `npm test` if your change touches auth, routing, or an API route (needs `.env.local` pointed at the **local** Supabase stack: `supabase start`, keys from `supabase status`; see `CLAUDE.md`). The API security specs and `npm run seed` refuse any non-local database

## Project conventions

See [`CLAUDE.md`](./CLAUDE.md) for route architecture (one shared `TopBar`), auth patterns, the Direction 3 design system, and the testing notes. The critical patterns listed there (org lookup by `id` not `email`, service-role writes, criteria through `/api/criteria/save`, HTML-escaping in emails, etc.) are not optional — PRs that violate them will be asked to change.

## Picking up an issue

Open issues are labeled by type (`bug`, `enhancement`, `tech-debt`, `testing`, `audit`). Comment on the issue before starting work so two people don't duplicate effort.
