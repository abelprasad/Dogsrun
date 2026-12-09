# DOGSRUN Scraping Sources Registry

Every place we scrape from, with its details, adapter status, and the
DOGSRUN account created for it. Keep this file updated when a source is
added, paused, or opted out. No credentials in this file, ever.

Scope is now nationwide, not Philadelphia only (Abel, 2026-12-08). Shelters
enter in waves of about 10. Wave 1 has five sources: three Shelterluv
shelters and BARCS and AWA on Petango. PSPCA is in the registry but not in
an approved wave. Six additional Petango sources are registered in wave 2.
Seven Shelterluv sources are registered in wave 3.
Seven additional Shelterluv sources that met the live dry-run threshold
are registered in wave 4.

## Wave 1

| Source key | Shelter | City, state | Platform | Platform shelter ID | Animal-ID prefix | Dogs seen (latest verified dry run) | robots.txt | Terms status |
|---|---|---|---|---|---|---|---|---|
| `acct-shelterluv` | ACCT Philly | Philadelphia, PA | Shelterluv | 13458 | `ACCT-A-` | 121 (2026-12-08; see note 1) | shelterluv.com disallows only `/admin/` | Not cleared. Shelterluv terms items 5 and 6 apply. Covered by decision B, see Terms. |
| `paws-philly-shelterluv` | PAWS Philadelphia | Philadelphia, PA | Shelterluv | 14408 | `PHLP-A-` | 21 (2026-12-08) | shelterluv.com disallows only `/admin/` | Not cleared. Same as ACCT. |
| `mdspca-shelterluv` | Maryland SPCA | Baltimore, MD | Shelterluv | 40863 | `MDSP-A-` | 36 (2026-12-08) | shelterluv.com disallows only `/admin/` | Not cleared. Same as ACCT. |
| `barcs-petango` | BARCS | Baltimore, MD | Petango | — | — | 96 (2026-12-09; locally synced) | `ws.petango.com` has no robots file | Unread; risk accepted by Abel, 2026-12-09. |
| `awanj-petango` | Animal Welfare Association | Voorhees, NJ | Petango | — | — | 23 (2026-12-09; locally synced) | `ws.petango.com` has no robots file | Unread; risk accepted by Abel, 2026-12-09. |

## Wave 2

| Source key | Shelter | City, state | Adopt page | robots.txt | Terms status |
|---|---|---|---|---|---|
| `luzerne-petango` | SPCA of Luzerne County | Wilkes-Barre, PA | https://www.spcaluzernecounty.org/adoption/available-pets/dogs.html | Listing path allowed; widget has no robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |
| `aacspca-petango` | SPCA of Anne Arundel County | Annapolis, MD | https://aacspca.org/adoptable-animal-search/ | Listing path allowed; widget has no robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |
| `fairfaxcounty-petango` | Fairfax County Animal Shelter | Fairfax, VA | https://www.fairfaxcounty.gov/animalservices/adopt-dog | Listing path allowed; widget has no robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |
| `bentoncounty-petango` | Benton County Canine Shelter | Kennewick, WA | https://www.bentoncountywa.gov/services/public_services/canine_shelter/adoptions.php | No site or widget robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |
| `pawmetto-petango` | Pawmetto Lifeline | Columbia, SC | https://pawmettolifeline.org/adoption/adopt-a-dog/ | Listing path allowed; widget has no robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |
| `rochester-petango` | Rochester Animal Services | Rochester, NY | https://www.cityofrochester.gov/departments/department-recreation-and-human-services-drhs/adopt-dog | Listing path allowed; widget has no robots file | Terms unread, risk accepted by Abel 2026-12-09, same guard rails. |

## Wave 3

| Source key | Shelter | City, state | GID | Animal-ID prefix | Dogs seen, latest dry run | Adopt page | robots.txt | Terms status |
|---|---|---|---:|---|---:|---|---|---|
| `humaneanimalpartners-shelterluv` | Humane Animal Partners | Wilmington, DE | 3534 | `DEL-A-` | 43 | https://www.humaneanimalpartners.org/adopt/dogs/ | Adopt path allowed; 3-second crawl delay | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `berksarl-shelterluv` | Animal Rescue League of Berks County | Birdsboro, PA | 1347 | `ARLB-A-` | 21 | https://berksarl.org/dogs/ | Adopt path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `hstb-shelterluv` | Humane Society of Tampa Bay | Tampa/Clearwater, FL | 5937 | `HSTB-A-` | 120 | https://hstb.org/dog-adoption/ | Adopt path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `humanesocietyncfl-shelterluv` | Humane Society of North Central Florida | Gainesville, FL | 817 | `CHUA-A-` | 42 | https://www.humanesocietyncfl.org/adopt/dogs-puppies/ | Public path allowed; no disallow rules | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `houstonhumane-shelterluv` | Houston Humane Society | Houston, TX | 100000960 | `HHTX-A-` | 138 | https://www.houstonhumane.org/adopt-a-pet/dog-adoptables | Adopt path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `anticruelty-shelterluv` | Anti-Cruelty | Chicago, IL | 100000846 | `ACIL-A-` | 20 | https://anticruelty.org/adoptable-backup | Adopt path allowed; search=yes, ai-train=no, use=reference | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `angelcitypits-shelterluv` | Angel City Pit Bulls | Los Angeles, CA | 1091 | `ACPB-A-` | 27 | https://www.angelcitypits.org/available-dogs | Adopt path allowed; 10-second crawl delay | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |

## Wave 4

| Source key | Shelter | City, state | GID | Animal-ID prefix | Dogs seen, dry run | Adopt page | robots.txt | Terms status |
|---|---|---|---:|---|---:|---|---|---|
| `highcountry-shelterluv` | High Country Humane | Flagstaff, AZ | 13575 | `HCHF-A-` | 97 | https://highcountryhumane.org/adopt-dog/ | Public path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `pawsatlanta-shelterluv` | PAWS Atlanta | Atlanta, GA | 13912 | `PATL-A-` | 69 | https://www.pawsatlanta.org/adopt/dogs | No applicable disallow | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `carteretcounty-shelterluv` | Carteret County Humane Society | Newport, NC | 100000209 | `TSNC-A-` | 59 | https://cchsshelter.com/dogs/ | Public path allowed; 30-second crawl delay | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `ashevillehumane-shelterluv` | Asheville Humane Society | Asheville, NC | 1579 | `AHS-A-` | 34 | https://www.ashevillehumane.org/adopt/dogs-adopt/ | Public path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `etowahvalley-shelterluv` | Etowah Valley Humane Society | Cartersville, GA | 3951 | `EVHS-A-` | 29 | https://etowahvalleyhumane.org/adopt/adoptable-pets/ | Public path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `hstennessee-shelterluv` | Humane Society of the Tennessee Valley | Knoxville, TN | 100001653 | `HSTV-A-` | 19 | https://www.humanesocietytennessee.org/adoptable-pets/ | Public path allowed | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |
| `hswestmi-shelterluv` | Humane Society of West Michigan | Grand Rapids, MI | 5968 | `HSWM-A-` | 18 | https://www.hswestmi.org/adoptabledogs | Public path allowed; dotbot crawl delay 10 seconds | terms: Shelterluv v1.1 s.11 forbids scripted harvesting, risk accepted by Abel 2026-12-09, same guard rails |

Notes:

1. ACCT showed 126 dogs in an earlier dry run on 2026-12-08 and 121 in a
   later one the same day, each equal to the total the source reported at
   that moment. The list changes during the day; both runs passed the
   count check.
2. Dry runs were local only. Nothing was stored, and nothing ran against
   the hosted database.
3. PSPCA (Petango, account 846) is in the registry but not in this table.
   Steven still has to confirm it is in the pilot. Its terms and robots
   check is not recorded.
4. robots.txt results come from the 2026-12-08 check in the task notes.
   `ws.petango.com` has no robots file.
5. Wave 1 has five sources. The plan asks for about 10 per wave. The
   approved wave list lives in `src/lib/scraping/waves.ts` and only a
   listed source may be published by the pipeline.

## Terms and consent

Read this before any shelter enters a wave.

**Shelterluv terms (v1.1, effective 2026-10-08, section 11).** Two items
matter most:

- Item 6: users may not "use any high volume automatic, electronic or
  manual process to access, search or harvest information from the
  Services" ... "(including without limitation robots, spiders or scripts)".
- Item 5: users may not "access any content available on or via the
  Services through any technology or means other than those provided by
  the Services or authorized by us".

Section 4 also limits the license to "your personal or non-commercial
purposes". The terms say nothing about embeds, feeds, or listings. They do
not say who owns the listing data and photos.

Our Shelterluv adapters call Shelterluv's backing endpoint from a headless
browser run by DOGSRUN. That is not the shelter's own embed on the
shelter's own website. Low volume does not clearly avoid item 6, and item 5
does not depend on volume. This is a reading of the text, not legal advice.

**Abel's decision B (2026-12-08).** He accepts the terms risk knowingly, for
a few low-volume shelters. Scope:

- Only the three Shelterluv shelters in Wave 1: ACCT Philly, PAWS
  Philadelphia, and Maryland SPCA.
- No other Shelterluv shelters were covered by this decision at the time.
- This accepts the terms risk only. It is not the production yes. Migrations,
  any sync against the hosted database, the first public publish, scheduled
  jobs, deploys, and merges to main each still need their own explicit yes.

**Abel's decision (2026-12-09).** He accepts the Shelterluv terms risk for
the seven Round 2 shelters in Wave 3. This accepts the risk only; it is not
the production yes. The same guard rails above apply.

Guard rails that stay:

- One list request per run, at most every few hours.
- Stop on 403, 429, or CAPTCHA. Never work around a block: no proxies, no
  CAPTCHA solving, no rotating identity.
- A per-source kill switch.
- The opt-out registry is honored at once.
- Hide, never delete.

If Shelterluv blocks access or sends a notice, stop and fall back to the
consent path.

**Consent path (runs in parallel).**

- A shelter generates a read-only Shelterluv API key and gives it to us.
  This replaces scraping for that shelter. The shelter can revoke it any
  time. We still need to check with Shelterluv that a key given to DOGSRUN
  is allowed.
- The RescueGroups feed. The shelter opts in. Its terms apply, including
  hotlinked photos and removal within one business day.
- A shelter's own website, after reading that site's terms and robots file.
  Not the platform's backing endpoint.

**Petango.** Petango/PetPlace terms are UNREAD.
petango.com redirects to petplace.com; the terms page is client-rendered,
and the widget host returned 403 to plain fetches. Abel accepted this risk
for BARCS, AWA, and the six Wave 2 shelters on 2026-12-09. This approval
does not authorize any additional Petango source or production
sync/publishing.

The same guard rails as Shelterluv decision B apply:

- Low-volume requests only.
- Stop on 403, 429, or CAPTCHA. Never work around a block.
- Keep a per-source kill switch.
- Pause a shelter the same day it asks us to stop.

Any shelter that asks us to stop is paused the same day.

Petango `reportedTotal()` makes one separate, key-protected GET per sync to
`wsAdoption.asmx/AdoptableSearch` and counts unique records with a numeric
ID and `Species` exactly `Dog`. Mixed-species records are filtered out. A
missing, malformed, changed, unavailable, or oversized count response fails
the run before planning, so no dogs are written or hidden; 403, 429, and
CAPTCHA blocks also stop the run. All Petango responses are capped at 8 MiB
and use the honest `DOGSRUN-scraper/0.1 (+https://dogsrun.org)` User-Agent.

Nothing in this section is legal advice.

## Candidates not yet adapter-ready

These are not in any wave. Each needs a terms and robots check first.

- **Humane Animal Rescue (Pittsburgh)**: uses Shelterluv behind its own
  WordPress list, with no embed ID. The Shelterluv terms above apply.
- **Faithful Friends** and **ACCT-style 403 responses to plain requests**:
  a plain request gets a 403. Do not work around it.

## How shelter accounts work

Scraped dogs do not need an account: since 2026-12-08 they belong to an
unclaimed shelter stub until the shelter claims it (see the checklist at the
end). The rest of this section describes the account a shelter creates when
it registers or claims.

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

### 1. ACCT Philly — dry-run verified (not run against hosted)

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
  `GET /api/v3/available-animals/13458`. This endpoint is the one covered by
  the Terms section above.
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
  501(c)(3) PDF, (d) admin approves at dogsrun.org/admin. Until it claims
  its stub, imported dogs belong to the stub (`dogs.unclaimed_shelter_id`);
  an approved claim moves them to the org (`dogs.shelter_id = <org id>`).
- Also needed: the first-notice email should ask ACCT to connect a read-only
  Shelterluv key (consent path above).

### 2. PSPCA — dry-run verified Nov 11, 2026 (not run against hosted)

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
- Terms: Petango terms NOT read (see Terms section).
- DOGSRUN account: **pending-invite** — no org row exists that Friday
  could verify (live Supabase unreachable from indra, see blocker above).
  Do not invite until Steven confirms PSPCA is in the pilot. No fake
  shelter account, ever (Abel, Nov 11, 2026): PSPCA stays pending-invite
  until it registers itself.
- Needed to activate: (a) Steven confirms PSPCA is in the pilot,
  (b) run `scripts/invite-shelter-org.ts --email adoptions@pspca.org
  --name "Pennsylvania SPCA"`, (c) PSPCA sets its own password via the
  link, completes /register with its 501(c)(3) PDF, (d) admin approves
  at dogsrun.org/admin. Until it claims its stub, imported dogs belong to
  the stub (`dogs.unclaimed_shelter_id`); an approved claim moves them to
  the org (`dogs.shelter_id = <org id>`).

### 3. Petfinder API v2 — status unverified, not built

- What it was: an official Petfinder feed (`/v2/animals`, OAuth2 client
  credentials). It was a feed, not a shelter. No DOGSRUN shelter account
  was ever created for Petfinder.
- Status: retired. `docs/continuous-scraping-plan.md` records a Nov 11, 2026
  check that the API ended on Dec 2, 2025 and that no new key can be
  created, and `src/lib/scraping/types.ts` marks the value retired. The
  national-rollout research (2026-12-08) could not confirm it independently:
  the Petfinder developer page returned HTTP 403 to a plain fetch. Abel
  opening the developer page in a browser would settle it, but nothing here
  depends on the answer.
- Adapter: will NOT be built for now. Source name `petfinder-api` remains in
  `src/lib/scraping/types.ts` only as a retired value (marked there);
  no new code may use it as a live source.
- Plan order: consent-based feeds first, then platform adapters, then
  AI-written adapters for custom sites (see `docs/continuous-scraping-plan.md`).

### 4. PAWS Philadelphia — Wave 1, dry-run verified (not run against hosted)

- Address: 100 N 2nd St, Philadelphia, PA (from prior research; re-verify
  before contacting).
- System: Shelterluv, shelter ID **14408**. Source `paws-philly-shelterluv`,
  prefix `PHLP-A-`. Adapter config is in `src/lib/scraping/registry.ts`.
- Dry run (2026-12-08): 21 dogs, count check ok.
- Terms: not cleared. Shelterluv terms apply. Covered by decision B only.
- DOGSRUN account: not started. Use the consent path (read-only key or
  registration) before any production run.

### 5. Morris Animal Refuge — PLANNED, unverified

- Address: 1242 Lombard St, Philadelphia, PA (from prior research; re-verify
  before contacting).
- System: unverified. Do not scrape until confirmed on its own site.
- DOGSRUN account: not started.

### 6. Maryland SPCA — Wave 1, dry-run verified (not run against hosted)

- System: Shelterluv, shelter ID **40863**. Source `mdspca-shelterluv`,
  prefix `MDSP-A-`. Config is in `src/lib/scraping/registry.ts`.
- Dry run (2026-12-08): 36 dogs, count check ok.
- Terms: not cleared. Shelterluv terms apply. Covered by decision B only.
- DOGSRUN account: not started. Use the consent path before any production
  run.

## Scheduled sync

A nightly GitHub Actions refresh of every approved source exists but is off until the owner enables it. How to
enable it, the secret names, guard rails and the blocked-source runbook: `docs/scheduled-sync.md`.

## Adding a new source (checklist)

0. Record the terms and robots check in this file first. No source enters a
   wave without that line.
1. Add a section above with address, phone, email, system, shelter ID,
   adapter status, and account status. Add a row to the Wave 1 table
   (or the next wave's table).
2. Build the adapter in `src/lib/scraping/adapters/<source>.ts` with a
   dry-run CLI and unit tests; verify live in dry-run only.
3. Add the entry to `src/lib/scraping/registry.ts` and check it with a local
   dry run (`scripts/scrape-source.ts <key>`).
4. Adding the key to `src/lib/scraping/waves.ts` is the approval to publish
   it; merging that change to main needs Abel's explicit yes. The sync
   (`scripts/sync-source.ts`, local database only unless Abel approves a
   hosted run) creates an unclaimed shelter stub that owns the imported
   dogs. No account is created for the shelter. Inviting a shelter with
   `scripts/invite-shelter-org.ts` is optional and separate: the shelter
   registers, claims the stub, and an admin approves, which moves the dogs
   to its organization.
