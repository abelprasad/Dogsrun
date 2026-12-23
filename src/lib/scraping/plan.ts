/**
 * Change planner for one successful scrape of one source (plan decision 8). Pure, no I/O.
 *
 * - Seen dogs: update (and unhide if they were hidden).
 * - New dogs: insert.
 * - A live dog that is missing: the FIRST miss changes nothing (it may be a glitch); a SECOND consecutive miss
 *   (its last_checked_at is older than the previous good run) hides it. Never deleted.
 * - Never mass-hide: if a run would hide more than max(3, 30% of the live dogs), it reports that and hides only
 *   the dogs unseen for 72 hours or more, oldest first, up to that same limit. A fresh mass miss (a broken or
 *   partial scrape) therefore hides nobody, while real departures drain over a few nights instead of piling up.
 */
import type { ScrapedDog } from './types'

export type ExistingDog = {
  id: string
  source_id: string
  last_checked_at: string | null
  hidden_at: string | null
  status: string
}

export type ChangePlan = {
  toInsert: ScrapedDog[]
  toUpdate: { id: string; dog: ScrapedDog; unhide: boolean }[]
  toHide: string[]
  hideBlocked: boolean
  /** Dogs that missed two runs but stay listed because the breaker held them back. */
  staleLeft: number
  firstMisses: number
}

export const MAX_HIDE_SHARE = 0.3
export const MIN_HIDE_ALLOWANCE = 3
export const HIDE_RELEASE_HOURS = 72
/** Start of the run reason recorded when the mass-hide breaker trips; verify-run reads it back. */
export const HIDE_BLOCKED_PREFIX = 'hiding blocked'
const LIVE_STATUSES = new Set(['available', 'urgent'])

/** Most dogs one run may hide from a source with this many live dogs. */
export const hideLimit = (live: number) => Math.max(MIN_HIDE_ALLOWANCE, Math.floor(live * MAX_HIDE_SHARE))

const liveDogs = (existing: ExistingDog[]) => existing.filter((d) => d.hidden_at === null && LIVE_STATUSES.has(d.status))

/**
 * The list sizes the gate compares a new scrape with: every live dog, and the live dogs the last good run
 * confirmed. Stale dogs the breaker would not hide are in the first but not the second.
 */
export function liveBaselines(existing: ExistingDog[], previousOkAt: string | null): { live: number; confirmed: number } {
  const live = liveDogs(existing)
  const prevOk = previousOkAt ? Date.parse(previousOkAt) : null
  const confirmed = prevOk === null
    ? live.length
    : live.filter((d) => d.last_checked_at !== null && Date.parse(d.last_checked_at) >= prevOk).length
  return { live: live.length, confirmed }
}

export function planChanges(args: {
  existing: ExistingDog[]
  scraped: ScrapedDog[]
  previousOkAt: string | null
  /** Time of this run, for the 72-hour release. */
  now: Date
}): ChangePlan {
  const bySourceId = new Map(args.existing.map((d) => [d.source_id, d]))
  const seen = new Set(args.scraped.map((d) => d.sourceId))
  const toInsert: ScrapedDog[] = []
  const toUpdate: ChangePlan['toUpdate'] = []

  for (const dog of args.scraped) {
    const prior = bySourceId.get(dog.sourceId)
    if (!prior) toInsert.push(dog)
    else toUpdate.push({ id: prior.id, dog, unhide: prior.hidden_at !== null })
  }

  const live = liveDogs(args.existing)
  const missing = live.filter((d) => !seen.has(d.source_id))
  const prevOk = args.previousOkAt ? Date.parse(args.previousOkAt) : null
  const secondMiss = missing.filter(
    (d) => prevOk !== null && d.last_checked_at !== null && Date.parse(d.last_checked_at) < prevOk,
  )

  const limit = hideLimit(live.length)
  const hideBlocked = secondMiss.length > limit
  let hide = secondMiss
  if (hideBlocked) {
    const cutoff = args.now.getTime() - HIDE_RELEASE_HOURS * 3_600_000
    hide = secondMiss
      .filter((d) => Date.parse(d.last_checked_at!) <= cutoff)
      .sort((a, b) => Date.parse(a.last_checked_at!) - Date.parse(b.last_checked_at!))
      .slice(0, limit)
  }
  return {
    toInsert,
    toUpdate,
    toHide: hide.map((d) => d.id),
    hideBlocked,
    staleLeft: secondMiss.length - hide.length,
    firstMisses: missing.length - secondMiss.length,
  }
}
