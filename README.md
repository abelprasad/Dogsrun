# DOGSRUN

**Every second counts.** A shelter-to-rescue dog matching platform that gets urgent dogs in front of the right rescue partners, before the clock runs out.

Shelters have the dogs. Rescues have the space. DOGSRUN connects them: public shelter listings sync in nightly, shelters can post dogs themselves, and dogs are matched against rescue organizations' saved criteria. Rescues get an email that links to their dashboard, where they answer in one click. No spreadsheets, no phone tag, just the handoff.

**Live:** https://dogsrun.org

![DOGSRUN homepage: every second counts](docs/assets/home.png)

![DOGSRUN dogs page: 1,467 dogs from shelter sources](docs/assets/dogs.png)

## By the numbers

Verified against this repo and the live site, December 2026:

- **1,400+ dogs live** on [dogsrun.org/dogs](https://dogsrun.org/dogs)
- **26 shelter sources across 17 states** (25 synced nightly): 17 on a generic Shelterluv adapter, 8 on a generic Petango adapter, and PSPCA on its own. Adding a Shelterluv or Petango shelter is one registry entry, not a new scraper.
- **750+ unit tests** (Vitest), including adversarial suites that attack the sync logic and a palette-contrast gate: the build fails if any color pair drops below WCAG contrast, measured on the worst pixel of the background texture.
- **12 Postgres tables** with Row Level Security throughout, plus an event trigger so new tables get RLS automatically.
- **Nightly sync** on GitHub Actions with a post-run anomaly check.

## How it works

1. **Intake.** Shelter listings sync in from source platforms, and shelters can also publish cases directly: description, timeline, size and medical flags.
2. **Match.** DOGSRUN compares dogs against active rescue criteria (breed, size, age, sex, color, special needs, states served).
3. **Move.** A dog a shelter posts (or flags as needing rescue) triggers an instant email to matching rescues. Synced listings do not: they reach a rescue through a digest, sent when the rescue is approved or when an admin sends one. Emails link to the rescue dashboard, and when a rescue says it is interested in a shelter's dog, the shelter is emailed.

## Scraping and safety design

The sync pipeline is built to stop a bad scrape from changing what is listed:

- **Registry-driven sources.** `src/lib/scraping/registry.ts` holds every shelter source. Two generic adapters cover all but PSPCA.
- **Quality gate before anything changes.** A scrape must be non-empty, match the source-reported total when there is one, name every dog, and land within a sane size band. A failed gate changes nothing.
- **The sync never deletes a dog.** A dog missing once is treated as a glitch. Missing twice, it is hidden. If a run would hide more than max(3, 30%) of a shelter's live dogs, a mass-hide circuit breaker trips and only dogs unseen for 72+ hours are hidden, up to that limit.
- **Human approval fences.** Sources publish on their own only after they are merged into an approved wave. Dogs are deduplicated by exact source ID and never fuzzy-merged. Hosted writes require an explicit approval variable; the sync workflow is inert until the owner enables it.
- **Polite by default.** Delays between sources, size caps on Petango and photo downloads, and a hard stop on 403/429/CAPTCHA. No retries, no CAPTCHA solving. Petango and photo requests identify themselves as DOGSRUN; the Shelterluv and PSPCA browser scrapers send a Chrome-style User-Agent.
- **Claimable profiles.** Scraped shelters start as unclaimed stubs. When a real shelter claims its listing, sync stops touching its dogs.

## Tech stack

| Layer | Tool |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript (strict), Tailwind CSS 4 |
| Database + Auth | Supabase (PostgreSQL, Row Level Security, Auth, Storage) |
| Email | Resend |
| Rate limiting | Upstash Redis |
| Monitoring | Sentry (client, server, edge) |
| Hosting | Vercel |
| Testing | Vitest (unit), Playwright (e2e), pgTAP (database) |

Database writes go through API routes with the service-role key, and RLS gives the browser no write access to organizations, criteria or dogs. The browser's direct writes are file uploads to Storage. Roles are shelter and rescue organizations, plus a separate admins table.

## Built with AI agents, reviewed like it matters

I build DOGSRUN with AI coding agents under human direction:

- A short `CLAUDE.md` rulebook steers agents: architecture, auth patterns, critical patterns that do not get violated.
- Features land in agent lanes, one branch per task. About a third of the commits in this repo's history carry AI co-author trailers.
- Review is risk-tiered. The session that wrote the code never reviews it; a fresh-context reviewer does, and human approval scales with blast radius.
- Adversarial tests attack the sync, photo, and date logic, because agent-written code earns trust by surviving attempts to break it.
- Anything that publishes data or writes to production sits behind a human approval fence, encoded in the code, not just in process docs.

Product direction and publish approvals stay human decisions. The agents write a lot of the code; they do not get the final say.

## Getting started

### Prerequisites

- Node.js 20+
- A Supabase project, or Docker and the `supabase` CLI for a local stack
- Resend API key (for email alerts)
- Upstash Redis (optional locally; rate limiting degrades gracefully)

### Setup

```bash
# Install dependencies
npm install

# Copy env template and fill in real values
cp .env.example .env.local

# Run the dev server (Turbopack, the `npm run dev` default, currently fails on globals.css)
npx next dev --webpack
# http://localhost:3000
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full development workflow, branching conventions, and code review process.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-side only) |
| `RESEND_API_KEY` | Yes | Resend API key for alert emails |
| `UPSTASH_REDIS_REST_URL` | No | Upstash Redis URL (rate limiting) |
| `UPSTASH_REDIS_REST_TOKEN` | No | Upstash Redis token |
| `NEXT_PUBLIC_SENTRY_DSN` | Prod | Sentry DSN |
| `SENTRY_ORG` / `SENTRY_PROJECT` / `SENTRY_AUTH_TOKEN` | Prod | Sentry source map upload |

## Project structure

```
src/
├── app/
│   ├── (public)/       # Public pages: home, dogs, about, faq, contact, merch, register, privacy, terms
│   ├── dashboard/      # Shelter + rescue portals (authenticated)
│   ├── admin/          # Admin panel (admins only)
│   ├── api/            # API routes: alerts, matching, auth, admin
│   └── auth/           # Login, register, password reset
├── components/
│   ├── ui/             # Shared UI primitives (buttons, cards, dialogs)
│   ├── top-bar.tsx     # The one shared top bar (public, dashboard, admin)
│   └── ...             # Feature components (dog cards, forms)
├── lib/
│   ├── matching.ts     # Core rescue-matching engine
│   ├── areas.ts        # Which areas (public/dashboard/admin) a visitor may enter
│   ├── criteria-validation.ts # Rescue criteria rules (used by /api/criteria/save)
│   ├── scraping/       # Shelter source adapters, sync, registry, waves
│   ├── urgency.ts      # Euthanasia countdown + urgency helpers
│   ├── email.ts        # Resend templates
│   ├── ratelimit.ts    # Upstash-backed rate limiting
│   └── supabase-server.ts # Server Supabase clients, including the service-role one
supabase/               # Migrations + pgTAP tests (local stack)
scripts/                # Scrape/sync CLIs
tests/
├── e2e.spec.ts         # Playwright end-to-end suite
└── api-security.spec.ts # API security tests
```

## Testing

```bash
# Unit tests (includes the palette-contrast gate)
npm run test:unit

# Type check
npx tsc --noEmit

# Lint
npm run lint

# E2E tests (need a running dev server and the LOCAL Supabase stack;
# the API security specs refuse any other database).
# 48 Playwright cases exist; not re-run after the Direction 3 redesign,
# so expect selector drift.
npm run test
```

CI gates every PR on typecheck, lint, unit tests, and a production build.

## Design

"Direction 3": cream and green with amber, rust, and kraft accents; the admin portal stays dark green so it is tellable apart at a glance. Dog cards are tags, with an offset hard shadow and punch hole. Rules and tokens live in [CLAUDE.md](./CLAUDE.md) and `src/app/globals.css`. Text contrast is a hard test gate (`src/lib/palette-contrast.test.ts`).

## Legal pages

The privacy and terms pages are drafts pending legal review.

## Scraping and sync commands

```bash
# Dry run: scrape one source and print the result (writes nothing)
npx tsx scripts/scrape-source.ts <source-key>

# Writes to the database; refuses any non-local database unless explicitly approved
node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/sync-source.ts <source-key>
```

Local database setup (Docker + `supabase` CLI) is in [CLAUDE.md](./CLAUDE.md). Never run these against the hosted project. The hosted nightly sync runs on GitHub Actions and stays inert until the owner enables it.

## Deployment

Production deploys automatically from `main` via Vercel. Every push to `main` triggers a build; CI runs lint, type check, and unit tests first.

Required Vercel environment variables: all `Required` vars above plus the Sentry set.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit conventions, and the PR process.

## License

MIT. See [LICENSE](./LICENSE).
