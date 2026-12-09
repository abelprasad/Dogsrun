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
const surfaces = ['cream', 'band', 'card']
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
]

describe('palette contrast (WCAG 2.2)', () => {
  it.each(pairs)('%s on %s is at least %s', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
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
