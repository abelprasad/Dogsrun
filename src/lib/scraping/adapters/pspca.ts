/**
 * DOGSRUN continuous scraping — PSPCA (Petango-backed WordPress site) adapter.
 *
 * Phase 1. See docs/continuous-scraping-plan.md sections 3–4.
 *
 * How the site actually works (verified live Nov 11, 2026):
 * - The public listing is PSPCA's own WordPress site, NOT raw Petango:
 *   `https://pspca.org/adopt/?animal-type=dog&location=pennsylvania-spca-philadelphia`
 *   is server-rendered, 12 cards per page, each card linking to a detail
 *   page at `https://pspca.org/animals/<slug>/`. The list form is a plain
 *   GET form, so the filter query params work server-side; pagination is
 *   Yoast `<link rel="next" href=".../adopt/page/N/">` in <head>.
 * - PSPCA runs four locations (Philadelphia, Lancaster, Danville, MLAR).
 *   The pilot is Philadelphia only, so the adapter filters by
 *   `location=pennsylvania-spca-philadelphia` AND re-checks the location
 *   pill on every card and detail page. A card from another location is
 *   skipped, never imported.
 * - Detail pages carry a `<dl class="single-animal-stats">` with Pet ID
 *   (the Petango animal ID, e.g. 61215860 for Ace), Animal Type, Sex
 *   ("Male (Altered)"), Breed ("Mix / Terrier, Pit Bull"), Weight
 *   ("52 pounds"), Color, plus the description in
 *   `.single-animal-description .content-styles` and photos at
 *   `g.petango.com/photos/846/...`. The PSPCA detail page gives only a
 *   coarse age group (Adult / Young / Senior), never an exact age.
 * - Exact age comes from the public Petango detail page, which needs NO
 *   auth key (verified Nov 11, 2026 — the bare
 *   `wsAdoptableAnimalDetails.aspx?id=<petId>` URL returns the full
 *   detail table, e.g. Ace: "8 years 1 month 20 days", Size Large):
 *   `https://ws.petango.com/webservices/adoptablesearch/wsAdoptableAnimalDetails.aspx?id=<petId>`
 *   That enrichment is best-effort: if Petango fails or blocks, the dog
 *   is still imported with ageYears null rather than failing the run.
 * - Petango is also the stale-check route: fetchDog(id) reads the Petango
 *   detail page for a numeric Petango ID. No Animal ID on the page (or a
 *   404) means the dog is gone.
 *
 * Politeness / safety rules (plan section 4, same as the ACCT adapter):
 * - Headless Playwright, one browser, one context, realistic user agent.
 * - Polite delay >= 1s between page fetches, max ~50 pages per run.
 * - Stop the run on HTTP 403 / 429 / CAPTCHA / bot challenge: log it, do
 *   not retry in the same run, never solve CAPTCHAs. A blocked run is a
 *   failed sync (AdapterBlockedError), not an empty import.
 * - Zero dogs is also a failed run, never an empty import.
 */
import { chromium, type Page } from '@playwright/test'
import {
  AdapterBlockedError,
  type ScrapedDog,
  type ScrapingSource,
  type ShelterAdapter,
} from '../types'
import { normalizeScrapedDog, parseAgeYears } from '../normalize'
import { detectBlock } from './acct'

export const PSPCA_SOURCE: ScrapingSource = 'pspca-petango'
export const PSPCA_SHELTER_NAME = 'Pennsylvania SPCA'
/** Philadelphia HQ: 350 E Erie Ave, (215) 426-6300 ext 251, adoptions@pspca.org. */
export const PSPCA_SHELTER_ADDRESS = '350 E Erie Ave, Philadelphia, PA 19134'
/** Dog-only, Philadelphia-only list. The query params work server-side. */
export const PSPCA_LIST_URL =
  'https://pspca.org/adopt/?animal-type=dog&location=pennsylvania-spca-philadelphia'
export const PSPCA_LIST_FILTER_QUERY =
  'animal-type=dog&location=pennsylvania-spca-philadelphia'
export const PSPCA_DETAIL_URL_PREFIX = 'https://pspca.org/animals/'
/** Public Petango detail page. No auth key needed (verified Nov 11, 2026). */
export const PETANGO_DETAIL_URL_PREFIX =
  'https://ws.petango.com/webservices/adoptablesearch/wsAdoptableAnimalDetails.aspx?id='
/** The only location this adapter imports (pilot scope: Philadelphia). */
export const PSPCA_LOCATION = 'Philadelphia'
export const PSPCA_SOURCE_ID_PATTERN = /^\d+$/

/** Polite delay between page fetches (plan: >= 1s). */
export const POLITE_DELAY_MS = 1500
/** Max list pages per run (plan: ~50). */
export const MAX_PAGES_PER_RUN = 50
/** Max detail-page enrichments per run. */
export const MAX_DETAIL_FETCHES = 200

const REALISTIC_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function pspcaDetailUrl(slug: string): string {
  return `${PSPCA_DETAIL_URL_PREFIX}${slug}`
}

export function petangoDetailUrl(petId: string): string {
  return `${PETANGO_DETAIL_URL_PREFIX}${petId}`
}

function stripTags(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#039;|&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    )
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

export type PspcaListEntry = {
  slug: string
  detailUrl: string
  name: string | null
  sexAgeGroup: string | null
  location: string | null
  photoUrl: string | null
  inFoster: boolean
}

/**
 * Parse a PSPCA adopt list page for animal cards. Only cards whose
 * location pill reads Philadelphia are returned; other locations are
 * skipped (the list URL already filters, this is defense-in-depth).
 * Dedupes repeat cards by detail URL.
 */
export function parsePspcaListHtml(html: string): PspcaListEntry[] {
  const entries: PspcaListEntry[] = []
  const seen = new Set<string>()
  const cardPattern = /<li class="card animal">([\s\S]*?)<\/li>/gi
  for (const match of html.matchAll(cardPattern)) {
    const card = match[1]
    const link = card.match(/<a href="(https:\/\/pspca\.org\/animals\/([^"/]+)\/)"[^>]*>/i)
    if (!link) continue
    const detailUrl = link[1]
    const slug = link[2]
    if (seen.has(detailUrl)) continue
    seen.add(detailUrl)
    const nameMatch = card.match(/<h3[^>]*>([^<]*)<\/h3>/i)
    const sexAgeMatch = card.match(/<p class="small-text">([^<]*)<\/p>/i)
    const locationMatch = card.match(
      /<span class="pill small collie-blue location">([\s\S]*?)<\/span>/i,
    )
    const location = locationMatch ? stripTags(locationMatch[1]) : null
    if (location !== PSPCA_LOCATION) continue
    const img = card.match(/<img\b[^>]*src="([^"]+)"[^>]*>/i)
    entries.push({
      slug,
      detailUrl,
      name: nameMatch ? stripTags(nameMatch[1]) || null : null,
      sexAgeGroup: sexAgeMatch ? stripTags(sexAgeMatch[1]) || null : null,
      location,
      photoUrl: img?.[1] ?? null,
      inFoster: /in-foster-badge/i.test(card),
    })
  }
  return entries
}

/**
 * Find the next list page. PSPCA paginates with a Yoast
 * `<link rel="next" href=".../adopt/page/N/">` in <head> — but that URL
 * drops the filter query string, so the dog + Philadelphia filters are
 * re-applied here. Returns null on the last page.
 */
export function findNextPageUrl(html: string, currentUrl: string): string | null {
  const relNext = html.match(/<link\s+rel="next"\s+href="([^"]+)"\s*\/?>/i)
  if (!relNext) return null
  try {
    const url = new URL(relNext[1], currentUrl)
    url.search = PSPCA_LIST_FILTER_QUERY
    return url.toString()
  } catch {
    return null
  }
}

/** Pull `<dt>Label</dt><dd>Value</dd>` pairs out of a PSPCA detail page. */
function parseStatsDl(html: string): Map<string, string> {
  const stats = new Map<string, string>()
  const pattern = /<dt>([^<]+)<\/dt>\s*<dd>([^<]*)<\/dd>/gi
  for (const match of html.matchAll(pattern)) {
    stats.set(stripTags(match[1]).toLowerCase(), stripTags(match[2]))
  }
  return stats
}

/** Extract g.petango.com photo URLs (PSPCA's Petango account), deduped. */
export function extractPetangoPhotoUrls(html: string): string[] {
  const urls = Array.from(
    new Set(
      Array.from(
        html.matchAll(
          /https:\/\/g\.petango\.com\/photos\/\d+\/[A-Za-z0-9_.\/-]+\.(?:jpg|jpeg|png)/gi,
        ),
        (match) => match[0],
      ),
    ),
  )
  return urls
}

/**
 * Extract the description from a PSPCA detail page: the paragraphs inside
 * `.single-animal-description .content-styles`, minus the "Meet <Name>!"
 * opener and the "If you are interested in adopting..." contact paragraph.
 */
export function extractPspcaDescription(html: string): string {
  const block = html.match(
    /single-animal-description[\s\S]*?<div class="content-styles">([\s\S]*?)<\/div>/i,
  )
  if (!block) return ''
  const paragraphs = Array.from(block[1].matchAll(/<p>([\s\S]*?)<\/p>/gi), (match) =>
    stripTags(match[1]),
  ).filter(Boolean)
  const kept = paragraphs.filter(
    (paragraph) =>
      !/^meet\s+/i.test(paragraph) && !/^if you are interested in adopting/i.test(paragraph),
  )
  return kept.join(' ')
}

/**
 * Parse a PSPCA detail page (pspca.org/animals/<slug>/). Returns null
 * when the page is not a Philadelphia dog (wrong Animal Type, wrong
 * location pill, or no numeric Pet ID). The PSPCA page carries no exact
 * age — ageYears is null here and filled from Petango by the caller.
 */
export function parsePspcaDetailHtml(html: string, sourceUrl: string): ScrapedDog | null {
  const stats = parseStatsDl(html)
  const sourceId = stats.get('pet id') ?? ''
  if (!PSPCA_SOURCE_ID_PATTERN.test(sourceId)) return null
  if (stats.get('animal type') !== 'Dog') return null
  const locationMatch = html.match(
    /<span class="pill large transparent">([^<]*)<\/span>/i,
  )
  const location = locationMatch ? stripTags(locationMatch[1]) : null
  if (location !== PSPCA_LOCATION) return null
  const nameMatch = html.match(/<h1[^>]*>([^<]*)<\/h1>/i)
  const name = nameMatch ? stripTags(nameMatch[1]) : ''
  return normalizeScrapedDog({
    source: PSPCA_SOURCE,
    sourceId,
    sourceUrl,
    name: name || null,
    breed: stats.get('breed') ?? null,
    secondaryBreed: null,
    ageYears: null,
    weightLbs: stats.get('weight') ?? null,
    sex: stats.get('sex') ?? null,
    color: stats.get('color') ? [stats.get('color') as string] : [],
    description: extractPspcaDescription(html),
    photoUrls: extractPetangoPhotoUrls(html),
    status: 'available',
    intakeDate: null,
    // PSPCA exposes no intake or euthanasia date anywhere on the listing.
    euthanasiaDate: null,
  })
}

/**
 * Read a label/value table out of a Petango detail page. Rows are parsed
 * from the HTML (`<tr><td><b>Label</b></td><td><span>Value</span></td></tr>`)
 * rather than from rendered text lines, so an EMPTY value (Petango leaves
 * Age blank for some dogs — verified live Nov 11, 2026) does not swallow
 * the next label as its value. Labels used: Animal ID, Species, Breed,
 * Age, Gender, Size, Color, Site, Location.
 */
function parsePetangoDetailText(html: string): Map<string, string> {
  const fields = new Map<string, string>()
  const labels = new Set([
    'animal id',
    'species',
    'breed',
    'age',
    'gender',
    'size',
    'color',
    'spayed/neutered',
    'site',
    'location',
  ])
  const rowPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  for (const rowMatch of html.matchAll(rowPattern)) {
    const row = rowMatch[1]
    const labelMatch = row.match(/<b>([^<]+)<\/b>/i)
    const valueMatch = row.match(/<span[^>]*>([^<]*)<\/span>/i)
    if (!labelMatch || !valueMatch) continue
    const label = labelMatch[1].trim().toLowerCase()
    if (labels.has(label) && !fields.has(label)) {
      fields.set(label, valueMatch[1].replace(/&nbsp;/gi, ' ').trim())
    }
  }
  return fields
}

export type PetangoDetail = {
  sourceId: string
  name: string | null
  breed: string | null
  ageYears: number | null
  sex: string | null
  size: string | null
  color: string | null
  site: string | null
  location: string | null
  description: string
  photoUrls: string[]
}

/**
 * Parse a public Petango detail page
 * (ws.petango.com/.../wsAdoptableAnimalDetails.aspx?id=<petId>, no auth
 * key needed). Returns null when the page has no numeric Animal ID or
 * the species is not Dog — that is how a gone/adopted dog reads here.
 * Exact age ("8 years 1 month 20 days") is the one field the PSPCA page
 * does not carry, so this is the age source for the adapter.
 */
export function parsePetangoDetailHtml(html: string): PetangoDetail | null {
  const fields = parsePetangoDetailText(html)
  const sourceId = fields.get('animal id') ?? ''
  if (!PSPCA_SOURCE_ID_PATTERN.test(sourceId)) return null
  if (fields.get('species') !== 'Dog') return null
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/gi, ' ')
  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
  let name: string | null = null
  let description = ''
  for (let i = 0; i < lines.length; i++) {
    if (/^meet\s+/i.test(lines[i])) {
      name = lines[i].replace(/^meet\s+/i, '').replace(/!$/, '').trim() || null
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].length > 40 && !/^if you are interested/i.test(lines[j])) {
          description = lines[j]
          break
        }
      }
      break
    }
  }
  return {
    sourceId,
    name,
    breed: fields.get('breed') ?? null,
    ageYears: parseAgeYears(fields.get('age') ?? null),
    sex: fields.get('gender') ?? null,
    size: fields.get('size') ?? null,
    color: fields.get('color') ?? null,
    site: fields.get('site') ?? null,
    location: fields.get('location') ?? null,
    description,
    photoUrls: extractPetangoPhotoUrls(html),
  }
}

/** Map a Petango detail page straight into a ScrapedDog (fetchDog path). */
export function mapPetangoDetail(raw: PetangoDetail, scrapedAt?: string): ScrapedDog | null {
  if (!raw.name) return null
  return normalizeScrapedDog({
    source: PSPCA_SOURCE,
    sourceId: raw.sourceId,
    sourceUrl: petangoDetailUrl(raw.sourceId),
    name: raw.name,
    breed: raw.breed,
    secondaryBreed: null,
    ageYears: raw.ageYears,
    weightLbs: null,
    sex: raw.sex,
    color: raw.color ? [raw.color] : [],
    description: raw.description,
    photoUrls: raw.photoUrls,
    status: 'available',
    intakeDate: null,
    euthanasiaDate: null,
    scrapedAt,
  })
}

export type PspcaAdapterOptions = {
  listUrl?: string
  maxPages?: number
  politeDelayMs?: number
  maxDetailFetches?: number
  headless?: boolean
}

export class PspcaPetangoAdapter implements ShelterAdapter {
  readonly source: ScrapingSource = PSPCA_SOURCE
  readonly shelterName = PSPCA_SHELTER_NAME

  private readonly listUrl: string
  private readonly maxPages: number
  private readonly politeDelayMs: number
  private readonly maxDetailFetches: number
  private readonly headless: boolean

  constructor(options: PspcaAdapterOptions = {}) {
    this.listUrl = options.listUrl ?? PSPCA_LIST_URL
    this.maxPages = options.maxPages ?? MAX_PAGES_PER_RUN
    // Never below 1s between pages (plan section 4).
    this.politeDelayMs = Math.max(1000, options.politeDelayMs ?? POLITE_DELAY_MS)
    this.maxDetailFetches = options.maxDetailFetches ?? MAX_DETAIL_FETCHES
    this.headless = options.headless ?? true
  }

  async listDogs(): Promise<ScrapedDog[]> {
    const browser = await chromium.launch({ headless: this.headless })
    try {
      const context = await browser.newContext({ userAgent: REALISTIC_USER_AGENT })
      const page = await context.newPage()
      const entries: PspcaListEntry[] = []
      const seenUrls = new Set<string>()
      let url: string | null = this.listUrl
      for (let pageIndex = 0; pageIndex < this.maxPages && url; pageIndex++) {
        if (pageIndex > 0) await sleep(this.politeDelayMs)
        const { status, html } = await this.fetchRawHtml(page, url)
        const block = detectBlock(html, status)
        if (block) {
          throw new AdapterBlockedError(
            this.source,
            block,
            `PSPCA list page blocked on page ${pageIndex + 1} (HTTP ${status}); run stopped, nothing imported`,
          )
        }
        const pageEntries = parsePspcaListHtml(html)
        const fresh = pageEntries.filter((entry) => !seenUrls.has(entry.detailUrl))
        if (fresh.length === 0) break
        for (const entry of fresh) {
          seenUrls.add(entry.detailUrl)
          entries.push(entry)
        }
        url = findNextPageUrl(html, url)
      }
      if (entries.length === 0) {
        throw new AdapterBlockedError(
          this.source,
          'zero-dogs',
          'PSPCA list returned zero Philadelphia dogs — treated as a failed run, not an empty shelter',
        )
      }
      const limited = entries.slice(0, this.maxDetailFetches)
      const dogs: ScrapedDog[] = []
      for (const entry of limited) {
        await sleep(this.politeDelayMs)
        const dog = await this.fetchDogOnPage(page, entry)
        if (dog) dogs.push(dog)
      }
      if (dogs.length === 0) {
        throw new AdapterBlockedError(
          this.source,
          'zero-dogs',
          'PSPCA list entries could not be read as dogs — treated as a failed run, not an empty shelter',
        )
      }
      const runAt = new Date().toISOString()
      return dogs.map((dog) => ({ ...dog, scrapedAt: runAt, lastCheckedAt: runAt }))
    } finally {
      await browser.close()
    }
  }

  /**
   * Enrich one list entry via its PSPCA detail page, then best-effort
   * exact age from the public Petango detail page. A Petango failure
   * never fails the dog: age stays null.
   */
  private async fetchDogOnPage(
    page: Page,
    entry: PspcaListEntry,
  ): Promise<ScrapedDog | null> {
    const { status, html } = await this.fetchRawHtml(page, entry.detailUrl)
    if (status === 404) return null
    const block = detectBlock(html, status)
    if (block) {
      throw new AdapterBlockedError(
        this.source,
        block,
        `PSPCA detail page for ${entry.slug} blocked (HTTP ${status}); run stopped`,
      )
    }
    const dog = parsePspcaDetailHtml(html, entry.detailUrl)
    if (!dog) return null
    await sleep(this.politeDelayMs)
    try {
      const petango = await this.fetchRawHtml(page, petangoDetailUrl(dog.sourceId))
      const petangoBlock = detectBlock(petango.html, petango.status)
      if (!petangoBlock && petango.status === 200) {
        const detail = parsePetangoDetailHtml(petango.html)
        if (detail && detail.sourceId === dog.sourceId) {
          if (detail.ageYears !== null) dog.ageYears = detail.ageYears
          if (!dog.breed || dog.breed === 'Unknown') dog.breed = detail.breed ?? dog.breed
          if (dog.sex === 'unknown' && detail.sex) {
            const enriched = normalizeScrapedDog({ ...dog, sex: detail.sex })
            if (enriched) dog.sex = enriched.sex
          }
          if (dog.photoUrls.length === 0) dog.photoUrls = detail.photoUrls
        }
      }
    } catch {
      // Petango enrichment is best-effort; the PSPCA record stands alone.
    }
    return dog
  }

  async fetchDog(id: string): Promise<ScrapedDog | null> {
    const petId = id.trim()
    if (!PSPCA_SOURCE_ID_PATTERN.test(petId)) return null
    const browser = await chromium.launch({ headless: this.headless })
    try {
      const context = await browser.newContext({ userAgent: REALISTIC_USER_AGENT })
      const page = await context.newPage()
      const { status, html } = await this.fetchRawHtml(page, petangoDetailUrl(petId))
      if (status === 404) return null
      const block = detectBlock(html, status)
      if (block) {
        throw new AdapterBlockedError(
          this.source,
          block,
          `PSPCA Petango detail page for ${petId} blocked (HTTP ${status}); run stopped`,
        )
      }
      const detail = parsePetangoDetailHtml(html)
      if (!detail) return null
      return mapPetangoDetail(detail)
    } finally {
      await browser.close()
    }
  }

  /**
   * Fetch a server-rendered page as raw HTML. Prefers Playwright's
   * request API (no rendering needed for these pages); falls back to a
   * real navigation when the direct request fails (timeout/network).
   */
  private async fetchRawHtml(
    page: Page,
    url: string,
  ): Promise<{ status: number; html: string }> {
    try {
      const response = await page.request.get(url, { timeout: 30000 })
      return { status: response.status(), html: await response.text() }
    } catch {
      // Request failed (timeout/network): fall through to navigation.
    }
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    return { status: response?.status() ?? 0, html: await page.content() }
  }
}
