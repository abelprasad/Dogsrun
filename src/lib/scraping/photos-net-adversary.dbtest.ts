/**
 * Adversary tests for copyPhoto with real local servers. Run:
 *   ADV_CERT_DIR=<dir with k.pem c.pem> node --env-file=.env.local node_modules/vitest/vitest.mjs run src/lib/scraping/photos-net-adversary.dbtest.ts (npm run test:db)
 * (self-signed cert for 127.0.0.1; NODE_TLS_REJECT_UNAUTHORIZED=0 is set inside the test only).
 */
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import type { AddressInfo } from 'node:net'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { copyPhoto } from './photos'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
const certDir = process.env.ADV_CERT_DIR ?? ''

let png: Buffer
let internalHits: string[] = []
let httpPort = 0
let httpsPort = 0
const servers: (http.Server | https.Server)[] = []
const listen = (s: http.Server | https.Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)))

beforeAll(async () => {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'
  png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#aa3333' } }).png().toBuffer()
  // "internal" plain-http service on loopback
  const internal = http.createServer((req, res) => {
    internalHits.push(req.url ?? '')
    res.writeHead(200, { 'content-type': 'image/png' })
    res.end(png)
  })
  httpPort = await listen(internal)
  // "shelter CDN": https, with a redirect, a bomb, a huge stream, a mislabeled svg
  const cdn = https.createServer({ key: readFileSync(`${certDir}/k.pem`), cert: readFileSync(`${certDir}/c.pem`) }, async (req, res) => {
    const u = req.url ?? ''
    if (u.startsWith('/redir')) { res.writeHead(302, { location: `http://127.0.0.1:${httpPort}/secret-from-redirect.png` }); return res.end() }
    if (u.startsWith('/direct')) { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(png) }
    if (u.startsWith('/bomb')) {
      const b = await sharp({ create: { width: 16000, height: 16000, channels: 3, background: '#000' } }).png({ compressionLevel: 9 }).toBuffer()
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': b.length }); return res.end(b)
    }
    if (u.startsWith('/huge')) {
      res.writeHead(200, { 'content-type': 'image/png' })
      const chunk = Buffer.alloc(1024 * 1024, 7)
      let sent = 0
      const pump = () => { while (sent < 600) { sent++; if (!res.write(chunk)) return void res.once('drain', pump) } res.end() }
      return pump()
    }
    if (u.startsWith('/svg')) {
      res.writeHead(200, { 'content-type': 'image/png' })
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><rect width="50" height="50" fill="red"/></svg>')
    }
    res.writeHead(404); res.end()
  })
  httpsPort = await listen(cdn)
  servers.push(internal, cdn)
})
afterAll(() => servers.forEach((s) => s.close()))

describe('adv: copyPhoto network behaviour', () => {
  it('SSRF-1: https URL on a loopback address is fetched and its bytes land in public storage', async () => {
    const out = await copyPhoto(db, `https://127.0.0.1:${httpsPort}/direct.png`, 'adv-sync-photo-a', 'D1')
    log('ADV SSRF-1 ->', out)
    expect(out).toBeNull()
  })
  it('SSRF-2: a redirect from https to plain http on loopback is followed', async () => {
    internalHits = []
    const out = await copyPhoto(db, `https://127.0.0.1:${httpsPort}/redir.png`, 'adv-sync-photo-b', 'D2')
    log('ADV SSRF-2 internal hits', internalHits, 'stored ->', out)
    expect(internalHits).toEqual([])
  })
  it('bomb: 16000x16000 black PNG (tiny file) does not fail the sync (returns, does not throw)', async () => {
    const t = Date.now(); const rss0 = process.memoryUsage().rss
    const out = await copyPhoto(db, `https://127.0.0.1:${httpsPort}/bomb.png`, 'adv-sync-photo-c', 'D3')
    log('ADV bomb ->', out, 'ms', Date.now() - t, 'rss delta MB', Math.round((process.memoryUsage().rss - rss0) / 1e6))
    expect(typeof out === 'string' || out === null).toBe(true)
  }, 120_000)
  it('huge: a 600 MB body is fully buffered before the 6 MB cap is checked', async () => {
    let peak = 0
    const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 20)
    const rss0 = process.memoryUsage().rss
    const out = await copyPhoto(db, `https://127.0.0.1:${httpsPort}/huge.png`, 'adv-sync-photo-d', 'D4')
    clearInterval(timer)
    log('ADV huge ->', out, 'peak rss delta MB', Math.round((peak - rss0) / 1e6))
    expect(peak - rss0).toBeLessThan(50 * 1024 * 1024)
  }, 120_000)
  it('svg labelled image/png is rasterised and stored', async () => {
    const out = await copyPhoto(db, `https://127.0.0.1:${httpsPort}/svg.png`, 'adv-sync-photo-e', 'D5')
    log('ADV svg ->', out)
  })
})
