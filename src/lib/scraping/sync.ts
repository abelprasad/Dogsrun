/**
 * Sync one registered source into the database (plan: PLAN-national-rollout).
 *
 *   scrape -> gate -> plan -> apply -> record
 *
 * Rules (plan decisions 8, 9, 12): a failed, blocked, empty or implausible scrape changes nothing and is
 * recorded; dogs are hidden (hidden_at), never deleted; a new source is published (pending_approval ->
 * approved) only when it is on an approved wave AND its count matched; a paused/opted-out or already claimed
 * stub is not synced (after a claim the shelter owns its dogs and manual edits must survive).
 *
 * Photos stay hotlinked (photo_url = the source's URL); copying to our own storage is a later step.
 * Writes use the service role passed in `db`; callers must make sure it points at the intended database.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { classifyDog } from '../classify'
import { dedupeExact } from './dedup'
import { evaluateRun } from './gate'
import { copyPhoto, mapPool } from './photos'
import { HIDE_BLOCKED_PREFIX, HIDE_RELEASE_HOURS, liveBaselines, planChanges, type ExistingDog } from './plan'
import type { SourceEntry } from './registry'
import { AdapterBlockedError, type ScrapedDog } from './types'
import { isApprovedSource } from './waves'

export type SyncSummary = {
  source: string
  outcome: 'ok' | 'blocked' | 'failed' | 'skipped'
  reasons: string[]
  seen: number
  inserted: number
  updated: number
  hidden: number
  firstMisses: number
  published: boolean
  photosCopied: number
}

type Stub = {
  id: string
  source_status: string
  claimed_at: string | null
  last_ok_at: string | null
  consecutive_failures: number
}

const BATCH = 100
const PHOTO_CONCURRENCY = 4
const EXISTING_PAGE = 1000
const MIN_STORED_SHARE = 0.9

const MIN_EPOCH_S = 946684800 // 2000-01-01
const MAX_EPOCH_S = 4102444800 // 2100-01-01
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/i
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

/**
 * Only two source formats are accepted: an ISO date/datetime (the calendar date is used as written, never shifted
 * across zones; a zone-less time is UTC) and Unix seconds in 2000..2100. Anything else (02/29/2026, "Feb 30 2026",
 * 2026-2-30, odd digit strings) is null. Real calendar dates only, years 1900 to 2100.
 */
function parseSourceDate(value: string | null | undefined): { date: string; iso: string } | null {
  if (!value) return null
  const text = String(value).trim()
  if (/^\d+$/.test(text)) {
    const seconds = Number(text)
    if (!(seconds >= MIN_EPOCH_S && seconds <= MAX_EPOCH_S)) return null
    const iso = new Date(seconds * 1000).toISOString()
    return { date: iso.slice(0, 10), iso }
  }
  const m = ISO.exec(text)
  if (!m) return null
  const [y, mo, d, hh = 0, mi = 0, ss = 0] = [m[1], m[2], m[3], m[4], m[5], m[6]].map((x) => (x === undefined ? 0 : Number(x)))
  const days = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > days[mo - 1] || hh > 23 || mi > 59 || ss > 59) return null
  let offsetMin = 0
  const zone = m[7]
  if (zone && zone.toUpperCase() !== 'Z') {
    const digits = zone.slice(1).replace(':', '')
    offsetMin = (zone[0] === '-' ? -1 : 1) * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2)))
    if (Math.abs(offsetMin) > 14 * 60 || Number(digits.slice(2)) > 59) return null
  }
  const ms = Date.UTC(y, mo - 1, d, hh, mi, ss) - offsetMin * 60_000
  const year = new Date(ms).getUTCFullYear()
  if (year < 1900 || year > 2100) return null
  return { date: `${m[1]}-${m[2]}-${m[3]}`, iso: new Date(ms).toISOString() }
}

/** 'YYYY-MM-DD' (as written for ISO input) or null. */
export function toIsoDate(value: string | null | undefined): string | null {
  return parseSourceDate(value)?.date ?? null
}
/** Same, as a full UTC timestamp for timestamptz columns. */
export function toIsoTimestamp(value: string | null | undefined): string | null {
  return parseSourceDate(value)?.iso ?? null
}

type Row = ReturnType<typeof toRow>

/** Insert in batches; a failed batch is retried row by row so one bad record never wedges a source. Returns the bad rows. */
export async function insertIsolated(
  db: Pick<SupabaseClient, 'from'>, rows: Row[], batch = BATCH,
): Promise<{ inserted: number; skipped: string[] }> {
  let inserted = 0
  const skipped: string[] = []
  for (let i = 0; i < rows.length; i += batch) {
    const chunk = rows.slice(i, i + batch)
    const { error } = await db.from('dogs').insert(chunk)
    if (!error) { inserted += chunk.length; continue }
    for (const row of chunk) {
      const { error: rowError } = await db.from('dogs').insert(row)
      if (rowError) skipped.push(row.source_id)
      else inserted++
    }
  }
  return { inserted, skipped }
}

function toRow(dog: ScrapedDog, entry: SourceEntry, stubId: string, runAt: string, copiedPhotoUrl: string | null) {
  const photo = dog.photoUrls[0] ?? null
  return {
    name: dog.name,
    breed: dog.breed || null,
    mix: dog.mix,
    age_years: dog.ageYears,
    weight_lbs: dog.weightLbs,
    sex: dog.sex,
    color: dog.color.length > 0 ? dog.color : null,
    description: dog.description || null,
    photo_url: copiedPhotoUrl ?? photo, // our copy when we have one, else the shelter's own image URL
    photo_source_url: photo,
    status: dog.status === 'adopted' ? 'adopted' : 'available',
    intake_date: toIsoDate(dog.intakeDate),
    euthanasia_date: toIsoTimestamp(dog.euthanasiaDate),
    state: entry.meta.state,
    source: entry.key,
    source_id: dog.sourceId,
    source_url: dog.sourceUrl,
    last_checked_at: runAt,
    unclaimed_shelter_id: stubId,
    hidden_at: null,
    // internal classification, derived on every insert and update (never from the shelter's text alone)
    ...classifyDog({ breed: dog.breed, mix: dog.mix, weight_lbs: dog.weightLbs, age_years: dog.ageYears }),
  }
}

export async function syncSource(entry: SourceEntry, db: SupabaseClient, now: Date = new Date()): Promise<SyncSummary> {
  const runAt = now.toISOString()
  const summary: SyncSummary = {
    source: entry.key, outcome: 'ok', reasons: [], seen: 0, inserted: 0, updated: 0, hidden: 0, firstMisses: 0, published: false, photosCopied: 0,
  }
  const adapter = entry.create()

  // The stub (the shelter's public listing) is created on the first run, pending approval.
  let { data: stub } = await db.from('unclaimed_shelters')
    .select('id, source_status, claimed_at, last_ok_at, consecutive_failures').eq('source', entry.key).maybeSingle<Stub>()
  if (!stub) {
    const { data, error } = await db.from('unclaimed_shelters').insert({
      name: adapter.shelterName, source: entry.key, city: entry.meta.city, state: entry.meta.state,
      website_url: entry.meta.websiteUrl, source_status: 'pending_approval',
    }).select('id, source_status, claimed_at, last_ok_at, consecutive_failures').single<Stub>()
    if (error || !data) throw new Error(`could not create the listing for ${entry.key}: ${error?.message}`)
    stub = data
  }
  if (stub.claimed_at || stub.source_status === 'paused' || stub.source_status === 'opted_out') {
    summary.outcome = 'skipped'
    summary.reasons.push(stub.claimed_at ? 'already claimed (the shelter owns its dogs now)' : `source is ${stub.source_status}`)
    return summary
  }

  const { data: run } = await db.from('sync_runs').insert({ source: entry.key, started_at: runAt, status: 'running' }).select('id').single()
  const finish = async (status: 'ok' | 'failed' | 'blocked', error: string | null, extra: Record<string, unknown> = {}, touchStub = true) => {
    // Every result is checked: a refused update is a reason, never silently dropped.
    if (run) {
      const { error: runError } = await db.from('sync_runs').update({
        finished_at: new Date().toISOString(), status, error,
        dogs_seen: summary.seen, dogs_new: summary.inserted, dogs_updated: summary.updated, dogs_removed: summary.hidden,
      }).eq('id', run.id)
      if (runError) summary.reasons.push(`could not finish the run row: ${runError.message}`)
    }
    if (!touchStub) return
    const { error: stubError } = await db.from('unclaimed_shelters').update({
      last_run_at: runAt,
      consecutive_failures: status === 'ok' ? 0 : stub!.consecutive_failures + 1,
      ...extra,
    }).eq('id', stub!.id)
    if (stubError) summary.reasons.push(`could not update the listing: ${stubError.message}`)
  }

  // Everything after the run row exists is guarded: any throw ends in a recorded failure, never a stuck "running" row.
  try {
    await runSync()
  } catch (error) {
    summary.outcome = 'failed'
    summary.published = false
    summary.reasons.push(error instanceof Error ? error.message : String(error))
    try { await finish('failed', summary.reasons.join('; ')) } catch { /* the database itself is unreachable; nothing left to record */ }
  }
  return summary

  async function runSync(): Promise<void> {
    // 1. scrape
    let scraped: ScrapedDog[]
    let reported: number | null = null
    try {
      scraped = dedupeExact(await adapter.listDogs()).unique
      reported = (await adapter.reportedTotal?.()) ?? null
    } catch (error) {
      summary.outcome = error instanceof AdapterBlockedError ? 'blocked' : 'failed'
      summary.reasons.push(error instanceof Error ? error.message : String(error))
      await finish(summary.outcome, summary.reasons.join('; '))
      return
    }
    summary.seen = scraped.length

    // 2. gate
    // PostgREST caps a response at 1000 rows and hidden dogs are never deleted, so page through all of them
    // (stable order) or the vanish rule, unhide and the size-jump gate would work from a truncated list.
    const existingRows: unknown[] = []
    for (let from = 0; ; ) {
      const { data, error } = await db.from('dogs')
        .select('id, source_id, last_checked_at, hidden_at, status, photo_url, photo_source_url')
        .eq('unclaimed_shelter_id', stub!.id).order('id').range(from, from + EXISTING_PAGE - 1)
      if (error) throw new Error(`could not read existing dogs: ${error.message}`)
      if (!data || data.length === 0) break
      existingRows.push(...data)
      from += data.length
    }
    const existing = (existingRows ?? []) as (ExistingDog & { photo_url: string | null; photo_source_url: string | null })[]
    const baselines = liveBaselines(existing, stub!.last_ok_at)
    const gate = evaluateRun({
      scraped, reportedTotal: reported, previousLiveCount: baselines.live, previousConfirmedCount: baselines.confirmed,
    })
    if (!gate.ok) {
      summary.outcome = 'failed'
      summary.reasons.push(...gate.reasons)
      await finish('failed', gate.reasons.join('; '), { last_reported_total: reported })
      return
    }

    // 3. plan
    const plan = planChanges({ existing, scraped, previousOkAt: stub!.last_ok_at, now })
    summary.firstMisses = plan.firstMisses
    if (plan.hideBlocked) {
      summary.reasons.push(`${HIDE_BLOCKED_PREFIX}: too many dogs missing at once (never mass-hide), hiding ${plan.toHide.length} unseen for ${HIDE_RELEASE_HOURS}h+, ${plan.staleLeft} stale still listed`)
    }

    const existingById = new Map(existing.map((d) => [d.id, d]))
    // Cover photos: copy new ones; an update keeps our existing copy while the source image is unchanged.
    const needsCopy = (dog: ScrapedDog, prior?: { photo_url: string | null; photo_source_url: string | null }) => {
      const url = dog.photoUrls[0]
      return Boolean(url) && !(prior && prior.photo_source_url === url && prior.photo_url && prior.photo_url !== url)
    }
    const download = async (dog: ScrapedDog) => {
      const url = await copyPhoto(db, dog.photoUrls[0], entry.key, dog.sourceId)
      if (url) summary.photosCopied++ // counts real downloads only, not reused copies
      return url
    }
    const insertCopies = await mapPool(plan.toInsert, PHOTO_CONCURRENCY, (d) => (needsCopy(d) ? download(d) : Promise.resolve(null)))
    const updateCopies = await mapPool(plan.toUpdate, PHOTO_CONCURRENCY, (u) => {
      const prior = existingById.get(u.id)
      return needsCopy(u.dog, prior) ? download(u.dog) : Promise.resolve(prior?.photo_url ?? null)
    })

    // The scrape and the photo copies can take minutes: re-read the stub so a pause, opt-out or claim that landed
    // meanwhile wins and nothing is written.
    // ponytail: a change in the few ms between this read and the writes below still slips through; a DB-side check would close it.
    const { data: fresh, error: freshError } = await db.from('unclaimed_shelters')
      .select('source_status, claimed_at').eq('id', stub!.id).maybeSingle<Pick<Stub, 'source_status' | 'claimed_at'>>()
    if (freshError || !fresh) throw new Error(`could not re-read the listing: ${freshError?.message ?? 'not found'}`)
    if (fresh.claimed_at || fresh.source_status === 'paused' || fresh.source_status === 'opted_out') {
      summary.outcome = 'skipped'
      summary.reasons.push('stub changed during the run')
      await finish('failed', 'stub changed during the run', {}, false)
      return
    }

    // 4. apply
    try {
      const inserts = plan.toInsert.map((d, i) => toRow(d, entry, stub!.id, runAt, insertCopies[i]))
      const { inserted, skipped } = await insertIsolated(db, inserts)
      summary.inserted = inserted
      const bad = [...skipped]
      // ponytail: one UPDATE per seen dog. Fine at tens to low hundreds per shelter; batch via an RPC if a source
      // grows past ~1,000 dogs (partial unique index (source, source_id) blocks a plain upsert).
      for (const [i, u] of plan.toUpdate.entries()) {
        const { error } = await db.from('dogs').update(toRow(u.dog, entry, stub!.id, runAt, updateCopies[i])).eq('id', u.id)
        if (error) bad.push(u.dog.sourceId)
        else summary.updated++
      }
      if (bad.length > 0) summary.reasons.push(`skipped ${bad.length} dogs: ${bad.slice(0, 10).join(', ')}${bad.length > 10 ? ', ...' : ''}`)
      // A run that stored fewer than 90% of what it saw is not ok: no publish, no last_ok_at, no hiding.
      if (summary.inserted + summary.updated < MIN_STORED_SHARE * scraped.length) {
        summary.outcome = 'failed'
        summary.reasons.push(`only ${summary.inserted + summary.updated} of ${scraped.length} dogs could be stored (need ${MIN_STORED_SHARE * 100}%)`)
        await finish('failed', summary.reasons.join('; '), { last_reported_total: reported })
        return
      }
      if (plan.toHide.length > 0) {
        const { error } = await db.from('dogs').update({ hidden_at: runAt }).in('id', plan.toHide)
        if (error) throw new Error(`hide failed: ${error.message}`)
      }
      summary.hidden = plan.toHide.length
    } catch (error) {
      // Recorded, not thrown: a half-applied run must not leave the run row stuck at "running". The next run
      // continues from whatever was written (inserts are keyed on source_id).
      summary.outcome = 'failed'
      summary.reasons.push(error instanceof Error ? error.message : String(error))
      await finish('failed', summary.reasons.join('; '), { last_reported_total: reported })
      return
    }

    // 5. publish a new source only inside an approved wave, on a verified count match. Conditional on the status
    // still being pending_approval, and `published` is set only when that row really came back updated.
    if (stub!.source_status === 'pending_approval' && gate.countVerified && isApprovedSource(entry.key)) {
      const { data: updated, error } = await db.from('unclaimed_shelters')
        .update({ source_status: 'approved', approved_by: 'auto:count-match', approved_at: runAt })
        .eq('id', stub!.id).eq('source_status', 'pending_approval').select('id')
      if (error) summary.reasons.push(`could not publish: ${error.message}`)
      else if (!updated || updated.length === 0) summary.reasons.push('not published: the listing is no longer pending approval')
      else summary.published = true
    }
    await finish('ok', summary.reasons.join('; ') || null, { last_ok_at: runAt, last_reported_total: reported })
  }
}
