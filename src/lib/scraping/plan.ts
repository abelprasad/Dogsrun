/**
 * Change planner for one successful scrape of one source (plan decision 8). Pure, no I/O.
 *
 * - Seen dogs: update (and unhide if they were hidden).
 * - New dogs: insert.
 * - A live dog that is missing: the FIRST miss changes nothing (it may be a glitch); a SECOND consecutive miss
 *   (its last_checked_at is older than the previous good run) hides it. Never deleted.
 * - Never mass-hide: if a run would hide more than max(3, 30% of the live dogs), hide nobody and report it.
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
  firstMisses: number
}

export const MAX_HIDE_SHARE = 0.3
export const MIN_HIDE_ALLOWANCE = 3
const LIVE_STATUSES = new Set(['available', 'urgent'])

export function planChanges(args: { existing: ExistingDog[]; scraped: ScrapedDog[]; previousOkAt: string | null }): ChangePlan {
  const bySourceId = new Map(args.existing.map((d) => [d.source_id, d]))
  const seen = new Set(args.scraped.map((d) => d.sourceId))
  const toInsert: ScrapedDog[] = []
  const toUpdate: ChangePlan['toUpdate'] = []

  for (const dog of args.scraped) {
    const prior = bySourceId.get(dog.sourceId)
    if (!prior) toInsert.push(dog)
    else toUpdate.push({ id: prior.id, dog, unhide: prior.hidden_at !== null })
  }

  const live = args.existing.filter((d) => d.hidden_at === null && LIVE_STATUSES.has(d.status))
  const missing = live.filter((d) => !seen.has(d.source_id))
  const prevOk = args.previousOkAt ? Date.parse(args.previousOkAt) : null
  const secondMiss = missing.filter(
    (d) => prevOk !== null && d.last_checked_at !== null && Date.parse(d.last_checked_at) < prevOk,
  )

  const limit = Math.max(MIN_HIDE_ALLOWANCE, Math.floor(live.length * MAX_HIDE_SHARE))
  const hideBlocked = secondMiss.length > limit
  return {
    toInsert,
    toUpdate,
    toHide: hideBlocked ? [] : secondMiss.map((d) => d.id),
    hideBlocked,
    firstMisses: missing.length - secondMiss.length,
  }
}
