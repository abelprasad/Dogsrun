# DOGSRUN Scraping Sources Registry

Every place we scrape from, with its details, adapter status, and the
DOGSRUN account created for it. Keep this file updated when a source is
added, paused, or opted out. No credentials in this file, ever.

## How shelter accounts work

A DOGSRUN shelter account is NOT something Friday creates out of thin air.
The app's normal flow (`src/app/(public)/register/page.tsx` +
`src/app/api/register/route.ts`) is:

1. The shelter creates its own auth account at dogsrun.org/register with
   its own email and a password only it knows.
2. It uploads its 501(c)(3) determination letter (PDF, under 10 MB) to
   Supabase Storage `tax-docs/<auth-user-id>/501c3.pdf`.
3. That inserts an `organizations` row with `id = <auth-user-id>`,
   `type = shelter`, `approval_status = pending`.
4. An admin approves it at dogsrun.org/admin (Organizations tab), which
   emails the shelter. Only then can it add/manage dogs.

Why Friday cannot just insert an org row: `organizations.id` must equal a
real Supabase Auth user id, and the register route requires the tax-doc
upload plus an email that matches the auth user. Inserting a row with a
made-up id would create an org nobody can log into, and inventing a
password for a shelter would be a security failure.

What Friday CAN do (and what `scripts/invite-shelter-org.ts` does, once run
with real Supabase keys — see below): create the Supabase Auth user for the
shelter's real contact email via the admin API, generate a password-recovery
/ set-password link, and send it to the shelter. The shelter then sets its
own password and completes registration itself. Account status below is
therefore `pending-invite` until the shelter completes that step.

**Blocker, Nov 11, 2026:** the `.env.local` on indra is placeholder-only
(`https://placeholder.supabase.co`, keys literally `placeholder`). The real
Supabase keys live in Vercel production env only. No live org check and no
live invite could be run from indra. To run the invite script, first pull
real env (`vercel env pull` from a logged-in Vercel session) or set real
keys in a local `.env.local` — never commit them.

## Sources

### 1. ACCT Philly — LIVE (adapter built, dry-run verified)

- Full name: Animal Care & Control Team of Philadelphia (ACCT Philly)
- Address: 111 W Hunting Park Ave, Philadelphia, PA
- Phone: (267) 385-3800
- Contact email: not verified — use the Love Local Partnership program:
  https://acctphilly.org/acct-philly-love-local-partnership-program/
- Type: shelter (only open-intake shelter in Philadelphia, ~20,000 animals/yr)
- System: Shelterluv. Shelter ID **13458** (from `window.shelterId` on ACCT
  detail pages). Embed list `https://www.shelterluv.com/embed/animal/list`
  does NOT scope to ACCT on its own — it renders a different shelter
  (The Bond Between, 38131) — so the adapter reads the backing endpoint
  `GET /api/v3/available-animals/13458`.
- Adapter: `src/lib/scraping/adapters/acct.ts` — source `acct-shelterluv`
- Generic Shelterluv adapter: `createShelterluvAdapter({ source,
  shelterName, shelterId })` in `adapters/shelterluv.ts`; `acct.ts` is
  just ACCT's config. Known sources live in `src/lib/scraping/registry.ts`.
  The endpoint has no total field (keys: `animals`, `show`), so
  `reportedTotal()` is the count of dog rows in the same `animals` array
  (126 on Dec 8, 2026); `checkCount()` flags dogs our mapping dropped, not
  a mismatch with the public site. See `docs/petango-notes.md` for the
  Petango generic-adapter research.
- Dry run (Nov 11, 2026): 142 dogs seen, 142 unique, 0 exact duplicates,
  3.8s. Example: `ACCT-A-235558` (Mellonade, Mixed Breed, 5.05y, 40 lbs,
  female, 14 photos).
- Data gaps: list records carry `weight_group` only, no exact weight
  (detail-only); `kennel_description` usually empty; euthanasia date is
  not exposed by the Shelterluv embed at all.
- DOGSRUN account: **pending-invite** — no org row exists that Friday could
  verify (live Supabase unreachable from indra, see blocker above), and no
  verified contact email on file.
- Needed to activate: (a) ACCT's real contact email, (b) run
  `scripts/invite-shelter-org.ts --email <acct-email> --name "ACCT Philly"`,
  (c) ACCT sets its own password via the link, completes /register with its
  501(c)(3) PDF, (d) admin approves at dogsrun.org/admin. Imported dogs
  then belong to that org (`dogs.shelter_id = <org id>`).

### 2. PSPCA — LIVE (adapter built, dry-run verified Nov 11, 2026)

- Full name: Pennsylvania SPCA
- Address: 350 E Erie Ave, Philadelphia, PA 19134
- Phone: (215) 426-6300 ext 251
- Contact email: adoptions@pspca.org
- Type: shelter
- System: Petango (account 846, `g.petango.com/photos/846/...`), behind
  PSPCA's own WordPress site — NOT the raw Petango search. List:
  `https://pspca.org/adopt/?animal-type=dog&location=pennsylvania-spca-philadelphia`
  (server-rendered, 12 cards/page, Yoast `<link rel="next">` pagination;
  the next link drops the query string, so the adapter re-applies the
  dog + Philadelphia filters). Detail pages
  `https://pspca.org/animals/<slug>/` carry Pet ID (the Petango animal
  ID, e.g. 61215860 for Ace, 52685166 for Royal), Animal Type, Sex
  ("Male (Altered)"), Breed ("Mix / Terrier, Pit Bull"), Weight
  ("52 pounds"), Color, description, and Petango photos. Exact age is
  NOT on the PSPCA page (only Adult/Young/Senior) — it comes from the
  public Petango detail page
  `ws.petango.com/.../wsAdoptableAnimalDetails.aspx?id=<petId>`, which
  needs no auth key (verified Nov 11, 2026) and is best-effort: a Petango
  failure leaves age null, it never fails the dog.
- Scope: Philadelphia location ONLY. PSPCA also lists Lancaster, Danville,
  and MLAR animals on the same site; the adapter filters by
  `location=pennsylvania-spca-philadelphia` and re-checks the location
  pill on every card and detail page.
- Adapter: `src/lib/scraping/adapters/pspca.ts` — source `pspca-petango`.
  CLI: `scripts/scrape-pspca.ts` (`--dry-run` default).
- Dry run (Nov 11, 2026): 12 dogs seen, 12 unique, 0 exact duplicates,
  43.9s (2 list pages, first 12 dogs enriched). Example: `61215860`
  (Ace, Terrier, Pit Bull mix, 8.14y, 52 lbs, male, 7 photos).
- Data gaps: no exact age on the PSPCA page (Petango enrichment covers
  it when reachable); no intake date anywhere; no euthanasia/urgency
  date; Petango detail carries no weight (PSPCA page does); Petango
  `Size` (Small/Medium/Large) has no field on the `dogs` table and is
  not imported.
- DOGSRUN account: **pending-invite** — no org row exists that Friday
  could verify (live Supabase unreachable from indra, see blocker above).
  Do not invite until Steven confirms PSPCA is in the pilot. No fake
  shelter account, ever (Abel, Nov 11, 2026): PSPCA stays pending-invite
  until it registers itself.
- Needed to activate: (a) Steven confirms PSPCA is in the pilot,
  (b) run `scripts/invite-shelter-org.ts --email adoptions@pspca.org
  --name "Pennsylvania SPCA"`, (c) PSPCA sets its own password via the
  link, completes /register with its 501(c)(3) PDF, (d) admin approves
  at dogsrun.org/admin. Imported dogs then belong to that org
  (`dogs.shelter_id = <org id>`).

### 3. Petfinder API v2 — DEAD, REMOVED as a feed (verified Nov 11, 2026)

- What it was: official Petfinder feed, `GET https://api.petfinder.com/v2/animals`,
  OAuth2 client-credentials flow, token lasts 1 hour, 1,000 req/day, 50/sec.
  This was a feed, not a shelter — **no DOGSRUN shelter account was ever
  created for Petfinder**.
- Status: **DEAD. Petfinder ended its API Dec 2, 2025.** The developers
  portal redirects to home / 404s, and no new API key can be created.
  Verified Nov 11, 2026. A password reset for abelprasad4@gmail.com
  succeeded that night and sign-in to petfinder.com works — but that
  changes nothing: there is no API to call, so there is no feed.
- The "how Abel gets a key" steps previously listed here are deleted;
  they no longer apply. Do not attempt to obtain a Petfinder key.
- Adapter: will NOT be built. Source name `petfinder-api` remains in
  `src/lib/scraping/types.ts` only as a retired value (marked there);
  no new code may use it as a live source.
- The plan is scraping-only from here: ACCT Shelterluv + PSPCA Petango
  + future shelter-site adapters (see docs/continuous-scraping-plan.md).

### 4. PAWS (Philadelphia Animal Welfare Society) — PLANNED, unverified

- Address: 100 N 2nd St, Philadelphia, PA (from prior research; re-verify
  before contacting).
- System: unverified. Do not scrape until confirmed on its own site.
- DOGSRUN account: not started.

### 5. Morris Animal Refuge — PLANNED, unverified

- Address: 1242 Lombard St, Philadelphia, PA (from prior research; re-verify
  before contacting).
- System: unverified. Do not scrape until confirmed on its own site.
- DOGSRUN account: not started.

## Adding a new source (checklist)

1. Add a section above with address, phone, email, system, shelter ID,
   adapter status, and account status.
2. Build the adapter in `src/lib/scraping/adapters/<source>.ts` with a
   dry-run CLI and unit tests; verify live in dry-run only.
3. Invite the shelter with `scripts/invite-shelter-org.ts` (real Supabase
   env required); the shelter completes /register; admin approves.
4. Only then point the sync at the new source, with imported dogs owned by
   that org id.
