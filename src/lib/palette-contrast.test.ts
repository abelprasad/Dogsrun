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
const pairs: [string, string, number][] = [
  [token('ink'), token('cream'), 4.5],
  [token('ink-strong'), token('cream'), 4.5],
  [token('muted'), token('cream'), 4.5],
  [token('muted'), token('card'), 4.5],
  [token('hint'), token('card'), 4.5],
  [token('amber-text'), token('cream'), 4.5],
  [token('amber-text'), token('card'), 4.5],
  [token('rust'), token('cream'), 4.5],
  [token('link'), token('cream'), 4.5],
  ['#1B1208', token('amber'), 4.5],
  [token('on-amber'), token('amber'), 4.5],
  [WHITE, token('green'), 4.5],
  [WHITE, token('rust'), 4.5],
  [token('cream'), token('ink'), 4.5],
  [token('deep-text'), token('ink'), 4.5],
  [token('line'), token('cream'), 3],
  [token('input-line'), token('card'), 3],
  [token('focus'), token('cream'), 3],
]

describe('palette contrast (WCAG 2.2)', () => {
  it.each(pairs)('%s on %s is at least %s', (fg, bg, min) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min)
  })

  it('uses the approved values', () => {
    expect(token('cream')).toBe('#F7F1E3')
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
