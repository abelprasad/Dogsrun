# Scheduled sync

A GitHub Actions workflow (`.github/workflows/scheduled-sync.yml`) refreshes every approved-wave shelter source
every night, so adopted dogs drop off and new dogs appear without anyone running a sync by hand. It is **off by
default**: until the repository owner sets the variables below, the job is skipped and nothing runs.

Enabling it is a production change (it writes to the live database every night). That needs Abel's explicit yes.
A scheduled workflow only runs from the default branch, so it does nothing until this is merged to `main`.

## What a run does

1. `npx tsx scripts/sync-wave.ts` runs every source in `APPROVED_WAVES` (`src/lib/scraping/waves.ts`), one at a
   time, with a 20 second pause between sources. It uses the same `syncSource` engine as `sync-source.ts`.
   One JSON line per source, then a totals line. A source that fails or is blocked does not stop the rest.
2. `npx tsx scripts/verify-sync-run.ts` (read only) checks the result and writes a table to the run's summary page:
   - the latest `sync_runs` row of each source is `ok` (a paused, opted-out or claimed source counts as skipped);
   - `dogs_seen` is not below 50% of the previous successful run's;
   - dogs hidden in the run are within the planner's limit, max(3, 30%) of the list before hiding;
   - `last_ok_at` is within 36 hours.
   Exit 1 on any anomaly, so the run goes red. A tripped mass-hide breaker is shown as a `warning:` in the table,
   with the number of stale dogs still listed; it does not turn the run red.

Exit codes of `sync-wave.ts`: 0 every source ok or skipped, 2 any blocked or failed, 3 refused (hosted database
without approval), 1 usage or unexpected error. `verify-sync-run.ts`: 0 fine, 1 anomaly or error, 3 refused.

Expected runtime: roughly 45 to 90 minutes for the 25 sources (estimate, not measured: about 8 minutes is the
pauses, the rest is Chromium scraping and photo copies; the job has a 150 minute timeout). Actions minutes: a
public repository's standard runners are free. If the repository ever becomes private, budget about 30 to 45
hours of runner time a month against the plan's free allowance.

## Enable it (Abel)

GitHub: repository **Settings > Secrets and variables > Actions**.

**Variables** (tab "Variables"):

| Name | Value | Meaning |
|---|---|---|
| `SUPABASE_URL` | the hosted project URL (`https://<ref>.supabase.co`) | the database to sync |
| `SYNC_ENABLED` | `yes` | master switch; anything else and the job is skipped |
| `HOSTED_SYNC_APPROVED` | `yes` | allows real writes to the hosted database. Without it `sync-wave.ts` refuses (exit 3) and the run fails loudly |

**Secrets** (tab "Secrets"):

- `SUPABASE_SERVICE_ROLE_KEY`
- the eight Petango widget keys, named by `petangoAuthkeyEnv` in `src/lib/scraping/adapters/petango.ts`
  (`PETANGO_AUTHKEY_` + the source key upper-cased, non-alphanumerics as `_`):
  `PETANGO_AUTHKEY_BARCS_PETANGO`, `PETANGO_AUTHKEY_AWANJ_PETANGO`, `PETANGO_AUTHKEY_LUZERNE_PETANGO`,
  `PETANGO_AUTHKEY_AACSPCA_PETANGO`, `PETANGO_AUTHKEY_FAIRFAXCOUNTY_PETANGO`,
  `PETANGO_AUTHKEY_BENTONCOUNTY_PETANGO`, `PETANGO_AUTHKEY_PAWMETTO_PETANGO`, `PETANGO_AUTHKEY_ROCHESTER_PETANGO`.
  (If a Petango key is missing that source fails with "Missing Petango authkey" and the others still run.)

Do a **manual dry run first**: Actions > "Scheduled sync" > Run workflow, leave `dry_run` ticked (the default),
optionally type one source key. A dry run scrapes only: it never touches the database and does not even receive
the database secrets. It needs `SYNC_ENABLED=yes` and the Petango secrets. Then untick `dry_run` for a first real
run of one source (`source` = e.g. `mdspca-shelterluv`) and read the summary table. After that the nightly
schedule (07:17 UTC, about 2 to 3 am US Eastern) takes over.

## Disable it

Set `SYNC_ENABLED` to anything other than `yes` (or delete the variable). To stop writes but keep scraping,
remove `HOSTED_SYNC_APPROVED`. To stop one shelter, pause it on the admin Sources page.

## Failed runs

A red run means at least one of: a source ended `blocked` or `failed` (exit 2), the hosted guard refused (exit 3:
`HOSTED_SYNC_APPROVED` is not `yes`), or the verification found an anomaly (exit 1). Open the run: the log has one
JSON line per source with its `reasons`, and the summary page has the table. A blocked or failed source changes
nothing in the database; its dogs stay as last seen. Notification is GitHub's default: an email about the failed
scheduled run goes to the person who last edited the workflow's cron line (normally the repo owner). There is no
other alerting.

GitHub **disables scheduled workflows in a public repository after 60 days without repository activity** (no
commits or the like). If the nightly refresh silently stops, re-enable it under the Actions tab.

## Guard rails (and where they are enforced)

| Rule | Enforced in |
|---|---|
| Off unless the owner opts in | job `if: vars.SYNC_ENABLED == 'yes'`; tested in `scheduled-sync-workflow.test.ts` |
| No hosted write without approval | `DOGSRUN_ALLOW_HOSTED_SYNC` is set only from `vars.HOSTED_SYNC_APPROVED == 'yes'`; `src/lib/scraping/db-guard.ts` refuses otherwise, in `sync-wave.ts`, `sync-source.ts` and `verify-sync-run.ts` |
| Only approved shelters | `selectKeys` takes keys from `APPROVED_WAVES` only; a typed `source` that is not in a wave is refused |
| Polite pace | 20 s between sources (`--delay-ms`), sequential, adapters keep their own delays; no retries anywhere |
| A block is never worked around | a 403, 429, CAPTCHA or zero-dog scrape ends that source as `blocked`/`failed` with no write; the runner does not retry or rotate anything |
| Paused or opted-out shelters are skipped | `syncSource` reads the listing first and skips `paused`, `opted_out` and claimed ones, and re-checks before writing |
| Dogs are never mass-hidden | second consecutive miss hides a dog (never deleted); a run that would hide more than max(3, 30%) hides only dogs unseen for 72+ hours, oldest first, up to that limit (`plan.ts`) |
| Count gate | a run whose dog count disagrees with the source's own total, is empty, or jumps in size fails and changes nothing (`gate.ts`). Shrinking is compared with the dogs the last good run confirmed (under 50% fails), growing with all live dogs (over 2x fails); each check needs at least 10 dogs in its baseline |
| No secrets in output | secrets are only passed through step `env`; no step echoes them; the summary holds only source keys and counts; Petango errors never carry the key |
| Least privilege | `permissions: contents: read`; manual `source` input reaches the shell only through an env var |

**User-Agent, honestly:** the Petango requests and photo downloads identify themselves (`DOGSRUN-scraper/0.1
(+https://dogsrun.org)`). The Shelterluv scraper drives headless Chromium with a Chrome-style User-Agent string
(`REALISTIC_USER_AGENT` in `adapters/shelterluv.ts`), which does not identify DOGSRUN. That is existing behaviour
the scheduled job inherits; see the terms notes in `docs/scraping-sources.md`.

## Runbook: a source is blocked

1. Read its log line. `reasons` says what happened (HTTP 403, HTTP 429, CAPTCHA or bot challenge, site changed,
   zero dogs, count mismatch).
2. Do not retry in a loop and do not work around it (no proxies, no CAPTCHA solving, no identity rotation). The
   next night's run is the retry.
3. If the shelter asked us to stop, pause it the same day on the admin Sources page (a permanent opt-out is the
   listing status `opted_out`, set by Abel). Paused and opted-out sources are skipped by the job.
4. If the block lasts two or three nights, pause the source and note it in `docs/scraping-sources.md`.
5. If many sources on one platform are blocked at once (a platform-wide 429 or challenge), set `SYNC_ENABLED` off
   and tell Abel; do not keep hammering the platform.
6. To check a source later without writing: manual run, `dry_run` ticked, `source` set to its key.

Local equivalents: `npx tsx scripts/sync-wave.ts --dry-run <source>` (no database), and for a local database
`npx tsx scripts/sync-wave.ts [source]`, as in the commands at the top of `scripts/sync-wave.ts`.
