import { describe, expect, it } from 'vitest'
import { getSource, MDSPCA_CONFIG, PAWS_PHILLY_CONFIG, SOURCES } from './registry'
import { isApprovedSource } from './waves'

describe('registry', () => {
  it('lists known sources with their platform', () => {
    expect(SOURCES.map((s) => [s.key, s.platform])).toEqual([
      ['paws-philly-shelterluv', 'shelterluv'],
      ['mdspca-shelterluv', 'shelterluv'],
      ['acct-shelterluv', 'shelterluv'],
      ['pspca-petango', 'petango'],
      ['barcs-petango', 'petango'],
      ['awanj-petango', 'petango'],
      ['luzerne-petango', 'petango'],
      ['aacspca-petango', 'petango'],
      ['fairfaxcounty-petango', 'petango'],
      ['bentoncounty-petango', 'petango'],
      ['pawmetto-petango', 'petango'],
      ['rochester-petango', 'petango'],
    ])
  })

  it('approves BARCS and AWA in wave 1', () => {
    expect(isApprovedSource('barcs-petango')).toBe(true)
    expect(isApprovedSource('awanj-petango')).toBe(true)
  })

  it('approves only the six new Petango shelters in wave 2', () => {
    const wave2 = [
      'luzerne-petango',
      'aacspca-petango',
      'fairfaxcounty-petango',
      'bentoncounty-petango',
      'pawmetto-petango',
      'rochester-petango',
    ]
    for (const key of wave2) expect(isApprovedSource(key)).toBe(true)
    expect(isApprovedSource('fairhumane-petango')).toBe(false)
    expect(isApprovedSource('chicagopetrescue-petango')).toBe(false)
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
