import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const css = readFileSync(join(root, 'src/app/globals.css'), 'utf8')

function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`))
  if (!m) throw new Error(`token --color-${name} not found in globals.css`)
  return m[1]
}

function channel(c: number): number {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const WHITE = '#FFFFFF'
// [foreground, background, minimum ratio]
// Text tokens on every surface they can sit on: page cream, section band, card.
const surfaces = ['cream', 'band', 'card', 'card-alt']
const textOnSurfaces: [string, number][] = [
  ['ink', 4.5],
  ['ink-strong', 4.5],
  ['muted', 4.5],
  ['hint', 4.5],
  ['amber-text', 4.5],
  ['rust', 4.5],
  ['link', 4.5],
  ['line', 3],
  ['input-line', 3],
  ['focus', 3],
]
const pairs: [string, string, number][] = [
  ...textOnSurfaces.flatMap(([t, min]) =>
    surfaces.map((s): [string, string, number] => [token(t), token(s), min]),
  ),
  ['#1B1208', token('amber'), 4.5],
  [token('on-amber'), token('amber'), 4.5],
  [WHITE, token('green'), 4.5],
  [WHITE, token('rust'), 4.5],
  [token('cream'), token('ink'), 4.5],
  [token('deep-text'), token('ink'), 4.5],
  // Direction 3: green is a heading/label colour on every light surface; step strip is cream on green;
  // the stats strip is amber numerals (large text, 3:1 is enough, 4.5 holds) and deep-text labels on ink
  ...surfaces.map((s): [string, string, number] => [token('green'), token(s), 4.5]),
  [token('cream'), token('green'), 4.5],
  [token('amber'), token('ink'), 4.5],
  // tag outline (UI, 3:1) against the surfaces it separates; the kraft tape is decoration with no text on it
  ...surfaces.map((s): [string, string, number] => [token('ink'), token(s), 3]),
  [token('ink'), token('kraft'), 3],
]

// Direction 3 textures. Text over texture is measured on the worst pixel: the texture's own colour at its
// maximum alpha, blended over the surface. The alphas are read from globals.css so a stronger texture fails here.
function hexOf(rgb: number[]): string {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
}
function blend(over: string, under: string, alpha: number): string {
  const o = parseInt(over.slice(1), 16)
  const u = parseInt(under.slice(1), 16)
  const mix = (shift: number) => ((o >> shift) & 255) * alpha + ((u >> shift) & 255) * (1 - alpha)
  return hexOf([mix(16), mix(8), mix(0)])
}
const grainM = css.match(/\.bg-grain\s*\{[^}]*values%3D%220 0 0 0 ([\d.]+) 0 0 0 0 ([\d.]+) 0 0 0 0 ([\d.]+) 0 0 0 ([\d.]+) 0%22/)
if (!grainM) throw new Error('grain colour matrix not found in globals.css')
const grainColour = hexOf(grainM.slice(1, 4).map((v) => Number(v) * 255))
const grainAlpha = Number(grainM[4])
const pawsAlpha = Number(css.match(/\.bg-paws\s*\{[^}]*fill-opacity%3D%22(0\.\d+)%22/)?.[1])
// Worst pixel = the grain colour at full strength over the surface. For this warm-white grain it is the lightest
// pixel, so dark text can only gain contrast; the check stays so a darker grain would fail here.
const grained = (s: string) => blend(grainColour, token(s), grainAlpha)
const pawed = blend(token('cream'), token('ink'), pawsAlpha)

// Phase 2: dashboards, auth, Shop and admin. Dashboards and auth reuse the tokens above on cream, band, card and card-alt
// (card-alt carries badges, stat tiles and alerts). Admin stays dark green, with its own muted text and line tokens
// measured on every dark surface it uses; its stat tile for pending approvals is rust at 15% over the tile colour.
const ADMIN_PAGE = '#0B140E'
const ADMIN_TILE = '#122016'
const ADMIN_HOT = blend('#A8583F', ADMIN_TILE, 0.15)
const adminSurfaces = [ADMIN_PAGE, ADMIN_TILE, ADMIN_HOT, '#13241D']
const phase2Pairs: [string, string, number][] = [
  ...adminSurfaces.flatMap((s): [string, string, number][] => [
    [token('dark-muted'), s, 4.5],
    [token('deep-text'), s, 4.5],
    ['#F8F1E8', s, 4.5], // admin body text
    ['#C08A3E', s, 4.5], // admin gold labels and numbers
    ['#C98A7A', s, 4.5], // admin rust text
    ['#7DDBA3', s, 4.5], // admin green text
    [token('dark-line'), s, 3], // admin input and control borders
    [token('cream'), s, 3], // admin focus ring (same cream as the top bar)
  ]),
  ['#140A08', '#C08A3E', 4.5], // admin gold buttons and active tab
  [WHITE, '#A8583F', 4.5], // admin Past Due / disputed badges
  [WHITE, '#2F6B4A', 4.5], // admin approved badges
  // cream pages: the white text on rust and green fills, the amber badge fill, and links
  [token('link'), token('card-alt'), 4.5],
  [token('amber'), token('ink-strong'), 4.5], // amber on the hover tone of the dark buttons
  [token('deep-text'), token('ink-strong'), 4.5],
]

const texturedPairs: [string, string, number][] = [
  // text tokens (and green, the new heading/label colour) on the worst grain pixel of each surface
  ...[...textOnSurfaces.map(([t, min]): [string, number] => [t, min]), ['green', 4.5] as [string, number]].flatMap(
    ([t, min]) => ['cream', 'band'].map((s): [string, string, number] => [token(t), grained(s), min]),
  ),
  // the 3px focus ring on every textured surface (UI component, 3:1)
  [token('focus'), grained('cream'), 3],
  [token('focus'), grained('band'), 3],
  // dark strip and footer: light text and the amber numerals on the worst paw pixel
  [token('deep-text'), pawed, 4.5],
  [token('cream'), pawed, 4.5],
  [token('amber'), pawed, 4.5],
]

describe('palette contrast (WCAG 2.2)', () => {
  it.each(pairs)('%s on %s is at least %s', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
  })

  it.each(phase2Pairs)('phase 2: %s on %s is at least %s', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
  })

  it.each(texturedPairs)('%s on worst texture pixel %s is at least %s', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
  })

  it('textures stay static and faint', () => {
    expect(grainAlpha).toBeGreaterThan(0)
    expect(grainAlpha).toBeLessThanOrEqual(0.8)
    expect(pawsAlpha).toBeGreaterThan(0)
    expect(pawsAlpha).toBeLessThanOrEqual(0.08)
    const textureRules = css.match(/\.bg-(grain|paws)\s*\{[^}]*\}/g) ?? []
    expect(textureRules).toHaveLength(2)
    expect(textureRules.join('')).not.toMatch(/animation|url\((?!"data:)/)
  })

  it('uses the approved values', () => {
    expect(token('cream')).toBe('#EFE6D0')
    expect(token('band')).toBe('#E6DBC2')
    expect(token('card')).toBe('#FBF6EA')
    expect(token('amber')).toBe('#D99A2B')
    expect(token('focus')).toBe('#14532D')
  })
})

describe('forced dark mode is switched off', () => {
  it('globals.css declares color-scheme: only light and never switches palette on prefers-color-scheme', () => {
    expect(css).toMatch(/:root\s*\{[^}]*color-scheme:\s*only light/)
    expect(css).not.toMatch(/prefers-color-scheme/)
  })

  it('root layout exports colorScheme: only light (renders the color-scheme meta tag)', () => {
    const layout = readFileSync(join(root, 'src/app/layout.tsx'), 'utf8')
    expect(layout).toMatch(/colorScheme:\s*["']only light["']/)
  })
})
