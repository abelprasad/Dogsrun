import { describe, expect, it } from 'vitest'
import { getSource, SOURCES } from './registry'

describe('registry', () => {
  it('lists exactly ACCT and PSPCA', () => {
    expect(SOURCES.map((s) => [s.key, s.platform])).toEqual([
      ['acct-shelterluv', 'shelterluv'],
      ['pspca-petango', 'petango'],
    ])
  })

  it('creates adapters whose source matches the key (no network on create)', () => {
    for (const entry of SOURCES) {
      expect(entry.create().source).toBe(entry.key)
    }
    expect(typeof getSource('acct-shelterluv')?.create().reportedTotal).toBe('function')
  })

  it('returns undefined for unknown keys', () => {
    expect(getSource('nope')).toBeUndefined()
  })
})
