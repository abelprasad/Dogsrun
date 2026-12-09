/**
 * DOGSRUN continuous scraping — normalized types + adapter interface.
 *
 * Phase 0–1. See docs/continuous-scraping-plan.md sections 4–5.
 * Everything maps into the existing `dogs` table fields; nothing new is
 * invented on the dog row. All writes go through API routes with the
 * service-role key (Phase 1); this phase writes nothing to Supabase.
 */

// A source key is any string registered in src/lib/scraping/registry.ts ('acct-shelterluv', 'pspca-petango', ...).
// It was a closed union; with many shelters the registry is the single list, so a new shelter is one registry entry.
export type ScrapingSource = string
// NOTE: 'petfinder-api' is RETIRED — Petfinder ended its API Dec 2, 2025
// (verified Nov 11, 2026) and is removed as a feed. The value stays in
// this union only so old rows still typecheck; no new code may use it
// as a live source. The plan is scraping-only.

export type ScrapedDogStatus = 'available' | 'adopted'

export type ScrapedSex = 'male' | 'female' | 'unknown'

export type ScrapedDog = {
  source: string // 'acct-shelterluv' | 'pspca-petango' | 'petfinder-api'
  sourceId: string // stable ID on the source site (e.g. 'ACCT-A-264698')
  sourceUrl: string // canonical listing URL, for the approval queue
  name: string
  breed: string
  mix: boolean
  ageYears: number | null // parsed from '2 years', '6 months', '8 weeks'
  weightLbs: number | null
  sex: ScrapedSex
  color: string[]
  description: string
  photoUrls: string[] // store URLs, do NOT re-host photos in this phase
  status: ScrapedDogStatus // source status, mapped later
  intakeDate: string | null
  euthanasiaDate: string | null // ACCT urgent dogs only, when shown
  scrapedAt: string // ISO timestamp of this scrape
  lastCheckedAt: string // ISO timestamp the source last confirmed this dog (== scrapedAt on a fresh scrape)
}

export interface ShelterAdapter {
  source: ScrapingSource
  shelterName: string
  /** Paginate until empty, polite delay. Throws AdapterBlockedError on a block. */
  listDogs(): Promise<ScrapedDog[]>
  /**
   * How many dogs the source itself says it has, when it exposes one
   * (a total field or a countable list). Null when it does not. Compare
   * against listDogs().length with checkCount().
   */
  reportedTotal?(): Promise<number | null>
}

/**
 * Why a run stopped without producing a usable list. A blocked run is a
 * failed sync, not an empty import — it must never mark dogs stale.
 */
export type BlockReason =
  | 'http-403'
  | 'http-429'
  | 'captcha'
  | 'bot-challenge'
  | 'site-changed'
  | 'zero-dogs'
  | 'network'
  | 'unknown'

export class AdapterBlockedError extends Error {
  readonly reason: BlockReason
  readonly source: string

  constructor(source: string, reason: BlockReason, message: string) {
    super(message)
    this.name = 'AdapterBlockedError'
    this.source = source
    this.reason = reason
  }
}
