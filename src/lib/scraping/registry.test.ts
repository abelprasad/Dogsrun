import { describe, expect, it } from 'vitest'
import { getSource, MDSPCA_CONFIG, PAWS_PHILLY_CONFIG, SOURCES } from './registry'

describe('registry', () => {
  it('lists exactly the wave 1 sources, each with its platform', () => {
    expect(SOURCES.map((s) => [s.key, s.platform])).toEqual([
      ['paws-philly-shelterluv', 'shelterluv'],
      ['mdspca-shelterluv', 'shelterluv'],
      ['acct-shelterluv', 'shelterluv'],
      ['pspca-petango', 'petango'],
    ])
  })

  it('has unique keys and a wrong-shelter id guard on every Shelterluv shelter added after ACCT', () => {
    expect(new Set(SOURCES.map((s) => s.key)).size).toBe(SOURCES.length)
    expect(PAWS_PHILLY_CONFIG.idPattern?.test('PHLP-A-123')).toBe(true)
    expect(PAWS_PHILLY_CONFIG.idPattern?.test('MDSP-A-123')).toBe(false)
    expect(MDSPCA_CONFIG.idPattern?.test('MDSP-A-123')).toBe(true)
    expect(MDSPCA_CONFIG.idPattern?.test('ACCT-A-123')).toBe(false)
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
