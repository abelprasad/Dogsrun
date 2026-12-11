# DOGSRUN Continuous Scraping Plan

> Status: Phase 0-1 MERGED to main Nov 11, 2026 (commit 424e79e, pushed). Sources registry: docs/scraping-sources.md.
> Worktree /home/abel/dogsrun-scrape removed after merge.
> PSPCA adapter was built Nov 11, 2026 and is now merged to main (2467654).
> Petfinder API is DEAD (ended Dec 2, 2025, verified Nov 11, 2026) and removed as a feed.
> **Updated 2026-12-08 (supersedes the original scope below):** scope is nationwide, not Philadelphia only, in waves of about 10 shelters (Abel). Sourcing is hybrid: shelter-consented feeds first (RescueGroups, a shelter-provided read-only key), then platform adapters (Shelterluv, Petango), then site adapters. Legality is NOW in scope: Shelterluv's terms (v1.1, section 11 items 5 and 6) forbid scripted harvesting; Abel accepted that risk knowingly for 3 wave-1 shelters only (decision B). Petango terms are unread. Sync engine, photo copies, wave list and admin Sources page are built on the local branch `agent/supabase-cli-setup`, not on main and not run against the hosted database. Current plan: the vault note PLAN-national-rollout; terms and wave 1 table: docs/scraping-sources.md.

## 1. Goal

DOGSRUN (dogsrun.org) matches shelter dogs with rescues. Today shelters enter
dogs by hand in the dashboard (`src/app/dashboard/dogs/new/`). That is slow,
stale, and the reason rescues do not trust the list. Continuous scraping keeps
the list fresh without hand entry: scrape the shelters that actually hold dogs
in kennels, import new dogs into an approval queue, sync status every 6 hours,
and hide dogs that are adopted or gone.

Steven (project owner) confirmed the direction: **scrape shelters, not
rescues** — shelters are the ones with dogs in kennels. Goal is a resource
that signs up rescues.

## 2. Current system (verified Nov 11, 2026, main @ 0f06ebb)

- Stack: Next.js 16 App Router, React 19, TypeScript, Supabase
  (Postgres + Storage + Auth), Resend, Upstash Redis, Vercel, Playwright 1.59
  (devDependency), vitest (`npm run test:unit` includes `src/**/*.test.ts`).
- Route trees: `(public)` (public pages, shared `TopBar` + footer), `dashboard/`
  (shelter + rescue dashboards), `admin/` (standalone admin portal, same
  `TopBar` in dark green, checks `admins` table by email), `auth/`.
- Dogs are created today by an org user in `new-dog-form.tsx`, inserting
  directly into `dogs` via the browser Supabase client. Fields:
  `name, breed, mix, age_years, weight_lbs, sex, color[], state,
  description, parvo, tripod, blind, other_issues, other_issues_notes,
  intake_date, euthanasia_date, shelter_id (= org id), status, photo_url`.
  After insert it POSTs `/api/alerts` (`{ dog_id }`) to notify rescues.
- Statuses (`src/lib/dog-status.ts`): `available, urgent, pending,
  rescue_requested, placed, adopted, deceased, transferred`.
- Critical patterns (do not violate): all writes go through API routes using
  the service-role key — RLS blocks browser writes; public Server Components
  joining `organizations` must use the service-role client; org lookup always
  `.eq('id', user.id)`; dog updates only pass `EDITABLE_DOG_FIELDS`.
- On main, no Supabase migrations are live in the repo except the unreviewed
  `20261111_scraping_import_queue.sql` (do not run it live). On the local
  branch `agent/supabase-cli-setup`, `supabase/migrations/` holds the captured
  baseline plus 3 new migration files (import_queue/sync_runs, claimable
  profiles, `public_dogs` view). They are files only, never applied to the
  hosted database without Abel's explicit yes.
- Admin portal exists (`src/app/admin/`) with dogs/org tables. The import
  queue is a new admin surface, not a replacement for the existing tables.

## 3. Sources (priority order)

| Priority | Source | How | Why this order |
|---|---|---|---|
| 1 | ACCT Philly (111 W Hunting Park Ave) | Shelterluv embed listing, Playwright adapter | Only open-intake shelter in Philly, ~20k animals/yr, dogs in kennels, Steven's explicit pick |
| 2 | PSPCA (350 E Erie Ave) | PSPCA WordPress listing + detail pages, exact age from public Petango detail page (no auth key), Playwright adapter | Large Philly shelter, Philadelphia location only (PSPCA also lists Lancaster/Danville/MLAR — filtered out) |
| Later | Other Philly shelters (PAWS, Morris) | Site adapter each | One adapter per shelter, only after ACCT + PSPCA prove the loop |

**Scraping-only (Abel, Nov 11, 2026).** Petfinder API v2 was the planned
parallel feed, but it is DEAD: Petfinder ended its API Dec 2, 2025, the
developers portal redirects/404s, and no new API key can be created
(verified Nov 11, 2026; password reset + sign-in still work, but that
changes nothing — there is no API to call). Petfinder is removed as a
feed. No adapter will be built for it. (Updated 2026-12-08: scraping is no
longer the only route. A RescueGroups feed, where the shelter opts in, and a
shelter-provided read-only Shelterluv key are the consent-based routes and
come first; see scraping-sources.md.)

Geography: **nationwide, in waves of about 10 shelters, starting with PA and
neighbors (Abel, 2026-12-08).** The earlier "Philadelphia only for the pilot"
no longer applies. Wave 1 is ACCT Philly, PAWS Philadelphia and Maryland SPCA
(all Shelterluv); the approved list is `src/lib/scraping/waves.ts`. PSPCA is in
the registry but not in a wave yet.

## 4. Adapter interface

Every source implements the same interface, so the sync engine never knows
which site a dog came from:

```ts
interface ShelterAdapter {
  source: string;                      // any key in src/lib/scraping/registry.ts
  shelterName: string;
  listDogs(): Promise<ScrapedDog[]>;   // paginate until empty, polite delay
  reportedTotal?(): Promise<number | null>; // count the source itself reports, for the count check
}
```

(Updated 2026-12-08: the source is an open string, and `fetchDog` was never
built; the engine rechecks a vanished dog with the next list run instead.)

Rules for every adapter:

- Playwright, headless, one browser, one context, realistic user agent.
- Polite delay between pages (≥ 1s), max ~50 pages per run per source.
- Stop the run on HTTP 403 / 429 / CAPTCHA / bot challenge. Log it, do not
  retry in the same run, do not solve CAPTCHAs. A blocked run is a failed
  sync, not an empty import.
- Never import from a run that returns zero dogs if the previous run
  returned dogs — that is a site change or a block, not an empty shelter.
- Health check per adapter: last run time, dogs seen, dogs new, errors.
  If an adapter returns zero dogs twice in a row, flag it for a human.

## 5. Normalized dog schema

`src/lib/scraping/types.ts` — `ScrapedDog`. Everything maps into the
existing `dogs` table fields; nothing new is invented on the dog row.

```ts
type ScrapedDog = {
  source: string;          // 'acct-shelterluv' | 'pspca-petango'
  sourceId: string;        // stable ID on the source site (e.g. 'ACCT-A-264698')
  sourceUrl: string;       // canonical listing URL, for the approval queue
  name: string;
  breed: string;
  mix: boolean;
  ageYears: number | null; // parsed from '2 years', '6 months', '8 weeks'
  weightLbs: number | null;
  sex: 'male' | 'female' | 'unknown';
  color: string[];
  description: string;
  photoUrls: string[];     // source URLs; the sync copies the cover photo to our storage (see Photos below)
  status: 'available' | 'adopted' | 'unavailable'; // source status, mapped later
  intakeDate: string | null;
  euthanasiaDate: string | null; // ACCT urgent dogs only, when shown
  scrapedAt: string;       // ISO timestamp of this scrape
}
```

Normalization rules (unit-tested, with fixture HTML):

- Age: "2 years" → 2, "6 months" → 0.5, "8 weeks" → 0.15, unparseable → null.
- Sex: male/female/unknown only; anything else → unknown.
- Breed: as listed; "Mixed Breed" / "Mix" → `mix: true`, breed = base breed.
- Photos: keep source URLs in `photoUrls`. **Updated 2026-12-08: photos are
  now copied.** The sync copies the cover photo only into the `dog-photos`
  storage bucket under `scraped/<source>/`, compressed (WebP, longest edge
  1200 px, about 300 KB). The original URL is kept in `dogs.photo_source_url`;
  if a copy fails the dog falls back to the shelter's own image URL.
  Removing a shelter must delete its copies. Feeds whose terms allow display
  only (RescueGroups) stay hotlinked, not copied.
- Description: strip HTML, trim, cap at 2,000 chars.
- Missing name → skip the dog and log it; a nameless row is not importable.

## 6. Dedup

`src/lib/scraping/dedup.ts`. Two layers, never auto-merge a fuzzy match.

1. **Exact:** `UNIQUE (source, source_id)` on the import queue / dogs.
   Same source + same source ID = same dog, always. Upsert on re-scrape.
2. **Fuzzy (human-only):** candidate if same shelter AND
   `name` (case-insensitive, trimmed) + `breed` + `sex` match AND age
   within 0.5 years. Photo URL overlap strengthens it. Fuzzy candidates go
   to the approval queue flagged `possible_duplicate_of`, and a human decides
   merge / keep-both / reject. The agent never merges.

Cross-source duplicates (same dog on ACCT + PSPCA) are expected and
structural — there is no universal dog ID. They are surfaced as fuzzy
candidates, not silently deduped.

## 7. Approval queue

New table `import_queue` (migration file only, Phase 0–1):

```sql
create table import_queue (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_id text not null,
  source_url text not null,
  shelter_id uuid references organizations(id),
  payload jsonb not null,          -- the normalized ScrapedDog
  status text not null default 'pending_review', -- pending_review | approved | rejected | possible_duplicate
  possible_duplicate_of uuid references dogs(id),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create table sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  dogs_seen int not null default 0,
  dogs_new int not null default 0,
  dogs_updated int not null default 0,
  dogs_removed int not null default 0,
  status text not null default 'running', -- running | ok | failed | blocked
  error text
);
```

- Route: `/admin/import-queue` (admin-only, same admin auth as the rest of
  `/admin`). Lists pending dogs with photo, name, breed, age, sex, source,
  source URL, and duplicate flag. Approve → creates the `dogs` row
  (`shelter_id` = matched org, `status: 'available'`, `photo_url` = first
  photo) and fires the same `/api/alerts` POST the manual form fires.
  Reject → status `rejected`, kept for audit, never re-queued unless the
  source data changes.
- RLS: admin-only read/write. All writes through API routes with the
  service-role key, per repo rules.
- **Updated 2026-12-08: auto-publish only inside an approved wave.** The queue
  above is no longer the only path to a public listing. A source listed in
  `src/lib/scraping/waves.ts` is published by the sync itself, with no
  per-dog human look, when the scraped count matches the count the source
  reports and the sanity checks pass (every dog has a name, at least 90% have
  a photo or breed, no duplicate source id, count within 0.5x to 2x of the
  last run). A source not on the list, or a run that fails a check, stays
  `pending_approval` for an admin. Synced dogs belong to an `unclaimed_shelters`
  stub until the shelter claims it, not to an organization row.
- Resend digest (Phase 1): daily summary to admins of pending queue size.
  Reuse the existing digest route pattern (`/api/admin/orgs/digest`).

## 8. Sync schedule — every 6 hours

- Cadence: `0 */6 * * *` (00:00, 06:00, 12:00, 18:00 ET).
- Vercel Hobby cron cannot do this (once/day max) — do not use it.
- Recommended: Supabase pg_cron + pg_net → Edge Function that runs the
  sync, or a small scheduled service on indra hitting an internal API
  route. Decision is Abel/Steven's; the sync engine is scheduler-agnostic
  (one function, callable from either).
- **Updated 2026-12-08:** the engine function is `syncSource` in
  `src/lib/scraping/sync.ts` (run by hand with `scripts/sync-source.ts <key>`,
  which refuses any non-local database). The planned default scheduler is a
  GitHub Actions workflow that stays DISABLED until Abel enables it; it is
  not built yet. Any scheduled job that touches the hosted database needs
  Abel's explicit yes.
- Each run writes a `sync_runs` row: seen / new / updated / removed /
  status / error. A run that fails or is blocked writes the row and stops —
  it never marks dogs stale on a failed run.

## 9. Stale / adopted handling (tombstones, never hard-delete)

- A dog seen in run N but missing in run N+1 is **not** deleted.
  1 missed run → `stale_check`: single-ID re-check via `fetchDog(id)`.
  Still missing after re-check → status `adopted` if the source says
  adopted, otherwise `transferred`, and the public listing is hidden.
  2 missed runs → `removed_stale`, hidden, kept in the DB.
- Never hard-delete a `dogs` row. Rescues, alerts, and audit history point
  at it. Tombstone statuses are the record.
- A dog that reappears after being marked stale returns to `available`
  on the next successful scrape (upsert by source + source_id).
- **Updated 2026-12-08:** the built rule is simpler. A dog missing from one
  successful run stays visible (first miss); missing from the next, it is
  hidden by setting `dogs.hidden_at` (never deleted), and marked adopted
  only when the source says so. A failed, blocked, empty or
  implausible run changes nothing and never hides a dog, and a run that
  would hide more than max(3, 30%) of the live dogs hides nobody. The `stale_check`
  and `removed_stale` status values above are not used.

## 10. Metrics (targets for the pilot)

- Stale live dogs < 5% of listed dogs.
- Adopted-to-hidden median < 12 hours.
- Sync success ≥ 95% of scheduled runs.
- Approval queue turnaround < 48 hours.
- Residual duplicates < 2% of listed dogs.
- 2 of 2 pilot shelters live by end of Phase 1.

## 11. Phases

- **Phase 0 (this worktree):** plan (this file), normalized types,
  ACCT Shelterluv Playwright adapter, dedup, `import_queue` + `sync_runs`
  migrations (files only), CLI `scripts/scrape-acct.ts` with `--dry-run`
  default (prints what it would import, imports nothing), vitest unit
  tests for dedup + normalization with fixture HTML, README section.
- **Phase 1:** approval queue UI + API routes, PSPCA adapter (built
  Nov 11, 2026, worktree /home/abel/dogsrun-pspca, dry-run verified),
  Resend digest, run the pilot on staging.
- **Phase 2:** 6-hour pg_cron sync, stale/adopted lifecycle, metrics
  dashboard for Steven.
- **Phase 3:** additional shelter adapters, one at a time, only for
  shelters with no adapter yet.

## 12. What still needs Abel / Steven

- Shelter list confirmation: superseded by wave 1 (ACCT Philly, PAWS
  Philadelphia, Maryland SPCA); PSPCA is registered but not in a wave.
- Approval to merge the PSPCA worktree to main and deploy (nothing in this
  phase merges or deploys).
- Decision: pg_cron vs indra scheduler for the 6-hour sync.
