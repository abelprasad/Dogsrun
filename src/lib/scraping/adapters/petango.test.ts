import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateRun } from '../gate'
import { planChanges } from '../plan'
import { AdapterBlockedError } from '../types'
import {
  createPetangoAdapter,
  mapPetangoDog,
  PETANGO_MAX_RESPONSE_BYTES,
  parsePetangoCountXml,
  parsePetangoDetailHtml,
  parsePetangoListHtml,
  petangoAuthkeyEnv,
  petangoCountUrl,
  petangoDetailUrl,
  splitPetangoBreed,
} from './petango'
import { PETANGO_SOURCES } from './petango-sources'

// Fixtures are real BARCS pages fetched 2026-12-08, trimmed to 4 list rows, authkey replaced with REDACTED.
const LIST = readFileSync(join(__dirname, '__fixtures__/petango-list.html'), 'utf8')
const DETAIL = readFileSync(join(__dirname, '__fixtures__/petango-detail.html'), 'utf8')
const COUNT = readFileSync(join(__dirname, '__fixtures__/petango-count.xml'), 'utf8')
const CONFIG = { source: 'barcs-petango', shelterName: 'BARCS' }
const res = (body: string, status = 200) => async () => new Response(body, { status })

describe('parsePetangoListHtml', () => {
  const entries = parsePetangoListHtml(LIST)
  it('reads every row', () => {
    expect(entries.map((e) => e.sourceId)).toEqual(['48236131', '48594336', '62192848', '62196399'])
    expect(entries[0]).toMatchObject({
      name: 'Calhan (Poe)',
      species: 'Dog',
      sex: 'Male/Neutered',
      age: '8 years 4 months',
    })
  })
  it('drops the Petango no-photo placeholder', () => {
    expect(entries[0].photoUrl).toMatch(/^https:\/\/g\.petango\.com\/photos\//)
    expect(entries[2].photoUrl).toBeNull()
  })
  it('keeps an empty age empty', () => {
    expect(entries[3].age).toBe('')
  })
  it('never carries the authkey into parsed data', () => {
    expect(JSON.stringify(entries)).not.toMatch(/authkey/i)
  })
})

describe('splitPetangoBreed', () => {
  it('size-group primary + Mix is a plain mixed breed', () => {
    expect(splitPetangoBreed('Mixed Breed, Large (over 44 lbs fully grown)/Mix')).toEqual({
      breed: 'Mixed Breed',
      mix: true,
    })
  })
  it('size-group primary + real secondary uses the secondary', () => {
    expect(splitPetangoBreed('Mixed Breed, Large (over 44 lbs fully grown)/Terrier, Pit Bull')).toEqual({
      breed: 'Terrier, Pit Bull',
      mix: true,
    })
  })
  it('purebred stays a single breed', () => {
    expect(splitPetangoBreed('Labrador Retriever')).toEqual({ breed: 'Labrador Retriever', mix: false })
    expect(splitPetangoBreed('Beagle/Beagle')).toEqual({ breed: 'Beagle', mix: false })
    expect(splitPetangoBreed('Beagle/Mix')).toEqual({ breed: 'Beagle', mix: true })
  })
})

describe('parsePetangoDetailHtml + mapPetangoDog', () => {
  const detail = parsePetangoDetailHtml(DETAIL)
  it('reads the detail table, photos and description', () => {
    expect(detail).toMatchObject({
      sourceId: '48236131',
      color: 'Black/White',
      size: 'XL',
      age: '8 years 4 months 22 days',
      intakeDate: '2026-08-17',
    })
    expect(detail?.photoUrls).toHaveLength(3)
    expect(detail?.description).toMatch(/^Meet Calhan \(Poe\), an 8-year-old/)
    expect(detail?.description).not.toMatch(/<br/)
  })
  it('rejects a page with no animal id or a non-dog', () => {
    expect(parsePetangoDetailHtml('<html><body>gone</body></html>')).toBeNull()
    expect(parsePetangoDetailHtml(DETAIL.replace('>Dog<', '>Cat<'))).toBeNull()
  })
  it('maps list + detail into a ScrapedDog with a keyless sourceUrl', () => {
    const dog = mapPetangoDog(CONFIG, parsePetangoListHtml(LIST)[0], detail)
    expect(dog).toMatchObject({
      source: 'barcs-petango',
      sourceId: '48236131',
      sourceUrl: petangoDetailUrl('48236131'),
      name: 'Calhan (Poe)',
      breed: 'Terrier, Pit Bull',
      mix: true,
      sex: 'male',
      color: ['Black/White'],
      status: 'available',
      intakeDate: '2026-08-17',
    })
    expect(dog?.ageYears).toBeCloseTo(8.39, 1)
    expect(dog?.photoUrls).toHaveLength(3)
  })
  it('does not map a list row without a species field as a dog', () => {
    const entry = { ...parsePetangoListHtml(LIST)[0], species: '' }
    expect(mapPetangoDog(CONFIG, entry, detail)).toBeNull()
  })
  it('list-only dog: list photo, null age when blank', () => {
    const entries = parsePetangoListHtml(LIST)
    expect(mapPetangoDog(CONFIG, entries[3], null)?.ageYears).toBeNull()
    expect(mapPetangoDog(CONFIG, entries[2], null)?.photoUrls).toEqual([])
    expect(mapPetangoDog(CONFIG, entries[1], null)?.photoUrls).toHaveLength(1)
  })
})

describe('createPetangoAdapter', () => {
  it('gets an independent XML total and verifies matching mapped dogs', async () => {
    const urls: string[] = []
    let userAgent: string | null = null
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input)
      urls.push(url)
      return new Response(url.includes('wsAdoption.asmx') ? COUNT : LIST)
    }) as typeof fetch
    const adapter = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      maxDetailFetches: 0,
      politeDelayMs: 1000,
      fetchFn: async (input, init) => {
        userAgent = new Headers(init?.headers).get('user-agent')
        return fetchFn(input, init)
      },
    })
    const dogs = await adapter.listDogs()
    expect(dogs).toHaveLength(4)
    expect(JSON.stringify(dogs)).not.toContain('SECRETKEY')
    const reported = await adapter.reportedTotal?.()
    expect(reported).toBe(4)
    expect(urls).toHaveLength(2)
    expect(urls[1]).toBe(petangoCountUrl('SECRETKEY'))
    expect(userAgent).toBe('DOGSRUN-scraper/0.1 (+https://dogsrun.org)')
    expect(evaluateRun({ scraped: dogs, reportedTotal: reported ?? null, previousLiveCount: 0 })).toMatchObject({
      ok: true,
      countVerified: true,
    })
  })
  it('makes a count mismatch fail the existing gate', async () => {
    const mapped = parsePetangoListHtml(LIST)
      .slice(0, 3)
      .map((entry) => mapPetangoDog(CONFIG, entry, null))
      .filter((dog) => dog !== null)
    const reported = parsePetangoCountXml(COUNT)
    const gate = evaluateRun({ scraped: mapped, reportedTotal: reported, previousLiveCount: 0 })
    expect(gate.ok).toBe(false)
    expect(gate.countVerified).toBe(false)
    expect(gate.reasons.join(' ')).toMatch(/count check failed/)
  })
  it.each([
    ['malformed XML', '<ArrayOfXmlNode><XmlNode><adoptableSearch><ID>12</ID><Species>Dog</XmlNode></ArrayOfXmlNode>'],
    ['empty result', '<ArrayOfXmlNode></ArrayOfXmlNode>'],
    ['changed root', '<Animals><XmlNode><adoptableSearch><ID>12</ID><Species>Dog</Species></adoptableSearch></XmlNode></Animals>'],
    ['missing record fields', '<ArrayOfXmlNode><XmlNode><adoptableSearch><ID>12</ID></adoptableSearch></XmlNode></ArrayOfXmlNode>'],
  ])('returns no total for %s', (_label, xml) => {
    expect(parsePetangoCountXml(xml)).toBeNull()
  })
  it.each([
    [429, ''],
    [200, '<html>please solve the CAPTCHA</html>'],
  ])('stops the run on a count block (HTTP %i)', async (status, body) => {
    const blocked = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res(body, status),
    })
    await expect(blocked.reportedTotal?.()).rejects.toBeInstanceOf(AdapterBlockedError)
  })
  it.each([
    ['empty response', ''],
    ['malformed XML', '<ArrayOfXmlNode><XmlNode><adoptableSearch><ID>12</ID><Species>Dog</XmlNode></ArrayOfXmlNode>'],
    ['changed root', '<Animals><XmlNode><adoptableSearch><ID>12</ID><Species>Dog</Species></adoptableSearch></XmlNode></Animals>'],
    ['HTTP 200 HTML error page', '<html><body>Application error</body></html>'],
    ['DTD/entity response', '<!DOCTYPE ArrayOfXmlNode [<!ENTITY animal "Dog">]><ArrayOfXmlNode><XmlNode><adoptableSearch><ID>12</ID><Species>&animal;</Species></adoptableSearch></XmlNode></ArrayOfXmlNode>'],
  ])('fails before a hide can be planned for %s', async (_label, body) => {
    const adapter = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res(body),
    })
    const scraped = parsePetangoListHtml(LIST)
      .map((entry) => mapPetangoDog(CONFIG, entry, null))
      .filter((dog) => dog !== null)
    const existing = [{
      id: 'existing-dog',
      source_id: 'missing-from-current-list',
      last_checked_at: '2030-01-01T00:00:00.000Z',
      hidden_at: null,
      status: 'available',
    }]
    let planned: ReturnType<typeof planChanges> | undefined
    const runThroughAdapterContract = async () => {
      const reported = await adapter.reportedTotal?.()
      if (reported === undefined) throw new Error('Petango must supply a count')
      planned = planChanges({ existing, scraped, previousOkAt: '2031-01-01T00:00:00.000Z', now: new Date('2031-01-02T00:00:00.000Z') })
      return planned
    }

    await expect(runThroughAdapterContract()).rejects.toBeInstanceOf(AdapterBlockedError)
    expect(planned).toBeUndefined()
    expect(existing[0].hidden_at).toBeNull()
  })
  it('fails when the independent count request is unavailable', async () => {
    const unavailable = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res('<html>temporarily unavailable</html>', 503),
    })
    await expect(unavailable.reportedTotal?.()).rejects.toBeInstanceOf(AdapterBlockedError)

    const fetchFn = (async () => {
      throw new Error('network unavailable')
    }) as unknown as typeof fetch
    const network = createPetangoAdapter(CONFIG, { authkey: 'SECRETKEY', fetchFn })
    await expect(network.reportedTotal?.()).rejects.toBeInstanceOf(AdapterBlockedError)
  })
  it('rejects a valid XML response larger than the byte cap on every Petango endpoint', async () => {
    const prefix = COUNT.trimEnd()
    const bytes = new TextEncoder().encode(prefix).byteLength
    const oversizedBody = `${prefix}${' '.repeat(PETANGO_MAX_RESPONSE_BYTES - bytes + 1)}`
    expect(new TextEncoder().encode(oversizedBody).byteLength).toBeGreaterThan(PETANGO_MAX_RESPONSE_BYTES)

    const count = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res(oversizedBody),
    })
    await expect(count.reportedTotal?.()).rejects.toMatchObject({ reason: 'site-changed' })

    const list = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res(oversizedBody),
    })
    await expect(list.listDogs()).rejects.toMatchObject({ reason: 'site-changed' })

    let request = 0
    const detail = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      maxDetailFetches: 1,
      politeDelayMs: 1000,
      fetchFn: (async () => new Response(++request === 1 ? LIST : oversizedBody)) as typeof fetch,
    })
    await expect(detail.listDogs()).rejects.toMatchObject({ reason: 'site-changed' })
  })
  it('stops the run on a blocked count endpoint', async () => {
    const blocked = createPetangoAdapter(CONFIG, {
      authkey: 'SECRETKEY',
      politeDelayMs: 1000,
      fetchFn: res('forbidden', 403),
    })
    await expect(blocked.reportedTotal?.()).rejects.toMatchObject({
      name: 'AdapterBlockedError',
      reason: 'http-403',
    })
  })
  it('enriches from the keyless detail page', async () => {
    const urls: string[] = []
    const fetchFn = (async (url: string) => {
      urls.push(url)
      return new Response(url.includes('Details') ? DETAIL : LIST)
    }) as unknown as typeof fetch
    const adapter = createPetangoAdapter(CONFIG, { authkey: 'SECRETKEY', maxDetailFetches: 1, fetchFn })
    const dogs = await adapter.listDogs()
    expect(urls).toHaveLength(2)
    expect(urls[1]).toBe(petangoDetailUrl('48236131'))
    expect(dogs[0].description).toMatch(/^Meet Calhan/)
    expect(dogs[1].description).toBe('')
  })
  it.each([
    [403, '<html>forbidden</html>', 'http-403'],
    [429, '', 'http-429'],
    [200, '<html><body>Just a moment... Cloudflare Ray ID</body></html>', 'bot-challenge'],
    [200, '<html><body>please solve the captcha</body></html>', 'captcha'],
    [200, '<html><body><ul></ul></body></html>', 'zero-dogs'],
  ])('HTTP %i -> AdapterBlockedError %s, authkey never in the message', async (status, body, reason) => {
    const adapter = createPetangoAdapter(CONFIG, { authkey: 'SECRETKEY', fetchFn: res(body, status) })
    const err = await adapter.listDogs().catch((e) => e)
    expect(err).toBeInstanceOf(AdapterBlockedError)
    expect(err.reason).toBe(reason)
    expect(err.message).not.toContain('SECRETKEY')
  })
  it('a thrown network error is a blocked run without the key', async () => {
    const fetchFn = (async () => {
      throw new Error('boom https://x?authkey=SECRETKEY')
    }) as unknown as typeof fetch
    const err = await createPetangoAdapter(CONFIG, { authkey: 'SECRETKEY', fetchFn }).listDogs().catch((e) => e)
    expect(err).toBeInstanceOf(AdapterBlockedError)
    expect(err.reason).toBe('network')
    expect(err.message).not.toContain('SECRETKEY')
  })
  it('fails clearly without a key', async () => {
    delete process.env.PETANGO_AUTHKEY_BARCS_PETANGO
    await expect(createPetangoAdapter(CONFIG, { fetchFn: res(LIST) }).listDogs()).rejects.toThrow(
      'PETANGO_AUTHKEY_BARCS_PETANGO',
    )
  })
})

describe('PETANGO_SOURCES', () => {
  it('has each shelter with meta and an env name per key', () => {
    expect(PETANGO_SOURCES.map((s) => s.key)).toEqual([
      'barcs-petango',
      'awanj-petango',
      'luzerne-petango',
      'aacspca-petango',
      'fairfaxcounty-petango',
      'bentoncounty-petango',
      'pawmetto-petango',
      'rochester-petango',
    ])
    for (const s of PETANGO_SOURCES) {
      expect(s.platform).toBe('petango')
      expect(s.meta.state).toMatch(/^[A-Z]{2}$/)
      expect(s.create().source).toBe(s.key)
      expect(petangoAuthkeyEnv(s.key)).toBe(`PETANGO_AUTHKEY_${s.key.toUpperCase().replace(/-/g, '_')}`)
    }
    expect(petangoAuthkeyEnv('awanj-petango')).toBe('PETANGO_AUTHKEY_AWANJ_PETANGO')
  })
})
