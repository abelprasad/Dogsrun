import { beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'

const lookupMock = vi.hoisted(() => vi.fn())
vi.mock('node:dns/promises', () => ({ lookup: lookupMock }))
import { copyPhoto, isPrivateAddress, isPublicHttpsUrl } from './photos'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

const uploads: { path: string; size: number }[] = []
const fakeDb = {
  storage: { from: () => ({
    upload: async (path: string, bytes: Uint8Array) => { uploads.push({ path, size: bytes.length }); return { error: null } },
    getPublicUrl: (p: string) => ({ data: { publicUrl: `https://ours/${p}` } }),
  }) },
} as never

const png = (w = 40, h = 40) => sharp({ create: { width: w, height: h, channels: 3, background: '#a33' } }).png().toBuffer()
function resp(body: Uint8Array | string | ReadableStream, init: ResponseInit & { type?: string } = {}) {
  return new Response(body as never, { status: 200, headers: { 'content-type': init.type ?? 'image/png', ...(init.headers as object) }, ...init })
}
beforeEach(() => { uploads.length = 0; lookupMock.mockReset(); lookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]) })

describe('adv2: validator literals', () => {
  const hostile = [
    'https://127.0.0.1/a', 'https://2130706433/a', 'https://0177.0.0.1/a', 'https://0x7f.1/a', 'https://127.1/a', 'https://0.0.0.0/a',
    'https://[::ffff:7f00:1]/a', 'https://[::FFFF:7F00:1]/a', 'https://[::ffff:127.0.0.1]/a', 'https://localhost./a', 'https://LOCALHOST/a',
    'https://a.localhost/a', 'https://a.localhost./a', 'https://[::1]/a', 'https://[0:0:0:0:0:0:0:1]/a', 'https://169.254.169.254/a',
    'https://[fe80::1]/a', 'https://[64:ff9b::7f00:1]/a', 'https://[2002:7f00:1::]/a', 'https://%31%32%37.0.0.1/a', 'https://１２７．０．０．１/a',
    'https://10.0.0.1/a', 'https://100.64.0.1/a', 'https://[fc00::1]/a', 'https://x.internal/a', 
    'https://[64:ff9b:1::7f00:1]/a',  'https://192.0.0.8/a', 'https://[::127.0.0.1]/a',
     'https://[::ffff:a9fe:a9fe]/a', 'https://192.168.1.1./a', 'https://0x7f000001/a', 'https://017700000001/a',
  ]
  for (const u of hostile) it(`refuses ${u}`, () => { expect(isPublicHttpsUrl(u)).toBe(false) })
})

describe('adv2: copyPhoto network handling (fetch + dns mocked)', () => {
  it('redirect to loopback is never fetched', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/x' } }))
    vi.stubGlobal('fetch', f)
    expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')).toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('redirect via protocol-relative/relative/ftp/file/data locations never reaches a private host', async () => {
    for (const loc of ['//127.0.0.1/x', '/\\127.0.0.1/x', 'http://example.com/x', 'ftp://example.com/x', 'file:///etc/passwd', 'data:image/png;base64,AAAA', 'https://example.com@127.0.0.1/x']) {
      const f = vi.fn().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: loc } }))
      vi.stubGlobal('fetch', f)
      expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')).toBeNull()
      expect(f, loc).toHaveBeenCalledTimes(1)
    }
  })
  it('redirect loop stops after 4 requests', async () => {
    const f = vi.fn().mockImplementation(async () => new Response(null, { status: 302, headers: { location: 'https://cdn.example.com/a.png' } }))
    vi.stubGlobal('fetch', f)
    expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')).toBeNull()
    expect(f.mock.calls.length).toBeLessThanOrEqual(4)
  })
  it('a hop whose DNS has one private answer is refused', async () => {
    lookupMock.mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }]).mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }, { address: '::ffff:10.0.0.1', family: 6 }])
    const f = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://evil.example.org/x' } }))
    vi.stubGlobal('fetch', f)
    expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')).toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('chunked body with no content-length and a lying small content-length are both capped', async () => {
    let sent = 0
    const stream = new ReadableStream({ pull(c) { sent += 1 << 20; c.enqueue(new Uint8Array(1 << 20)) } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp(stream, { headers: { 'content-length': '10' } })))
    expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')).toBeNull()
    expect(sent).toBeLessThan(20 << 20)
  })
  it('SVG body served as image/png does not produce an upload that embeds a local file', async () => {
    const secretPng = '/'.concat('etc/hostname')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100"><image xlink:href="file://${secretPng}" width="100" height="100"/><rect width="10" height="10" fill="red"/></svg>`
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp(svg)))
    const r = await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')
    log('SVG-as-png result:', r, uploads)
  })
  it('pixel bomb: tiny PNG, 16383x16383', async () => {
    const big = await sharp({ create: { width: 16383, height: 16383, channels: 3, background: "#000" } }).png({ compressionLevel: 9 }).toBuffer()
    log('bomb file bytes', big.length)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp(big)))
    const t = Date.now(); let peak = 0
    const iv = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss) }, 50)
    const r = await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '1')
    clearInterval(iv)
    log('bomb result', r, 'ms', Date.now() - t, 'peakRssMB', Math.round(peak / 1e6))
  }, 120_000)
  it('control: a normal png is copied', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp(await png())))
    expect(await copyPhoto(fakeDb, 'https://cdn.example.com/a.png', 'adversary2-sync-p', '../../x')).toContain('scraped/adversary2-sync-p/')
    expect(uploads[0].path).not.toContain('..')
  })
})
void isPrivateAddress
