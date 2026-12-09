import { describe, expect, it } from 'vitest'
import {
  getSource,
  MDSPCA_CONFIG,
  PAWS_PHILLY_CONFIG,
  HUMANE_ANIMAL_PARTNERS_CONFIG,
  BERKS_ARL_CONFIG,
  HSTB_CONFIG,
  HUMANE_SOCIETY_NCFL_CONFIG,
  HOUSTON_HUMANE_CONFIG,
  ANTI_CRUELTY_CONFIG,
  ANGEL_CITY_PITS_CONFIG,
  HIGH_COUNTRY_CONFIG,
  PAWS_ATLANTA_CONFIG,
  CARTERET_COUNTY_CONFIG,
  ASHEVILLE_HUMANE_CONFIG,
  ETOWAH_VALLEY_CONFIG,
  HUMANE_SOCIETY_TENNESSEE_CONFIG,
  HUMANE_SOCIETY_WEST_MI_CONFIG,
  SOURCES,
} from './registry'
import { isApprovedSource } from './waves'

describe('registry', () => {
  it('lists known sources with their platform', () => {
    expect(SOURCES.map((s) => [s.key, s.platform])).toEqual([
      ['paws-philly-shelterluv', 'shelterluv'],
      ['mdspca-shelterluv', 'shelterluv'],
      ['acct-shelterluv', 'shelterluv'],
      ['pspca-petango', 'petango'],
      ['humaneanimalpartners-shelterluv', 'shelterluv'],
      ['berksarl-shelterluv', 'shelterluv'],
      ['hstb-shelterluv', 'shelterluv'],
      ['humanesocietyncfl-shelterluv', 'shelterluv'],
      ['houstonhumane-shelterluv', 'shelterluv'],
      ['anticruelty-shelterluv', 'shelterluv'],
      ['angelcitypits-shelterluv', 'shelterluv'],
      ['highcountry-shelterluv', 'shelterluv'],
      ['pawsatlanta-shelterluv', 'shelterluv'],
      ['carteretcounty-shelterluv', 'shelterluv'],
      ['ashevillehumane-shelterluv', 'shelterluv'],
      ['etowahvalley-shelterluv', 'shelterluv'],
      ['hstennessee-shelterluv', 'shelterluv'],
      ['hswestmi-shelterluv', 'shelterluv'],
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

  it('approves only the seven new Shelterluv shelters in wave 3', () => {
    const wave3 = [
      'humaneanimalpartners-shelterluv',
      'berksarl-shelterluv',
      'hstb-shelterluv',
      'humanesocietyncfl-shelterluv',
      'houstonhumane-shelterluv',
      'anticruelty-shelterluv',
      'angelcitypits-shelterluv',
    ]
    for (const key of wave3) expect(isApprovedSource(key)).toBe(true)
    expect(isApprovedSource('acct-shelterluv')).toBe(true)
    expect(isApprovedSource('luzerne-petango')).toBe(true)
  })

  it('has unique keys and a wrong-shelter id guard on every Shelterluv shelter added after ACCT', () => {
    expect(new Set(SOURCES.map((s) => s.key)).size).toBe(SOURCES.length)
    expect(PAWS_PHILLY_CONFIG.idPattern?.test('PHLP-A-123')).toBe(true)
    expect(PAWS_PHILLY_CONFIG.idPattern?.test('MDSP-A-123')).toBe(false)
    expect(MDSPCA_CONFIG.idPattern?.test('MDSP-A-123')).toBe(true)
    expect(MDSPCA_CONFIG.idPattern?.test('ACCT-A-123')).toBe(false)
  })

  it('uses the dry-run id prefixes as wrong-shelter guards for wave 3', () => {
    const configs = [
      [HUMANE_ANIMAL_PARTNERS_CONFIG, 'DEL-A-9523'],
      [BERKS_ARL_CONFIG, 'ARLB-A-144662'],
      [HSTB_CONFIG, 'HSTB-A-81070'],
      [HUMANE_SOCIETY_NCFL_CONFIG, 'CHUA-A-36852'],
      [HOUSTON_HUMANE_CONFIG, 'HHTX-A-254'],
      [ANTI_CRUELTY_CONFIG, 'ACIL-A-3040'],
      [ANGEL_CITY_PITS_CONFIG, 'ACPB-A-3700'],
    ] as const
    for (const [config, sourceId] of configs) {
      expect(config.idPattern?.test(sourceId)).toBe(true)
      expect(config.idPattern?.test('OTHER-A-1')).toBe(false)
    }
  })

  it('approves only the seven qualified Round 3 shelters in wave 4', () => {
    const wave4 = [
      'highcountry-shelterluv',
      'pawsatlanta-shelterluv',
      'carteretcounty-shelterluv',
      'ashevillehumane-shelterluv',
      'etowahvalley-shelterluv',
      'hstennessee-shelterluv',
      'hswestmi-shelterluv',
    ]
    for (const key of wave4) expect(isApprovedSource(key)).toBe(true)
    expect(isApprovedSource('coloradoanimalrescue-shelterluv')).toBe(false)
    expect(isApprovedSource('tricountyhs-shelterluv')).toBe(false)
    expect(isApprovedSource('elmbrook-shelterluv')).toBe(false)
  })

  it('uses only dry-run id prefixes as wrong-shelter guards for wave 4', () => {
    const configs = [
      [HIGH_COUNTRY_CONFIG, 'HCHF-A-5288'],
      [PAWS_ATLANTA_CONFIG, 'PATL-A-472'],
      [CARTERET_COUNTY_CONFIG, 'TSNC-A-1165'],
      [ASHEVILLE_HUMANE_CONFIG, 'AHS-A-86195'],
      [ETOWAH_VALLEY_CONFIG, 'EVHS-A-1906'],
      [HUMANE_SOCIETY_TENNESSEE_CONFIG, 'HSTV-A-437'],
      [HUMANE_SOCIETY_WEST_MI_CONFIG, 'HSWM-A-49662'],
    ] as const
    for (const [config, sourceId] of configs) {
      expect(config.idPattern?.test(sourceId)).toBe(true)
      expect(config.idPattern?.test('OTHER-A-1')).toBe(false)
    }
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
