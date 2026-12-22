/**
 * Publish gate for one scrape run (plan: PLAN-national-rollout "Approval gate"). Pure.
 *
 * A run is trustworthy when the list is non-empty, matches the count the source reports, every dog has a name,
 * almost every dog has a photo or breed, ids are unique, and the size did not jump against the last good run.
 * A run that fails the gate changes nothing (the previous list stays, nothing is hidden).
 *
 * `countVerified` is true only when the source reported a total AND it matched. A brand-new source is
 * auto-approved only when countVerified (Abel: "auto-publish on count match only"); a source that reports no
 * total keeps pending_approval for a human.
 */
import { checkCount } from './check-count'
import type { ScrapedDog } from './types'

export const MIN_PHOTO_OR_BREED_SHARE = 0.9
/** Size-jump check only applies once there is a meaningful previous list. */
export const JUMP_CHECK_MIN_PREVIOUS = 10
export const JUMP_MIN_FACTOR = 0.5
export const JUMP_MAX_FACTOR = 2

export type GateInput = {
  scraped: ScrapedDog[]
  reportedTotal: number | null
  /** Live (not hidden) dogs of this source before the run: the limit for a list that grew. */
  previousLiveCount: number
  /** Live dogs the last good run confirmed: the limit for a list that shrank. Defaults to previousLiveCount. */
  previousConfirmedCount?: number
}

export type GateResult = { ok: boolean; countVerified: boolean; reasons: string[] }

export function evaluateRun({ scraped, reportedTotal, previousLiveCount, previousConfirmedCount = previousLiveCount }: GateInput): GateResult {
  const reasons: string[] = []
  if (scraped.length === 0) {
    return { ok: false, countVerified: false, reasons: ['empty scrape (zero dogs is a failed run, not an empty import)'] }
  }

  const count = checkCount(scraped.length, reportedTotal)
  if (!count.ok) reasons.push(`count check failed: ${count.message}`)
  const countVerified = count.ok && reportedTotal !== null

  if (scraped.some((d) => !d.name?.trim())) reasons.push('a dog has no name')
  if (new Set(scraped.map((d) => d.sourceId)).size !== scraped.length) reasons.push('duplicate source ids in one scrape')

  const good = scraped.filter((d) => (d.photoUrls?.length ?? 0) > 0 || (d.breed ?? '').trim() !== '').length
  if (good / scraped.length < MIN_PHOTO_OR_BREED_SHARE) {
    reasons.push(`only ${good} of ${scraped.length} dogs have a photo or breed (need ${MIN_PHOTO_OR_BREED_SHARE * 100}%)`)
  }

  // Shrinking is measured against what the last good run confirmed, so stale dogs cannot lock a source out.
  // Growing is measured against everything live, so a list recovering after a dip is not a jump.
  if (previousConfirmedCount >= JUMP_CHECK_MIN_PREVIOUS && scraped.length / previousConfirmedCount < JUMP_MIN_FACTOR) {
    reasons.push(`list size jumped: ${previousConfirmedCount} before, ${scraped.length} now`)
  }
  if (previousLiveCount >= JUMP_CHECK_MIN_PREVIOUS && scraped.length / previousLiveCount > JUMP_MAX_FACTOR) {
    reasons.push(`list size jumped: ${previousLiveCount} before, ${scraped.length} now`)
  }

  return { ok: reasons.length === 0, countVerified, reasons }
}
