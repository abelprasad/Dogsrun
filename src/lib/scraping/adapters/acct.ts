/**
 * DOGSRUN continuous scraping — ACCT Philly adapter.
 *
 * ACCT is a Shelterluv shelter (ID 13458), so everything lives in the
 * generic shelterluv.ts; this file only holds ACCT's configuration and
 * ACCT-bound versions of the parsing helpers. See that file for how the
 * embed works and the politeness / block rules.
 */
import type { ScrapedDog, ScrapingSource } from '../types'
import {
  availableAnimalsApi,
  createShelterluvAdapter,
  mapShelterluvAnimal as mapAnimal,
  parseShelterluvDetailHtml as parseDetailHtml,
  parseShelterluvListHtml as parseListHtml,
  shelterluvDetailUrl,
  SHELTERLUV_DETAIL_URL_PREFIX,
  SHELTERLUV_LIST_URL,
  type ShelterluvAdapter,
  type ShelterluvAdapterOptions,
  type ShelterluvConfig,
  type ShelterluvListEntry,
} from './shelterluv'

export {
  detectBlock,
  extractShelterId,
  findNextPageUrl,
  normalizeShelterluvPhotos,
  MAX_DETAIL_FETCHES,
  MAX_PAGES_PER_RUN,
  POLITE_DELAY_MS,
} from './shelterluv'

export const ACCT_SOURCE: ScrapingSource = 'acct-shelterluv'
export const ACCT_SHELTER_NAME = 'ACCT Philly'
/** ACCT's Shelterluv shelter ID (from `window.shelterId` on ACCT pages). */
export const ACCT_SHELTER_ID = 13458
export const ACCT_LIST_URL = SHELTERLUV_LIST_URL
export const ACCT_DETAIL_URL_PREFIX = SHELTERLUV_DETAIL_URL_PREFIX
export const ACCT_AVAILABLE_ANIMALS_API = availableAnimalsApi(ACCT_SHELTER_ID)
export const ACCT_SOURCE_ID_PATTERN = /^ACCT-A-\d+$/

export const ACCT_CONFIG: ShelterluvConfig = {
  source: ACCT_SOURCE,
  shelterName: ACCT_SHELTER_NAME,
  shelterId: ACCT_SHELTER_ID,
  idPattern: ACCT_SOURCE_ID_PATTERN,
}

export const acctDetailUrl = shelterluvDetailUrl

export function mapShelterluvAnimal(raw: unknown, scrapedAt?: string): ScrapedDog | null {
  return mapAnimal(ACCT_CONFIG, raw, scrapedAt)
}

export function parseShelterluvDetailHtml(html: string, sourceUrl: string): ScrapedDog | null {
  return parseDetailHtml(ACCT_CONFIG, html, sourceUrl)
}

export function parseShelterluvListHtml(html: string): ShelterluvListEntry[] {
  return parseListHtml(ACCT_CONFIG, html)
}

export type AcctAdapterOptions = ShelterluvAdapterOptions

export function createAcctAdapter(options: AcctAdapterOptions = {}): ShelterluvAdapter {
  return createShelterluvAdapter(ACCT_CONFIG, options)
}
