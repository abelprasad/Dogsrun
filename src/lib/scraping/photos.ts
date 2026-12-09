/**
 * Copy a scraped dog's cover photo into our own storage (plan decision 10: copy, credit the shelter, delete the
 * copies when a shelter is removed). The original URL stays in dogs.photo_source_url.
 *
 * Only the cover photo: the dogs table and the public pages hold one photo per dog.
 * Compressed before storing, same limits as the browser upload (1200 px longest edge, about 300 KB): WebP,
 * quality stepped down until it fits. Keeps storage and egress small.
 *
 * NOT for feeds whose terms allow display only (RescueGroups): those stay hotlinked.
 * Every failure returns null so the caller falls back to the shelter's own image URL; a photo problem never
 * fails a sync.
 */
import { createHash } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { STORAGE_BUCKETS } from '../constants'

export const MAX_PHOTO_BYTES = 6 * 1024 * 1024 // largest download we accept; the stored copy is far smaller
export const PHOTO_MAX_EDGE = 1200
export const PHOTO_TARGET_BYTES = 300 * 1024
const QUALITY_STEPS = [75, 60, 45, 30]
const EDGE_STEPS = [PHOTO_MAX_EDGE, 1000, 800, 600]
const MAX_REDIRECTS = 3
const FETCH_TIMEOUT_MS = 20_000
// Raster types only (never SVG). sharp also checks the real content, not just this header.
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

/**
 * Resize to at most 1200 px and re-encode as WebP, lowering quality until it is <= 300 KB. If it is still too big at
 * the lowest quality, step the longest edge down (1000, 800, 600). Null if unreadable or still over the cap.
 */
export async function compressPhoto(input: Uint8Array): Promise<Uint8Array | null> {
  try {
    for (const edge of EDGE_STEPS) {
      for (const quality of edge === PHOTO_MAX_EDGE ? QUALITY_STEPS : QUALITY_STEPS.slice(-1)) {
        const out = await sharp(input, { failOn: 'none' })
          .rotate()
          .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
          .webp({ quality })
          .toBuffer()
        if (out.length > 0 && out.length <= PHOTO_TARGET_BYTES) return out
      }
    }
    return null
  } catch {
    return null
  }
}

/** Storage folder holding every copied photo of one source (so a removal can delete them all). */
export function sourcePhotoFolder(source: string): string {
  return `scraped/${source.replace(/[^a-z0-9_-]/gi, '_')}`
}

/** Stable object path: same dog + same source image -> same path (re-runs overwrite, never pile up). */
export function photoObjectPath(source: string, sourceId: string, imageUrl: string, ext: string): string {
  const id = sourceId.replace(/[^a-z0-9_-]/gi, '_')
  const hash = createHash('sha1').update(imageUrl).digest('hex').slice(0, 10)
  return `${sourcePhotoFolder(source)}/${id}-${hash}.${ext}`
}

/** True for loopback, private, link-local, CGNAT, multicast/reserved and other non-public IPv4/IPv6 addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase()
  const kind = isIP(ip)
  if (kind === 4) {
    const [a, b, c] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19))
  }
  if (kind === 6) {
    const g = ipv6Groups(ip)
    if (!g) return true
    const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
    if (g.slice(0, 6).every((x) => x === 0)) return true // ::, ::1 and the deprecated IPv4-compatible range
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivateAddress(v4(g[6], g[7])) // ::ffff:a.b.c.d
    if (g[0] === 0x64 && g[1] === 0xff9b) return isPrivateAddress(v4(g[6], g[7])) // NAT64
    if (g[0] === 0x2002) return isPrivateAddress(v4(g[1], g[2])) // 6to4
    return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00
  }
  return true // not an IP at all: refuse rather than guess
}

/** Expand an IPv6 literal into 8 16-bit groups (handles "::" and a dotted IPv4 tail). Null if malformed. */
function ipv6Groups(ip: string): number[] | null {
  let text = ip
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text)
  if (tail) {
    const o = tail[1].split('.').map(Number)
    text = text.slice(0, -tail[1].length) + ((o[0] << 8) | o[1]).toString(16) + ':' + ((o[2] << 8) | o[3]).toString(16)
  }
  const [head, rest, extra] = text.split('::')
  if (extra !== undefined) return null
  const left = head ? head.split(':') : []
  const right = rest ? rest.split(':') : []
  const fill = rest === undefined ? 0 : 8 - left.length - right.length
  if (rest === undefined ? left.length !== 8 : fill < 1) return null
  const groups = [...left, ...Array<string>(fill).fill('0'), ...right].map((x) => parseInt(x, 16))
  return groups.length === 8 && groups.every((x) => x >= 0 && x <= 0xffff) ? groups : null
}

/** Syntactic check for a scraped photo URL: https, no userinfo, and not localhost/.local/.internal or a private IP literal. */
export function isPublicHttpsUrl(raw: string): boolean {
  let url: URL
  try { url = new URL(raw) } catch { return false }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  if (!host || host === 'localhost' || /\.(localhost|local|internal)$/.test(host)) return false
  return isIP(host) ? !isPrivateAddress(host) : true
}

/** isPublicHttpsUrl plus DNS: every address the name resolves to must be public. */
// ponytail: the later fetch resolves the name again, so a DNS-rebinding host can still slip through; pin the
// address with an undici dispatcher if photo hosts ever become untrusted at that level.
async function isSafeToFetch(raw: string): Promise<boolean> {
  if (!isPublicHttpsUrl(raw)) return false
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, '')
  if (isIP(host)) return true
  const addresses = await lookup(host, { all: true })
  return addresses.length > 0 && addresses.every((a) => !isPrivateAddress(a.address))
}

/** Read a response body into memory, giving up (and closing the connection) once it passes MAX_PHOTO_BYTES. */
async function readCapped(res: Response): Promise<Uint8Array | null> {
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_PHOTO_BYTES) { await res.body?.cancel(); return null }
  if (!res.body) return null
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_PHOTO_BYTES) { await reader.cancel(); return null }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

/** GET with manual redirects: every hop (max 3) must pass isSafeToFetch. Null when refused or not a 2xx. */
async function fetchPublic(startUrl: string, signal: AbortSignal): Promise<Response | null> {
  let current = startUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await isSafeToFetch(current))) return null
    const res = await fetch(current, { signal, redirect: 'manual', headers: { 'User-Agent': 'DOGSRUN/0.1 (+https://dogsrun.org)' } })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel()
      current = new URL(location, current).href
      continue
    }
    if (!res.ok) { await res.body?.cancel(); return null }
    return res
  }
  return null
}

export async function copyPhoto(db: SupabaseClient, imageUrl: string, source: string, sourceId: string): Promise<string | null> {
  try {
    const res = await fetchPublic(imageUrl, AbortSignal.timeout(FETCH_TIMEOUT_MS))
    if (!res) return null
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
    if (!ACCEPTED_TYPES.has(type)) { await res.body?.cancel(); return null }
    const raw = await readCapped(res)
    if (!raw || raw.length === 0) return null
    const bytes = await compressPhoto(raw)
    if (!bytes) return null
    const path = photoObjectPath(source, sourceId, imageUrl, 'webp')
    const { error } = await db.storage.from(STORAGE_BUCKETS.DOG_PHOTOS).upload(path, bytes, {
      contentType: 'image/webp',
      upsert: true,
      cacheControl: '31536000', // the path changes when the source image changes, so long caching is safe
    })
    if (error) return null
    return db.storage.from(STORAGE_BUCKETS.DOG_PHOTOS).getPublicUrl(path).data.publicUrl
  } catch {
    return null
  }
}

/** Delete every copied photo of a source (used when a shelter opts out or is removed). Returns how many. */
export async function deleteSourcePhotos(db: SupabaseClient, source: string): Promise<number> {
  const folder = sourcePhotoFolder(source)
  let removed = 0
  for (;;) {
    const { data } = await db.storage.from(STORAGE_BUCKETS.DOG_PHOTOS).list(folder, { limit: 100 })
    if (!data || data.length === 0) return removed
    const { error } = await db.storage.from(STORAGE_BUCKETS.DOG_PHOTOS).remove(data.map((f) => `${folder}/${f.name}`))
    if (error) return removed
    removed += data.length
  }
}

/** Run `fn` over `items` with a small fixed concurrency (polite to the shelter's image host). */
export async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }))
  return results
}
