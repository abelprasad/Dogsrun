# DOGSRUN

Shelter-to-rescue dog placement platform. Live at dogsrun.org.

## Stack

Next.js 16 (App Router), TypeScript, Supabase (Postgres + Storage + Auth), Resend (email), Upstash Redis (rate limiting), Sentry, Playwright.

## Route architecture

Route trees, each with its own layout, no shared nav/footer bleed:

- `src/app/(public)/` — public pages (incl. `/privacy`, `/terms`) plus footer
- `src/app/dashboard/` — shelter + rescue dashboards
- `src/app/admin/` — standalone admin portal, independent of org auth
- `src/app/auth/` — login/reset/callback, bare layout

All three layouts render the one shared `src/components/top-bar.tsx` (a client component; each layout passes it the session info from `getAuthContext()`). Which areas a visitor can enter (public / dashboard / admin) is the pure, unit-tested `visibleAreas` in `src/lib/areas.ts`; the logo always goes to `/`. Colours come from `--topbar-*` tokens per `[data-area]`. Do not add per-area navbars.

Root `layout.tsx` is a minimal shell only (metadata, fonts, body). `src/app/not-found.tsx` and `src/app/error.tsx` are the branded 404 and error pages.

## Auth

Centralized in `src/lib/auth-context.ts`. Always use `getAuthContext()` (no redirect) or `requireAuthContext()` (redirects to `/auth/login`). Never roll a custom session fetch in a page file.

Admin auth is separate from org auth: checks the `admins` table by email, no org row needed or expected. Don't create admin accounts via `/register`, that creates an org row and breaks their routing. To add a new admin: insert their email into the `admins` table, then invite them via Supabase Auth so they get a login.

## Critical patterns (do not violate)

- Org lookup: always `.eq('id', user.id)`, never `.eq('email', ...)`
- All writes go through API routes using the service role key — RLS blocks browser client writes
- Public Server Components that join `organizations` must use the service role client — anon client returns null due to RLS
- `setAll` in the server Supabase client must be wrapped in try/catch
- `next/headers cookies()` and `searchParams` must both be awaited (since Next.js 15)
- Email templates always go through `escapeHtml`/`escapeHtmlOrDash` from `src/lib/html.ts`, never raw string interpolation
- Rescue criteria are saved through `/api/criteria/save`, validated by `src/lib/criteria-validation.ts` (a state or an explicit "All states" is required). The browser has read-only access to `organizations`, `rescue_criteria` and `dogs` (`20261222100000_close_browser_write_bypasses.sql`; apply it to the hosted project before relying on that)
- Dog update API (`/api/dogs/update`) only ever passes fields in `EDITABLE_DOG_FIELDS` — never spread the full request body
- `TopBar` is a client component (`usePathname`) — no server-only imports in it

## Design system

"Direction 3": cream + green with amber/rust/kraft accents, used across public, auth and dashboards. Tokens, textures and classes live in `src/app/globals.css`; shared pieces in `src/components/ui/` (`section.tsx` tones, `button.tsx`, `field.ts`, `page-header.tsx`).

- Headings are green ink; primary buttons carry a hard 4px ink shadow. Cards use `.tag-shadow` (offset shadow from sm up); `.tag-shadow.bg-card` gets a punch hole (`tag-nohole` opts out).
- Textures: `.bg-grain` (ink specks), `.bg-paws-ink` (ink paws + grain on cream/band sections), `.bg-paws` (cream paws + grain on dark surfaces such as the footer), `.paws-md` (paws only from md up). One static system: inline SVG data URIs, no animation, no image requests.
- Tilt/rotation only on decorative items at md+. The dog card grid is never tilted at any width.
- **Admin stays dark green** (`theme-admin`) so it is easy to tell apart.
- Contrast is a hard gate: `src/lib/palette-contrast.test.ts` fails the build if a token pair drops below 4.5:1 (body) or 3:1 (large text/UI), measured on the worst texture pixel.

## Testing

- `npm run test:unit` (vitest) must stay green; it includes the palette-contrast gate and runs in CI with `tsc`, lint and build.
- Playwright e2e + API security specs are in `tests/` (`npm test`). Run before any PR that touches auth, routing, or API routes. They were not re-run for the Direction 3 redesign, so expect selector drift.

## Local database, tests and scraping

Needs Docker and the `supabase` CLI. Local stack only: never run these against the hosted project.

- `supabase start` / `supabase stop` — local stack (stop frees RAM).
- `supabase db reset` then `supabase test db` — rebuild from `supabase/migrations`, run the pgTAP tests. LOCAL ONLY.
- `.env.local` must point at the LOCAL stack (keys from `supabase status`). Never commit it, never paste hosted keys.
- `npm run test:unit` — vitest, no database. `npm run test:db` — database-backed tests, needs the local stack and `.env.local`; set `ADV_CERT_DIR` for the network cases.
- `npx tsx scripts/scrape-source.ts <source-key>` — dry run, writes nothing. `npx tsx scripts/sync-source.ts <source-key>` — writes to the DB; refuses any non-local database.
- Source keys live in `src/lib/scraping/registry.ts`; only sources in `src/lib/scraping/waves.ts` may publish by themselves. Terms and robots notes: `docs/scraping-sources.md`.
- Dev server: `npx next dev --webpack`. Turbopack dev fails on a CSS parse error in `globals.css` (pre-existing).
- Create the `dog-photos` storage bucket by hand on a fresh local stack (migrations do not create it).

## Deeper context

This file stays intentionally short. Deeper project history, known bugs/gotchas, and the data source integration plan aren't tracked in-repo yet — ask the project owner if you need that context.
