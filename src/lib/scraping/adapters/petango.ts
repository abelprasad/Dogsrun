/**
 * DOGSRUN continuous scraping — generic Petango "adoptable search" adapter.
 *
 * `createPetangoAdapter({ source, shelterName })` builds an adapter for any
 * shelter that publishes its dogs through a Petango embed (an iframe on the
 * shelter's own site). Verified live 2026-12-08 against BARCS Baltimore.
 *
 * How the embed works:
 * - The shelter's site embeds
 *   `https://ws.petango.com/webservices/adoptablesearch/wsAdoptableAnimals2.aspx?species=Dog&...&authkey=<KEY>`.
 *   That page is server-rendered HTML, ONE page with every dog (97 for BARCS,
 *   no pagination), one `<li><div class="list-item">` per dog carrying id,
 *   name, sex, breed, age and the primary photo. It shows no total count;
 *   reportedTotal() requires a valid dog total from a separate XML request.
 * - The public detail page `wsAdoptableAnimalDetails.aspx?id=<petId>` needs no
 *   authkey and adds description, color, intake date and every photo.
 * - Plain HTTP + HTML parsing, no browser.
 *
 * The authkey is a credential: it comes from env
 * `PETANGO_AUTHKEY_<SOURCE_UPPERCASE_UNDERSCORE>` (e.g. PETANGO_AUTHKEY_BARCS_PETANGO),
 * is never logged, never put in a URL we store (sourceUrl is the keyless detail
 * URL) and never committed.
 *
 * Safety rules: >= 1 s between requests; identify as DOGSRUN, cap every
 * response at 8 MiB, and stop on HTTP 403/429/CAPTCHA/bot challenge with
 * AdapterBlockedError. No retry or CAPTCHA solving; zero dogs is a failed run.
 *
 * NOT checked: Petango's own terms of use (petango.com redirects to petplace.com).
 */
import {
  AdapterBlockedError,
  type ScrapedDog,
  type ScrapingSource,
  type ShelterAdapter,
} from '../types'
import { normalizeScrapedDog, parseAgeYears } from '../normalize'
import { detectBlock } from './shelterluv'

export const PETANGO_BASE = 'https://ws.petango.com/webservices/adoptablesearch/'
export const PETANGO_COUNT_URL = 'https://ws.petango.com/webservices/wsAdoption.asmx/AdoptableSearch'
export const PETANGO_ID_PATTERN = /^\d+$/
/** Polite delay between requests (plan: >= 1s). */
export const POLITE_DELAY_MS = 1500
/** Bound list, detail, and count response buffering. */
export const PETANGO_MAX_RESPONSE_BYTES = 8 * 1024 * 1024
/** Default detail-page enrichments per run (one request each). */
export const MAX_DETAIL_FETCHES = 200

const USER_AGENT = 'DOGSRUN-scraper/0.1 (+https://dogsrun.org)'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type PetangoConfig = {
  source: ScrapingSource
  shelterName: string
}

export type PetangoOptions = {
  maxDetailFetches?: number
  politeDelayMs?: number
  /** Overrides the env lookup (tests). */
  authkey?: string
  /** Overrides global fetch (tests). */
  fetchFn?: typeof fetch
}

/** `barcs-petango` -> `PETANGO_AUTHKEY_BARCS_PETANGO`. */
export function petangoAuthkeyEnv(source: string): string {
  return `PETANGO_AUTHKEY_${source.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`
}

/** Public, keyless detail URL (this is what we store as sourceUrl). */
export function petangoDetailUrl(petId: string): string {
  return `${PETANGO_BASE}wsAdoptableAnimalDetails.aspx?id=${petId}`
}

export function petangoListUrl(authkey: string): string {
  const q = new URLSearchParams({
    species: 'Dog',
    gender: 'A',
    agegroup: 'All',
    location: '',
    site: '',
    onhold: 'A',
    orderby: 'ID',
    colnum: '4',
    authkey,
    recAmount: '',
    detailsInPopup: 'No',
    featuredPet: 'Include',
    stageID: '',
  })
  return `${PETANGO_BASE}wsAdoptableAnimals2.aspx?${q.toString()}`
}

export function petangoCountUrl(authkey: string): string {
  const q = new URLSearchParams({
    authkey,
    speciesID: 'Dog',
    sex: 'A',
    ageGroup: 'All',
    location: '',
    site: '',
    onHold: 'A',
    orderBy: 'ID',
    primaryBreed: '',
    secondaryBreed: '',
    specialNeeds: '',
    noDogs: '',
    noCats: '',
    noKids: '',
    stageID: '',
    featuredPet: 'Include',
  })
  return `${PETANGO_COUNT_URL}?${q.toString()}`
}

type XmlElement = { name: string; text: string; children: XmlElement[] }

function decodeXmlText(value: string): string | null {
  let invalid = false
  const decoded = value.replace(/&([^;]+);/g, (entity, name: string) => {
    if (name === 'amp') return '&'
    if (name === 'lt') return '<'
    if (name === 'gt') return '>'
    if (name === 'quot') return '"'
    if (name === 'apos') return "'"
    const numeric = name.match(/^#(?:x([0-9a-f]+)|([0-9]+))$/i)
    if (numeric) {
      const codePoint = Number.parseInt(numeric[1] ?? numeric[2], numeric[1] ? 16 : 10)
      if (codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)) {
        return String.fromCodePoint(codePoint)
      }
    }
    invalid = true
    return entity
  })
  const rawAmpersands = value.replace(/&(?:amp|lt|gt|quot|apos|#(?:x[0-9a-f]+|[0-9]+));/gi, '')
  return invalid || rawAmpersands.includes('&') ? null : decoded
}

function parseXml(xml: string): XmlElement | null {
  const tokens = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g
  const stack: XmlElement[] = []
  let root: XmlElement | null = null
  let cursor = 0

  for (const match of xml.matchAll(tokens)) {
    if (match.index !== cursor) return null
    cursor += match[0].length
    const token = match[0]
    if (token.startsWith('<?') || token.startsWith('<!--')) continue
    if (token.startsWith('<![CDATA[')) {
      if (stack.length === 0) return null
      stack[stack.length - 1].text += token.slice(9, -3)
      continue
    }
    if (token.startsWith('<!')) return null
    if (token.startsWith('</')) {
      const closing = token.match(/^<\/([A-Za-z_][\w:.-]*)\s*>$/)
      if (!closing || stack.pop()?.name !== closing[1]) return null
      continue
    }
    if (token.startsWith('<')) {
      const opening = token.match(/^<([A-Za-z_][\w:.-]*)(?:\s+[^<>]*?)?\s*(\/?)>$/)
      if (!opening) return null
      const element: XmlElement = { name: opening[1], text: '', children: [] }
      if (stack.length > 0) stack[stack.length - 1].children.push(element)
      else if (root) return null
      else root = element
      if (!opening[2]) stack.push(element)
      continue
    }
    if (stack.length === 0) {
      if (token.trim()) return null
      continue
    }
    const decoded = decodeXmlText(token)
    if (decoded === null) return null
    stack[stack.length - 1].text += decoded
  }
  if (cursor !== xml.length || stack.length !== 0 || !root) return null
  return root
}

/** Return null unless the response is a clean Petango XML record set. */
export function parsePetangoCountXml(xml: string): number | null {
  const root = parseXml(xml)
  if (!root || root.name.split(':').at(-1) !== 'ArrayOfXmlNode' || root.children.length === 0) return null

  const dogIds = new Set<string>()
  for (const wrapper of root.children) {
    if (wrapper.name.split(':').at(-1) !== 'XmlNode') return null
    if (wrapper.children.length === 0) continue
    if (wrapper.children.length !== 1) return null
    const record = wrapper.children[0]
    if (record.name.split(':').at(-1) !== 'adoptableSearch') return null
    const fields = (name: string) =>
      record.children.filter((child) => child.name.split(':').at(-1) === name)
    const ids = fields('ID')
    const species = fields('Species')
    if (ids.length !== 1 || species.length !== 1 || ids[0].children.length || species[0].children.length) return null
    const id = ids[0].text.trim()
    if (species[0].text.trim() === 'Dog' && PETANGO_ID_PATTERN.test(id)) dogIds.add(id)
  }
  return dogIds.size > 0 ? dogIds.size : null
}

function text(value: string): string {
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

const PLACEHOLDER_PHOTO = /photo-not-available/i

export type PetangoListEntry = {
  sourceId: string
  name: string
  species: string
  sex: string
  breed: string
  age: string
  photoUrl: string | null
}

/** Parse the one-page list. Entries without a numeric id are skipped. */
export function parsePetangoListHtml(html: string): PetangoListEntry[] {
  const entries: PetangoListEntry[] = []
  const seen = new Set<string>()
  for (const match of html.matchAll(/<div class="list-item">([\s\S]*?)<\/li>/gi)) {
    const block = match[1]
    const field = (cls: string) => {
      const m = block.match(new RegExp(`class="list-animal-${cls}"[^>]*>([\\s\\S]*?)</div>`, 'i'))
      return m ? text(m[1]) : ''
    }
    const sourceId = field('id')
    if (!PETANGO_ID_PATTERN.test(sourceId) || seen.has(sourceId)) continue
    seen.add(sourceId)
    const img = block.match(/<img[^>]*\bsrc="([^"]+)"/i)?.[1] ?? null
    entries.push({
      sourceId,
      name: field('name'),
      species: field('species'),
      sex: field('sexSN'),
      breed: field('breed'),
      age: field('age'),
      photoUrl: img && !PLACEHOLDER_PHOTO.test(img) ? img : null,
    })
  }
  return entries
}

/**
 * Petango breed is "<primary>/<secondary>". Primary "Mixed Breed, Large (over 44 lbs
 * fully grown)" is a size group, not a breed: the real breed is then the secondary
 * ("Terrier, Pit Bull"), or "Mixed Breed" when the secondary is "Mix" or empty.
 */
export function splitPetangoBreed(raw: string): { breed: string; mix: boolean } {
  const slash = raw.lastIndexOf('/')
  const primary = (slash === -1 ? raw : raw.slice(0, slash)).trim()
  const secondary = (slash === -1 ? '' : raw.slice(slash + 1)).trim()
  const hasSecondary = secondary !== '' && secondary.toLowerCase() !== primary.toLowerCase()
  if (/^mixed breed\b/i.test(primary)) {
    const real = hasSecondary && secondary.toLowerCase() !== 'mix' ? secondary : 'Mixed Breed'
    return { breed: real, mix: true }
  }
  return { breed: primary, mix: hasSecondary }
}

export type PetangoDetail = {
  sourceId: string
  description: string
  color: string | null
  size: string | null
  age: string | null
  intakeDate: string | null
  photoUrls: string[]
}

function span(html: string, id: string): string | null {
  const m = html.match(new RegExp(`<span id="${id}"[^>]*>([\\s\\S]*?)</span>`, 'i'))
  return m ? text(m[1]) || null : null
}

/** "8/17/2026" -> "2026-08-17"; anything else -> null. */
function usDateToIso(raw: string | null): string | null {
  const m = raw?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null
}

/** Parse a public detail page. Null when it has no numeric Animal ID or is not a dog. */
export function parsePetangoDetailHtml(html: string): PetangoDetail | null {
  const sourceId = span(html, 'lblID') ?? ''
  if (!PETANGO_ID_PATTERN.test(sourceId)) return null
  if (span(html, 'lblSpecies') !== 'Dog') return null
  const descRaw = html.match(/<span id="lbDescription"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? ''
  const photoUrls = Array.from(
    new Set(
      Array.from(
        html.matchAll(/<a id="lnkPhoto\d+"[^>]*href="(https:\/\/[^"]+)"/gi),
        (m) => m[1],
      ),
    ),
  ).filter((u) => !PLACEHOLDER_PHOTO.test(u))
  return {
    sourceId,
    description: text(descRaw.replace(/<br\s*\/?>/gi, '\n')).replace(/\s+/g, ' '),
    color: span(html, 'lblColor'),
    size: span(html, 'lblSize'),
    age: span(html, 'lbAge'),
    intakeDate: usDateToIso(span(html, 'lblIntakeDate')),
    photoUrls,
  }
}

export function mapPetangoDog(
  config: PetangoConfig,
  entry: PetangoListEntry,
  detail: PetangoDetail | null,
  scrapedAt?: string,
): ScrapedDog | null {
  if (entry.species !== 'Dog') return null
  const { breed, mix } = splitPetangoBreed(entry.breed)
  const photoUrls = detail?.photoUrls.length
    ? detail.photoUrls
    : entry.photoUrl
      ? [entry.photoUrl]
      : []
  return normalizeScrapedDog({
    source: config.source,
    sourceId: entry.sourceId,
    sourceUrl: petangoDetailUrl(entry.sourceId),
    name: entry.name,
    breed,
    secondaryBreed: mix ? 'Mix' : null,
    ageYears: parseAgeYears(detail?.age ?? entry.age),
    sex: entry.sex,
    color: detail?.color ? [detail.color] : [],
    description: detail?.description ?? '',
    photoUrls,
    status: 'available',
    intakeDate: detail?.intakeDate ?? null,
    euthanasiaDate: null,
    scrapedAt,
  })
}

export function createPetangoAdapter(config: PetangoConfig, options: PetangoOptions = {}): ShelterAdapter {
  const delay = Math.max(1000, options.politeDelayMs ?? POLITE_DELAY_MS)
  const maxDetails = options.maxDetailFetches ?? MAX_DETAIL_FETCHES
  const doFetch = options.fetchFn ?? fetch
  let lastRequestAt = 0

  const blocked = (reason: ConstructorParameters<typeof AdapterBlockedError>[1], msg: string) =>
    new AdapterBlockedError(config.source, reason, msg)

  async function readBody(response: Response, what: string): Promise<string> {
    const reader = response.body?.getReader()
    if (!reader) return ''

    const chunks: Uint8Array[] = []
    let size = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (size + value.byteLength > PETANGO_MAX_RESPONSE_BYTES) {
          const prefix = new Uint8Array(size)
          let offset = 0
          for (const chunk of chunks) {
            prefix.set(chunk, offset)
            offset += chunk.byteLength
          }
          const block = detectBlock(new TextDecoder().decode(prefix), response.status)
          await reader.cancel().catch(() => undefined)
          throw blocked(
            block ?? 'site-changed',
            block
              ? `Petango ${what} blocked; run stopped, nothing imported`
              : `Petango ${what} response exceeded ${PETANGO_MAX_RESPONSE_BYTES} bytes; run stopped`,
          )
        }
        chunks.push(value)
        size += value.byteLength
      }
    } finally {
      reader.releaseLock()
    }

    const body = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      body.set(chunk, offset)
      offset += chunk.byteLength
    }
    return new TextDecoder().decode(body)
  }

  /** One GET, spaced >= delay from the previous one. Throws AdapterBlockedError on a block. */
  async function get(url: string, what: string, accept = 'text/html'): Promise<{ status: number; body: string }> {
    const wait = lastRequestAt + delay - Date.now()
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
    let res: Response
    try {
      // The URL can carry the authkey, so no error message below ever includes it.
      res = await doFetch(url, {
        headers: { 'user-agent': USER_AGENT, accept },
        signal: AbortSignal.timeout(30000),
      })
    } catch {
      throw blocked('network', `Petango ${what} request failed (network/timeout); run stopped`)
    }
    const status = res.status
    const statusBlock = detectBlock('', status)
    if (statusBlock) throw blocked(statusBlock, `Petango ${what} blocked (HTTP ${status}); run stopped, nothing imported`)

    let body: string
    try {
      body = await readBody(res, what)
    } catch (error) {
      if (error instanceof AdapterBlockedError) throw error
      throw blocked('network', `Petango ${what} response failed (network/timeout); run stopped`)
    }
    const block = detectBlock(body, status)
    if (block) throw blocked(block, `Petango ${what} blocked (HTTP ${status}); run stopped, nothing imported`)
    return { status, body }
  }

  return {
    source: config.source,
    shelterName: config.shelterName,

    async listDogs(): Promise<ScrapedDog[]> {
      const envName = petangoAuthkeyEnv(config.source)
      const authkey = options.authkey ?? process.env[envName]
      if (!authkey) throw new Error(`Missing Petango authkey: set ${envName} in .env.local`)

      const list = await get(petangoListUrl(authkey), 'list')
      if (list.status !== 200) {
        throw blocked('unknown', `Petango list returned HTTP ${list.status}; run stopped`)
      }
      const entries = parsePetangoListHtml(list.body).filter((e) => e.species === 'Dog')
      if (entries.length === 0) {
        throw blocked('zero-dogs', 'Petango list returned zero dogs (bad authkey or changed page); failed run, not an empty shelter')
      }

      const runAt = new Date().toISOString()
      const dogs: ScrapedDog[] = []
      for (const [i, entry] of entries.entries()) {
        let detail: PetangoDetail | null = null
        if (i < maxDetails) {
          // Best-effort enrichment: a missing detail page never drops the dog, a block still stops the run.
          const res = await get(petangoDetailUrl(entry.sourceId), `detail ${entry.sourceId}`)
          if (res.status === 200) detail = parsePetangoDetailHtml(res.body)
        }
        const dog = mapPetangoDog(config, entry, detail, runAt)
        if (dog) dogs.push(dog)
      }
      if (dogs.length === 0) {
        throw blocked('zero-dogs', 'Petango list entries could not be read as dogs; failed run')
      }
      return dogs
    },

    async reportedTotal(): Promise<number> {
      const envName = petangoAuthkeyEnv(config.source)
      const authkey = options.authkey ?? process.env[envName]
      if (!authkey) throw new Error(`Missing Petango authkey: set ${envName} in .env.local`)

      const response = await get(petangoCountUrl(authkey), 'count', 'application/xml')
      if (response.status !== 200) {
        throw blocked('site-changed', `Petango count returned HTTP ${response.status}; run stopped`)
      }
      const total = parsePetangoCountXml(response.body)
      if (total === null) {
        throw blocked('site-changed', 'Petango count response was empty or changed; run stopped')
      }
      return total
    },
  }
}
