import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { compressPhoto, mapPool, PHOTO_MAX_EDGE, PHOTO_TARGET_BYTES, photoObjectPath, sourcePhotoFolder } from './photos'

describe('photo paths', () => {
  it('keeps every copy of a source under one folder and is stable per image', () => {
    const a = photoObjectPath('acct-shelterluv', 'ACCT-A-1', 'https://img/x.jpg', 'jpg')
    expect(a.startsWith(`${sourcePhotoFolder('acct-shelterluv')}/ACCT-A-1-`)).toBe(true)
    expect(a).toBe(photoObjectPath('acct-shelterluv', 'ACCT-A-1', 'https://img/x.jpg', 'jpg'))
    expect(a).not.toBe(photoObjectPath('acct-shelterluv', 'ACCT-A-1', 'https://img/y.jpg', 'jpg'))
  })
  it('cannot escape its folder through a hostile source id', () => {
    const p = photoObjectPath('s', '../../x/y', 'https://img/x.jpg', 'jpg')
    expect(p.includes('..')).toBe(false)
    expect(p.split('/').length).toBe(3)
  })
})

describe('mapPool', () => {
  it('keeps result order and never exceeds the concurrency', async () => {
    let active = 0
    let peak = 0
    const out = await mapPool([1, 2, 3, 4, 5, 6], 2, async (n) => {
      active++
      peak = Math.max(peak, active)
      await new Promise((r) => setTimeout(r, 5))
      active--
      return n * 10
    })
    expect(out).toEqual([10, 20, 30, 40, 50, 60])
    expect(peak).toBeLessThanOrEqual(2)
  })
})

describe('compressPhoto', () => {
  it('shrinks a big photo to <= 1200 px and <= 300 KB as WebP', async () => {
    const big = await sharp({ create: { width: 3200, height: 2400, channels: 3, background: { r: 120, g: 90, b: 60 }, noise: { type: 'gaussian', mean: 128, sigma: 12 } } })
      .jpeg({ quality: 95 }).toBuffer()
    const out = await compressPhoto(big)
    expect(out).not.toBeNull()
    const meta = await sharp(out!).metadata()
    expect(meta.format).toBe('webp')
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(PHOTO_MAX_EDGE)
    expect(out!.length).toBeLessThanOrEqual(PHOTO_TARGET_BYTES)
    expect(out!.length).toBeLessThan(big.length)
  })
  it('does not enlarge a small photo and rejects non-images', async () => {
    const small = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#336699' } }).png().toBuffer()
    const meta = await sharp((await compressPhoto(small))!).metadata()
    expect(meta.width).toBe(200)
    expect(await compressPhoto(new TextEncoder().encode('<html>not an image</html>'))).toBeNull()
  })
})
