import { describe, expect, it } from 'vitest'
import { normalizeScrapedDog } from '../normalize'
import { ACCT_CONFIG, createAcctAdapter } from './acct'
import {
  availableAnimalsApi,
  createShelterluvAdapter,
  isDogRow,
  mapShelterluvAnimal,
  parseShelterluvDetailHtml,
  parseShelterluvListHtml,
  type ShelterluvConfig,
} from './shelterluv'

// A made-up second shelter: proves the adapter is config-driven. No network.
const OTHER: ShelterluvConfig = {
  source: 'acct-shelterluv', // source name is just a label here
  shelterName: 'Example Rescue',
  shelterId: 99999,
}

const row = {
  uniqueId: 'EXMP-A-42',
  name: 'Biscuit',
  species: 'Dog',
  sex: 'Male',
  breed: 'Beagle',
  photos: [],
}

describe('availableAnimalsApi', () => {
  it('builds the per-shelter endpoint (ACCT unchanged)', () => {
    expect(availableAnimalsApi(13458)).toBe('/api/v3/available-animals/13458')
    expect(availableAnimalsApi(99999)).toBe('/api/v3/available-animals/99999')
  })
})

describe('mapShelterluvAnimal (config-driven)', () => {
  it('requires an explicit Dog species in list rows and counts', () => {
    expect(mapShelterluvAnimal(OTHER, { ...row, species: undefined })).toBeNull()
    expect(isDogRow({ ...row, species: undefined })).toBe(false)
    expect(mapShelterluvAnimal(OTHER, row)).not.toBeNull()
    expect(isDogRow(row)).toBe(true)
    expect(mapShelterluvAnimal(OTHER, { ...row, species: 'Cat' })).toBeNull()
    expect(isDogRow({ ...row, species: 'Cat' })).toBe(false)
  })

  it('accepts another shelter\'s ids under the default pattern and stamps its source', () => {
    const dog = mapShelterluvAnimal({ ...OTHER, source: 'pspca-petango' }, row)
    expect(dog).toMatchObject({
      source: 'pspca-petango',
      sourceId: 'EXMP-A-42',
      sourceUrl: 'https://www.shelterluv.com/embed/animal/EXMP-A-42',
      name: 'Biscuit',
    })
  })

  it('a strict idPattern rejects foreign ids (ACCT keeps its guard)', () => {
    expect(mapShelterluvAnimal(ACCT_CONFIG, row)).toBeNull()
    expect(mapShelterluvAnimal(ACCT_CONFIG, { ...row, uniqueId: 'ACCT-A-1' })).not.toBeNull()
  })

  it('sets lastCheckedAt equal to the scrapedAt it is given', () => {
    const at = '2026-12-08T10:00:00.000Z'
    const dog = mapShelterluvAnimal(OTHER, row, at)
    expect(dog?.scrapedAt).toBe(at)
    expect(dog?.lastCheckedAt).toBe(at)
  })
})

describe('parseShelterluvListHtml (config-driven)', () => {
  const html = `
    <a href="/embed/animal/EXMP-A-1"><img src="https://x/1.jpg" alt="One"></a>
    <a href="/embed/animal/ACCT-A-2"><img src="https://x/2.jpg" alt="Two"></a>
    <a href="/embed/animal/EXMP-A-1"><img src="https://x/1.jpg" alt="One"></a>`

  it('default pattern takes any shelter prefix, deduped', () => {
    expect(parseShelterluvListHtml(OTHER, html).map((e) => e.sourceId)).toEqual([
      'EXMP-A-1',
      'ACCT-A-2',
    ])
  })

  it('a strict pattern keeps only its own shelter', () => {
    const strict = { ...OTHER, idPattern: /^EXMP-A-\d+$/ }
    expect(parseShelterluvListHtml(strict, html).map((e) => e.sourceId)).toEqual(['EXMP-A-1'])
  })
})

describe('parseShelterluvDetailHtml (config-driven)', () => {
  it('returns null for an id outside the shelter pattern', () => {
    const html = '<title>Rex is available</title><div>ANIMAL ID</div><div>OTHR-A-5</div>'
    expect(parseShelterluvDetailHtml({ ...OTHER, idPattern: /^EXMP-A-\d+$/ }, html, 'u')).toBeNull()
    expect(parseShelterluvDetailHtml(OTHER, html, 'u')?.sourceId).toBe('OTHR-A-5')
  })
})

describe('createShelterluvAdapter', () => {
  it('carries source and shelter name from config and exposes reportedTotal', () => {
    const adapter = createShelterluvAdapter(OTHER)
    expect(adapter.source).toBe('acct-shelterluv')
    expect(adapter.shelterName).toBe('Example Rescue')
    expect(typeof adapter.reportedTotal).toBe('function')
  })

  it('createAcctAdapter keeps the acct-shelterluv source and ACCT name', () => {
    const adapter = createAcctAdapter()
    expect(adapter.source).toBe('acct-shelterluv')
    expect(adapter.shelterName).toBe('ACCT Philly')
  })
})

describe('lastCheckedAt in normalizeScrapedDog', () => {
  const base = { source: 's', sourceId: '1', sourceUrl: 'u', name: 'Rex' }

  it('defaults to scrapedAt', () => {
    const dog = normalizeScrapedDog({ ...base, scrapedAt: '2026-01-01T00:00:00.000Z' })
    expect(dog?.lastCheckedAt).toBe('2026-01-01T00:00:00.000Z')
  })

  it('defaults to the generated scrapedAt when neither is given', () => {
    const dog = normalizeScrapedDog(base)
    expect(dog?.lastCheckedAt).toBe(dog?.scrapedAt)
    expect(Number.isNaN(Date.parse(dog?.lastCheckedAt ?? ''))).toBe(false)
  })

  it('honours an explicit lastCheckedAt', () => {
    const dog = normalizeScrapedDog({
      ...base,
      scrapedAt: '2026-01-01T00:00:00.000Z',
      lastCheckedAt: '2026-02-02T00:00:00.000Z',
    })
    expect(dog?.lastCheckedAt).toBe('2026-02-02T00:00:00.000Z')
  })
})
