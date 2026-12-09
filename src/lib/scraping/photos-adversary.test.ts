import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { compressPhoto, PHOTO_TARGET_BYTES } from './photos'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

// F-PHOTO-SIZE: the stored copy must be <= ~300 KB. compressPhoto returns the q30 result even when it is still bigger.
describe('adv: compressPhoto size cap', () => {
  it('a high-entropy 1200x1200 image still ends <= 300 KB', async () => {
    const raw = randomBytes(1200 * 1200 * 3)
    const png = await sharp(raw, { raw: { width: 1200, height: 1200, channels: 3 } }).png().toBuffer()
    const out = await compressPhoto(png)
    log('ADV noise 1200x1200 -> stored bytes', out?.length, 'cap', PHOTO_TARGET_BYTES)
    expect(out).not.toBeNull()
    expect(out!.length).toBeLessThanOrEqual(PHOTO_TARGET_BYTES)
  }, 60_000)

  it('a detailed 4000x3000 photo-like image ends <= 300 KB', async () => {
    const w = 4000, h = 3000
    const raw = randomBytes(w * h * 3)
    const jpg = await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 90 }).toBuffer()
    const out = await compressPhoto(jpg)
    log('ADV noise 4000x3000 jpeg(', jpg.length, ') -> stored bytes', out?.length)
    expect(out!.length).toBeLessThanOrEqual(PHOTO_TARGET_BYTES)
  }, 120_000)
})
