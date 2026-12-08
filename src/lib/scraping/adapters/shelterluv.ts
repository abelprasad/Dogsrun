/**
 * DOGSRUN continuous scraping — generic Shelterluv embed adapter.
 *
 * `createShelterluvAdapter({ source, shelterName, shelterId })` builds an
 * adapter for any Shelterluv shelter; ACCT Philly (shelter 13458) is the
 * first config (see acct.ts). Everything below was verified against ACCT.
 *
 * Phase 0–1. See docs/continuous-scraping-plan.md sections 3–4.
 *
 * How the embed actually works (verified live Nov 11, 2026):
 * - Detail pages are server-rendered shells at
 *   https://www.shelterluv.com/embed/animal/ACCT-A-<id> carrying the full
 *   animal record as JSON in an `:animal="..."` attribute, plus
 *   `window.shelterId = 13458` (ACCT's Shelterluv shelter ID).
 * - The bare list URL `/embed/animal/list` does NOT scope to ACCT: it
 *   renders a different shelter (The Bond Between, shelterId 38131).
 *   Neither path segments, query params, nor Referer change that, so the
 *   adapter does not use the bare list URL as the source of dogs.
 * - The list the embed renders comes from its own backing endpoint,
 *   `GET /api/v3/available-animals/13458`, fetched same-origin by the
 *   embed SPA. listDogs() loads the embed in a real headless browser and
 *   reads that endpoint in-page, exactly as the embed does — one request
 *   returns the whole available list (375 animals across species at
 *   probe time), filtered to dogs here.
 * - If that endpoint ever changes shape, listDogs() falls back to the
 *   rendered list DOM: paginated list pages (polite delay, max pages),
 *   verified to be ACCT's shelter, with each entry enriched via its
 *   detail page. The fallback only accepts ACCT-A-* IDs, so a
 *   wrong-shelter render yields zero entries, never wrong-shelter dogs.
 *
 * Politeness / safety rules (plan section 4):
 * - Headless Playwright, one browser, one context, realistic user agent.
 * - Polite delay >= 1s between page navigations, max ~50 pages per run.
 * - Stop the run on HTTP 403 / 429 / CAPTCHA / bot challenge: log it, do
 *   not retry in the same run, never solve CAPTCHAs. A blocked run is a
 *   failed sync (AdapterBlockedError), not an empty import.
 * - Zero dogs is also a failed run, never an empty import.
 */
import { chromium, type Page } from 'playwright-core'
import {
  AdapterBlockedError,
  type BlockReason,
  type ScrapedDog,
  type ScrapingSource,
  type ShelterAdapter,
} from '../types'
import { normalizeScrapedDog, parseAgeYears } from '../normalize'

export const SHELTERLUV_LIST_URL = 'https://www.shelterluv.com/embed/animal/list'
export const SHELTERLUV_DETAIL_URL_PREFIX = 'https://www.shelterluv.com/embed/animal/'
/** Default animal-id shape, e.g. 'ACCT-A-264698'. Pass `idPattern` to be stricter. */
export const DEFAULT_ID_PATTERN = /^[A-Za-z0-9]+-A-\d+$/

export type ShelterluvConfig = {
  source: ScrapingSource
  shelterName: string
  /** Shelterluv shelter ID (`window.shelterId` on the shelter's pages). */
  shelterId: number
  /** Whole-string pattern an animal's `uniqueId` must match. */
  idPattern?: RegExp
}

/** Backing endpoint of the Shelterluv embed list (same-origin, in-page). */
export function availableAnimalsApi(shelterId: number): string {
  return `/api/v3/available-animals/${shelterId}`
}

function idPatternOf(config: ShelterluvConfig): RegExp {
  return config.idPattern ?? DEFAULT_ID_PATTERN
}

/** Polite delay between page navigations (plan: >= 1s). */
export const POLITE_DELAY_MS = 1500
/** Max list pages per run (plan: ~50). */
export const MAX_PAGES_PER_RUN = 50
/** Max detail-page enrichments on the DOM fallback path. */
export const MAX_DETAIL_FETCHES = 200

const REALISTIC_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function shelterluvDetailUrl(sourceId: string): string {
  return `${SHELTERLUV_DETAIL_URL_PREFIX}${sourceId}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Decode the HTML entities in a server-rendered attribute value. */
function unescapeHtmlAttr(value: string): string {
  return value
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

type ShelterluvPhoto = { url?: unknown; isCover?: unknown; order_column?: unknown }

/**
 * Photos arrive as an array on detail pages and as a keyed object
 * ({"0": {...}}) on the list endpoint. Cover photo first, then
 * order_column. Shelterluv placeholder images are dropped.
 */
export function normalizeShelterluvPhotos(photos: unknown): string[] {
  const list: ShelterluvPhoto[] = []
  if (Array.isArray(photos)) {
    for (const item of photos) if (isRecord(item)) list.push(item)
  } else if (isRecord(photos)) {
    for (const item of Object.values(photos)) if (isRecord(item)) list.push(item)
  }
  const withMeta = list
    .map((photo) => ({
      url: typeof photo.url === 'string' ? photo.url : '',
      isCover: photo.isCover === true,
      order: typeof photo.order_column === 'number' ? photo.order_column : Number.MAX_SAFE_INTEGER,
    }))
    .filter(
      (photo) =>
        (photo.url.startsWith('http://') || photo.url.startsWith('https://')) &&
        !/default_(dog|cat|animal)\.png/i.test(photo.url),
    )
    .sort((a, b) => Number(b.isCover) - Number(a.isCover) || a.order - b.order)
  return Array.from(new Set(withMeta.map((photo) => photo.url)))
}

/**
 * Map one Shelterluv animal record (detail JSON or list-endpoint JSON)
 * into a ScrapedDog. Returns null for non-dogs, IDs not matching the
 * shelter's pattern, and
 * nameless rows (the latter is logged by the caller, not imported).
 * Note: list-endpoint records carry `weight_group` but no `weight`, so
 * weightLbs is usually null from listDogs(); the detail-page path
 * (fetchDogOnPage) does return a weight.
 */
export function mapShelterluvAnimal(
  config: ShelterluvConfig,
  raw: unknown,
  scrapedAt?: string,
): ScrapedDog | null {
  if (!isRecord(raw)) return null
  if (typeof raw.species === 'string' && raw.species !== 'Dog') return null
  const sourceId = typeof raw.uniqueId === 'string' ? raw.uniqueId.trim() : ''
  if (!idPatternOf(config).test(sourceId)) return null
  const sourceUrl =
    typeof raw.public_url === 'string' && raw.public_url
      ? raw.public_url
      : shelterluvDetailUrl(sourceId)
  return normalizeScrapedDog({
    source: config.source,
    sourceId,
    sourceUrl,
    name: typeof raw.name === 'string' ? raw.name : null,
    breed: typeof raw.breed === 'string' ? raw.breed : null,
    secondaryBreed: typeof raw.secondary_breed === 'string' ? raw.secondary_breed : null,
    birthday:
      typeof raw.birthday === 'string' || typeof raw.birthday === 'number' ? raw.birthday : null,
    weightLbs:
      typeof raw.weight === 'string' || typeof raw.weight === 'number' ? raw.weight : null,
    sex: typeof raw.sex === 'string' ? raw.sex : null,
    color: [raw.primary_color, raw.secondary_color].filter(
      (color): color is string => typeof color === 'string',
    ),
    description: typeof raw.kennel_description === 'string' ? raw.kennel_description : null,
    photoUrls: normalizeShelterluvPhotos(raw.photos),
    status: 'available',
    intakeDate: typeof raw.intake_date === 'string' ? raw.intake_date : null,
    // Urgency/euthanasia dates are not exposed by the embed; they
    // live in ACCT's at-risk posts. Left null until a source exists.
    euthanasiaDate: null,
    scrapedAt,
  })
}

/** Read `window.shelterId = <n>` out of a server-rendered embed shell. */
export function extractShelterId(html: string): number | null {
  const match = html.match(/window\.shelterId\s*=\s*(\d+)/)
  return match ? Number(match[1]) : null
}

/**
 * Detect a block / bot challenge in a fetched page. Runs on rendered text
 * (scripts/styles stripped) so JS bundle words cannot false-positive.
 * Never triggers a CAPTCHA solve — the caller throws instead.
 */
export function detectBlock(html: string, status: number): BlockReason | null {
  if (status === 403) return 'http-403'
  if (status === 429) return 'http-429'
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .slice(0, 20000)
  if (/captcha|hcaptcha|recaptcha|verify you are human|are you a robot/i.test(text)) {
    return 'captcha'
  }
  if (
    /just a moment|attention required/i.test(text) &&
    /cloudflare|checking your browser|ray id/i.test(text)
  ) {
    return 'bot-challenge'
  }
  return null
}

export type ShelterluvListEntry = {
  sourceId: string
  sourceUrl: string
  name: string | null
  photoUrl: string | null
}

/**
 * Parse a rendered Shelterluv list page for animal links. Only IDs
 * matching the shelter's pattern are accepted. Dedupes repeat links; name comes from the card's
 * image alt text, falling back to the link's text.
 */
export function parseShelterluvListHtml(
  config: ShelterluvConfig,
  html: string,
): ShelterluvListEntry[] {
  const entries: ShelterluvListEntry[] = []
  const seen = new Set<string>()
  // Whole-string id pattern -> embeddable group (drop its ^ and $ anchors).
  const idSource = idPatternOf(config).source.replace(/^\^|\$$/g, '')
  const anchorPattern = new RegExp(
    String.raw`<a\b[^>]*href="([^"]*?\/embed\/animal\/(${idSource})[^"]*)"[^>]*>([\s\S]*?)<\/a>`,
    'gi',
  )
  for (const match of html.matchAll(anchorPattern)) {
    const sourceId = match[2]
    if (seen.has(sourceId)) continue
    seen.add(sourceId)
    const inner = match[3]
    const img = inner.match(/<img\b[^>]*src="([^"]+)"[^>]*>/i)
    const alt = inner.match(/<img\b[^>]*alt="([^"]*)"[^>]*>/i)
    const nameText = inner
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const href = match[1]
    entries.push({
      sourceId,
      sourceUrl: href.startsWith('http') ? href : `https://www.shelterluv.com${href}`,
      name: alt?.[1]?.trim() || nameText || null,
      photoUrl: img?.[1] ?? null,
    })
  }
  return entries
}

/** Find a "next page" link on a rendered list page, if one exists. */
export function findNextPageUrl(html: string, currentUrl: string): string | null {
  const relNext = html.match(/<a\b[^>]*rel=["']next["'][^>]*href="([^"]+)"[^>]*>/i)
  const candidates = relNext
    ? [relNext[1]]
    : Array.from(
        html.matchAll(
          /<a\b[^>]*href="([^"]+)"[^>]*>\s*(?:next|›|»|→)\s*<\/a>/gi,
        ),
        (match) => match[1],
      )
  if (candidates.length === 0) return null
  try {
    return new URL(candidates[0], currentUrl).toString()
  } catch {
    return null
  }
}

function parseShelterluvDetailText(
  config: ShelterluvConfig,
  html: string,
  sourceUrl: string,
): ScrapedDog | null {
  const titleMatch = html.match(/<title>([^<]*)<\/title>/i)
  const name = titleMatch
    ? titleMatch[1].replace(/\s+is available for adoption.*$/i, '').trim()
    : ''
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
  const field = (label: string): string | null => {
    const match = text.match(new RegExp(`${label}\\s+([^\\n]+)`, 'i'))
    return match ? match[1].trim() : null
  }
  const sourceId = field('ANIMAL ID') ?? ''
  if (!idPatternOf(config).test(sourceId)) return null
  const photoUrls = Array.from(
    new Set(
      Array.from(
        html.matchAll(
          /https:\/\/new-s3\.shelterluv\.com\/profile-pictures\/[A-Za-z0-9_\-/.]+/g,
        ),
        (match) => match[0],
      ),
    ),
  )
  return normalizeScrapedDog({
    source: config.source,
    sourceId,
    sourceUrl,
    name,
    breed: field('BREED'),
    secondaryBreed: null,
    ageYears: parseAgeYears(field('AGE')),
    weightLbs: field('WEIGHT'),
    sex: field('SEX'),
    color: [],
    description: null,
    photoUrls,
    status: 'available',
    intakeDate: null,
    euthanasiaDate: null,
  })
}

/**
 * Parse a Shelterluv embed detail page. Prefers the server-rendered
 * `:animal="..."` JSON blob (full record); falls back to the rendered
 * label/value text (ANIMAL ID / BREED / SEX / WEIGHT / AGE) when the
 * blob is absent. Returns null when the page is not this shelter's dog.
 */
export function parseShelterluvDetailHtml(
  config: ShelterluvConfig,
  html: string,
  sourceUrl: string,
): ScrapedDog | null {
  const jsonMatch = html.match(/:animal="([\s\S]*?)"\s*:show-adoption-link/)
  if (jsonMatch) {
    try {
      const parsed: unknown = JSON.parse(unescapeHtmlAttr(jsonMatch[1]))
      const dog = mapShelterluvAnimal(config, parsed)
      if (dog) return { ...dog, sourceUrl }
    } catch {
      // Fall through to the DOM-text fallback below.
    }
  }
  return parseShelterluvDetailText(config, html, sourceUrl)
}

export type ShelterluvAdapterOptions = {
  maxPages?: number
  maxDetailFetches?: number
}

/** True for list-endpoint rows `mapShelterluvAnimal` treats as dogs. */
function isDogRow(raw: unknown): boolean {
  return isRecord(raw) && (typeof raw.species !== 'string' || raw.species === 'Dog')
}

export class ShelterluvAdapter implements ShelterAdapter {
  readonly source: ScrapingSource
  readonly shelterName: string

  private readonly config: ShelterluvConfig
  private readonly maxPages: number
  private readonly maxDetailFetches: number
  /** Dog rows the endpoint listed on the last run (before our mapping). */
  private rawDogCount: number | null = null

  constructor(config: ShelterluvConfig, options: ShelterluvAdapterOptions = {}) {
    this.config = config
    this.source = config.source
    this.shelterName = config.shelterName
    this.maxPages = options.maxPages ?? MAX_PAGES_PER_RUN
    this.maxDetailFetches = options.maxDetailFetches ?? MAX_DETAIL_FETCHES
  }

  async listDogs(): Promise<ScrapedDog[]> {
    this.rawDogCount = null
    const browser = await chromium.launch({ headless: true })
    try {
      const context = await browser.newContext({ userAgent: REALISTIC_USER_AGENT })
      const page = await context.newPage()
      const animals = await this.fetchAnimals(page)
      let dogs: ScrapedDog[]
      if (animals) {
        this.rawDogCount = animals.filter(isDogRow).length
        dogs = []
        for (const raw of animals) {
          const dog = mapShelterluvAnimal(this.config, raw)
          if (dog) dogs.push(dog)
        }
        if (dogs.length === 0) {
          throw new AdapterBlockedError(
            this.source,
            'zero-dogs',
            `${this.shelterName} list returned zero dogs — treated as a failed run, not an empty shelter`,
          )
        }
      } else {
        // Fallback path: the endpoint changed shape. Crawl the rendered
        // list DOM instead (paginated, polite, shelter-verified).
        dogs = await this.listDogsViaDom(page)
      }
      const runAt = new Date().toISOString()
      return dogs.map((dog) => ({ ...dog, scrapedAt: runAt, lastCheckedAt: runAt }))
    } finally {
      await browser.close()
    }
  }

  /**
   * How many dogs the shelter's own list endpoint says it has: the number
   * of dog rows in `/api/v3/available-animals/<id>`. The endpoint has no
   * separate total field (verified Nov 2026: keys are only `animals` and
   * `show`), so this is a row count of the same payload we map from; it
   * catches dogs our mapping drops, not a mismatch with the public site.
   * Uses the last listDogs() run when there is one, else fetches once.
   * Returns null when the endpoint is unavailable or changed shape.
   */
  async reportedTotal(): Promise<number | null> {
    if (this.rawDogCount !== null) return this.rawDogCount
    const browser = await chromium.launch({ headless: true })
    try {
      const context = await browser.newContext({ userAgent: REALISTIC_USER_AGENT })
      const animals = await this.fetchAnimals(await context.newPage())
      return animals ? animals.filter(isDogRow).length : null
    } finally {
      await browser.close()
    }
  }

  /**
   * Load the embed shell, then read the shelter's backing endpoint in-page
   * (same-origin, exactly as the embed does). Returns the raw `animals`
   * rows, or null when the response is not the expected shape. Throws
   * AdapterBlockedError on a block.
   */
  private async fetchAnimals(page: Page): Promise<unknown[] | null> {
    const response = await page.goto(SHELTERLUV_LIST_URL, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })
    const status = response?.status() ?? 0
    const block = detectBlock(await page.content(), status)
    if (block) {
      throw new AdapterBlockedError(
        this.source,
        block,
        `${this.shelterName} list page blocked (HTTP ${status}); run stopped, nothing imported`,
      )
    }
    const result = await page.evaluate(async (apiPath: string) => {
      const res = await fetch(apiPath, { headers: { accept: 'application/json' } })
      const text = await res.text()
      let json: unknown = null
      try {
        json = JSON.parse(text)
      } catch {
        // Non-JSON error body; reported via `text` below.
      }
      return { status: res.status, json, text: json === null ? text.slice(0, 500) : '' }
    }, availableAnimalsApi(this.config.shelterId))
    if (result.status === 403 || result.status === 429) {
      throw new AdapterBlockedError(
        this.source,
        result.status === 403 ? 'http-403' : 'http-429',
        `${this.shelterName} animals endpoint returned ${result.status}; run stopped, nothing imported`,
      )
    }
    return isRecord(result.json) && Array.isArray(result.json.animals) ? result.json.animals : null
  }

  /**
   * DOM fallback for listDogs(): collect this shelter's entries across
   * paginated list pages, then enrich each via its detail page. Bounded by
   * maxPages and maxDetailFetches, with a polite delay between every
   * navigation. Throws AdapterBlockedError on any block or on zero dogs.
   */
  private async listDogsViaDom(page: Page): Promise<ScrapedDog[]> {
    const entries: ShelterluvListEntry[] = []
    const seenIds = new Set<string>()
    let url: string | null = SHELTERLUV_LIST_URL
    for (let pageIndex = 0; pageIndex < this.maxPages && url; pageIndex++) {
      if (pageIndex > 0) await sleep(POLITE_DELAY_MS)
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      const status = response?.status() ?? 0
      const html = await page.content()
      const block = detectBlock(html, status)
      if (block) {
        throw new AdapterBlockedError(
          this.source,
          block,
          `${this.shelterName} list page blocked on page ${pageIndex + 1} (HTTP ${status}); run stopped`,
        )
      }
      const shelterId = extractShelterId(html)
      if (shelterId !== null && shelterId !== this.config.shelterId) {
        throw new AdapterBlockedError(
          this.source,
          'site-changed',
          `List page rendered shelter ${shelterId}, expected ${this.shelterName} ${this.config.shelterId}`,
        )
      }
      const pageEntries = parseShelterluvListHtml(this.config, html)
      if (pageEntries.length === 0) break
      for (const entry of pageEntries) {
        if (!seenIds.has(entry.sourceId)) {
          seenIds.add(entry.sourceId)
          entries.push(entry)
        }
      }
      url = findNextPageUrl(html, url)
    }
    if (entries.length === 0) {
      throw new AdapterBlockedError(
        this.source,
        'zero-dogs',
        `${this.shelterName} list rendered zero dogs — treated as a failed run, not an empty shelter`,
      )
    }
    const limited = entries.slice(0, this.maxDetailFetches)
    const dogs: ScrapedDog[] = []
    for (const entry of limited) {
      await sleep(POLITE_DELAY_MS)
      const dog = await this.fetchDogOnPage(page, entry.sourceId)
      if (dog) dogs.push(dog)
    }
    if (dogs.length === 0) {
      throw new AdapterBlockedError(
        this.source,
        'zero-dogs',
        `${this.shelterName} list entries could not be read as dogs — treated as a failed run`,
      )
    }
    return dogs
  }

  private async fetchDogOnPage(page: Page, id: string): Promise<ScrapedDog | null> {
    const url = shelterluvDetailUrl(id)
    // Prefer the raw server-rendered shell: it carries the full `:animal`
    // JSON blob, which Vue strips from the DOM during hydration, so
    // page.content() after render only supports the text fallback (which
    // loses color and any JSON-only fields).
    try {
      const apiResponse = await page.request.get(url, { timeout: 30000 })
      const apiStatus = apiResponse.status()
      if (apiStatus === 404) return null
      const apiHtml = await apiResponse.text()
      const apiBlock = detectBlock(apiHtml, apiStatus)
      if (apiBlock) {
        throw new AdapterBlockedError(
          this.source,
          apiBlock,
          `${this.shelterName} detail page for ${id} blocked (HTTP ${apiStatus}); run stopped`,
        )
      }
      const apiDog = parseShelterluvDetailHtml(this.config, apiHtml, url)
      if (apiDog) return apiDog
      // Blob absent or unparseable: fall through to the rendered DOM.
    } catch (error) {
      if (error instanceof AdapterBlockedError) throw error
      // Request failed (timeout/network): fall through to navigation.
    }
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const status = response?.status() ?? 0
    if (status === 404) return null
    let html = await page.content()
    const block = detectBlock(html, status)
    if (block) {
      throw new AdapterBlockedError(
        this.source,
        block,
        `${this.shelterName} detail page for ${id} blocked (HTTP ${status}); run stopped`,
      )
    }
    // Let the SPA finish rendering the label/value text (the JSON blob is
    // server-rendered, so this only matters for the text fallback).
    await page
      .waitForSelector('text=ANIMAL ID', { timeout: 8000 })
      .catch(() => undefined)
    html = await page.content()
    return parseShelterluvDetailHtml(this.config, html, url)
  }
}

/** Build an adapter for one Shelterluv shelter. */
export function createShelterluvAdapter(
  config: ShelterluvConfig,
  options: ShelterluvAdapterOptions = {},
): ShelterluvAdapter {
  return new ShelterluvAdapter(config, options)
}
