/** Adversary round 2. LOCAL stack only; touches only `adversary2-sync-*` rows; no deletes. */
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { SourceEntry } from './registry'
import { syncSource, toIsoDate, toIsoTimestamp } from './sync'
import type { ScrapedDog, ShelterAdapter } from './types'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

vi.mock('./waves', () => ({ isApprovedSource: (key: string) => key.startsWith('adversary2-sync-wave') }))
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
let n = 0
const newKey = (tag: string) => `adversary2-sync-${tag}-${Date.now().toString(36)}${n++}`
function dog(source: string, id: string, over: Partial<ScrapedDog> = {}): ScrapedDog {
  return { source, sourceId: id, sourceUrl: `https://example.invalid/${id}`, name: `Dog ${id}`, breed: 'Mutt', mix: true, ageYears: 2, weightLbs: 30,
    sex: 'male', color: [], description: '', photoUrls: [], status: 'available', intakeDate: null, euthanasiaDate: null,
    scrapedAt: '2030-01-01T00:00:00.000Z', lastCheckedAt: '2030-01-01T00:00:00.000Z', ...over }
}
function entry(key: string, listDogs: () => Promise<ScrapedDog[]>, reportedTotal?: () => Promise<number | null>): SourceEntry {
  const adapter: ShelterAdapter = { source: key, shelterName: `Adv2 ${key}`, listDogs, ...(reportedTotal ? { reportedTotal } : {}) }
  return { key, platform: 'shelterluv', meta: { city: 'Testville', state: 'PA', websiteUrl: 'https://example.invalid' }, create: () => adapter }
}
const ids = (key: string, count: number, over: Partial<ScrapedDog> = {}) => Array.from({ length: count }, (_, i) => dog(key, `D${i}`, over))
const at = (m: number) => new Date(Date.UTC(2031, 0, 1, 0, m, 0))
const stubOf = async (key: string) => (await db.from('unclaimed_shelters').select('*').eq('source', key).single()).data!

describe('adv2', () => {
  it('A1: a source with > 1000 dog rows (hidden ones accumulate forever) breaks the existing-dogs read', async () => {
    const key = newKey('big')
    const all = ids(key, 1100)
    const s1 = await syncSource(entry(key, async () => all), db, at(0))
    const s2 = await syncSource(entry(key, async () => all), db, at(1))
    const { count } = await db.from('dogs').select('id', { count: 'exact', head: true }).eq('source', key)
    const { count: fresh } = await db.from('dogs').select('id', { count: 'exact', head: true }).eq('source', key).eq('last_checked_at', at(1).toISOString())
    log('A1 run1', JSON.stringify(s1)); log('A1 run2', JSON.stringify(s2)); log('A1 rows', count, 'rows refreshed by run 2', fresh)
    expect(s2.reasons.join()).not.toMatch(/skipped/)
    expect(fresh).toBe(1100)
  }, 120_000)

  it('A2: every row fails to insert -> run is ok and the source is PUBLISHED with zero dogs', async () => {
    const key = newKey('wave-allbad')
    const bad = ids(key, 6, { sex: 'N/A' as never })
    const s = await syncSource(entry(key, async () => bad, async () => 6), db, at(0))
    const stub = await stubOf(key)
    const { count } = await db.from('dogs').select('id', { count: 'exact', head: true }).eq('source', key)
    const { data: runs } = await db.from('sync_runs').select('status,error').eq('source', key)
    log('A2', JSON.stringify(s), 'stub', stub.source_status, stub.last_ok_at, 'dogs', count, 'runs', JSON.stringify(runs))
    expect(s.published).toBe(false)
    expect(stub.source_status).toBe('pending_approval')
  })

  it('A3: all dogs fail to UPDATE on a later run (reported ok, last_ok_at advances, nothing refreshed)', async () => {
    const key = newKey('upd')
    await syncSource(entry(key, async () => ids(key, 6)), db, at(0))
    const s = await syncSource(entry(key, async () => ids(key, 6, { sex: 'N/A' as never })), db, at(1))
    const st = await stubOf(key)
    log('A3', JSON.stringify(s), 'last_ok_at', st.last_ok_at)
    expect(s.outcome).not.toBe('ok')
  })

  it('A4: dates', () => {
    const cases = ['2026-02-29', '02/29/2026', 'Feb 30 2026', '2026-2-30', '2026-02-30', '1700000000000', '202612081', '20261208', '2026-12-08T23:30:00-05:00',
      '2026-12-08 10:00', '12/08/2026', '1899-12-31', '2101-01-01', '9999-12-31', '2024-02-29', '1900-02-29', '2026-12-08T25:00:00Z', 'December 8, 2026', '8 Dec 2026', '2026-13-01', '99999999999', '12345678']
    for (const c of cases) log('A4', JSON.stringify(c), '=>', toIsoDate(c), toIsoTimestamp(c))
  })

  it('A5: two concurrent first runs of one new source', async () => {
    const key = newKey('conc')
    const e = entry(key, async () => ids(key, 5))
    const r = await Promise.allSettled([syncSource(e, db, at(0)), syncSource(e, db, at(0))])
    log('A5', JSON.stringify(r.map((x) => x.status === 'fulfilled' ? x.value : String(x.reason))))
    const { data: runs } = await db.from('sync_runs').select('status').eq('source', key)
    log('A5 runs', JSON.stringify(runs))
  })

  it('A6: statuses other than adopted/available are overwritten to available', async () => {
    const key = newKey('stat')
    await syncSource(entry(key, async () => ids(key, 4)), db, at(0))
    const stub = await stubOf(key)
    await db.from('dogs').update({ status: 'deceased' }).eq('unclaimed_shelter_id', stub.id).eq('source_id', 'D0')
    await syncSource(entry(key, async () => ids(key, 4)), db, at(1))
    const { data } = await db.from('dogs').select('status').eq('source', key).eq('source_id', 'D0').single()
    log('A6 status after resync', data!.status)
  })
})
