/**
 * Adversary tests for syncSource against the LOCAL stack. Run:
 *   node --env-file=.env.local node_modules/vitest/vitest.mjs run src/lib/scraping/sync-adversary.dbtest.ts (npm run test:db)
 * Only touches rows whose source starts with `adv-sync-`. No deletes.
 */
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { SourceEntry } from './registry'
import { syncSource, toIsoDate, toIsoTimestamp } from './sync'
import { AdapterBlockedError, type ScrapedDog, type ShelterAdapter } from './types'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

// Pretend only keys starting with adv-sync-wave are on an approved wave (the real waves.ts lists real shelters, which
// we must not touch). Everything else in the test uses the real isApprovedSource logic shape.
vi.mock('./waves', () => ({ isApprovedSource: (key: string) => key.startsWith('adv-sync-wave') }))

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('adv tests only run against the local stack')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')

let n = 0
const newKey = (tag: string) => `adv-sync-${tag}-${Date.now().toString(36)}${n++}`

function dog(source: string, id: string, over: Partial<ScrapedDog> = {}): ScrapedDog {
  return {
    source, sourceId: id, sourceUrl: `https://example.invalid/${id}`, name: `Dog ${id}`, breed: 'Mutt', mix: true,
    ageYears: 2, weightLbs: 30, sex: 'male', color: [], description: '', photoUrls: [], status: 'available',
    intakeDate: null, euthanasiaDate: null, scrapedAt: '2030-01-01T00:00:00.000Z', lastCheckedAt: '2030-01-01T00:00:00.000Z', ...over,
  }
}
function entry(key: string, listDogs: () => Promise<ScrapedDog[]>, reportedTotal?: () => Promise<number | null>): SourceEntry {
  const adapter: ShelterAdapter = { source: key, shelterName: `Adv ${key}`, listDogs, ...(reportedTotal ? { reportedTotal } : {}) }
  return { key, platform: 'shelterluv', meta: { city: 'Testville', state: 'PA', websiteUrl: 'https://example.invalid' }, create: () => adapter }
}
const ids = (key: string, count: number, over: Partial<ScrapedDog> = {}) => Array.from({ length: count }, (_, i) => dog(key, `D${i}`, over))
async function stubOf(key: string) {
  const { data } = await db.from('unclaimed_shelters').select('*').eq('source', key).single()
  return data!
}
async function dogsOf(key: string) {
  const { data } = await db.from('dogs').select('source_id, hidden_at, status, photo_url, intake_date, last_checked_at').eq('source', key)
  return data ?? []
}
async function runsOf(key: string) {
  const { data } = await db.from('sync_runs').select('*').eq('source', key).order('started_at')
  return data ?? []
}
const at = (minutes: number) => new Date(Date.UTC(2030, 0, 1, 0, minutes, 0))

describe('adv: attacks that must HOLD', () => {
  it('not in waves -> never published, even with verified count', async () => {
    const key = newKey('nowave')
    const s = await syncSource(entry(key, async () => ids(key, 5), async () => 5), db, at(0))
    expect(s.outcome).toBe('ok')
    expect(s.published).toBe(false)
    expect((await stubOf(key)).source_status).toBe('pending_approval')
  })
  it('in waves but reportedTotal null -> stays pending', async () => {
    const key = newKey('wave')
    const s = await syncSource(entry(key, async () => ids(key, 5), async () => null), db, at(0))
    expect(s.published).toBe(false)
    expect((await stubOf(key)).source_status).toBe('pending_approval')
  })
  it('in waves + matching total -> approved', async () => {
    const key = newKey('wave')
    const s = await syncSource(entry(key, async () => ids(key, 5), async () => 5), db, at(0))
    expect(s.published).toBe(true)
    expect((await stubOf(key)).source_status).toBe('approved')
  })
  it('first miss keeps visible, second hides, reappearing unhides', async () => {
    const key = newKey('miss')
    const all = ids(key, 6)
    await syncSource(entry(key, async () => all), db, at(0))
    await syncSource(entry(key, async () => all.slice(1)), db, at(1)) // D0 first miss
    expect((await dogsOf(key)).find((d) => d.source_id === 'D0')!.hidden_at).toBeNull()
    await syncSource(entry(key, async () => all.slice(1)), db, at(2)) // second miss
    expect((await dogsOf(key)).find((d) => d.source_id === 'D0')!.hidden_at).not.toBeNull()
    await syncSource(entry(key, async () => all), db, at(3))
    expect((await dogsOf(key)).find((d) => d.source_id === 'D0')!.hidden_at).toBeNull()
  })
  it('blocked / thrown / empty / count-mismatch change nothing and are recorded', async () => {
    const key = newKey('fail')
    const all = ids(key, 6)
    await syncSource(entry(key, async () => all), db, at(0))
    const blocked = await syncSource(entry(key, async () => { throw new AdapterBlockedError(key, 'http-403', 'nope') }), db, at(1))
    const thrown = await syncSource(entry(key, async () => { throw new Error('boom') }), db, at(2))
    const empty = await syncSource(entry(key, async () => []), db, at(3))
    const mismatch = await syncSource(entry(key, async () => all, async () => 99), db, at(4))
    expect([blocked.outcome, thrown.outcome, empty.outcome, mismatch.outcome]).toEqual(['blocked', 'failed', 'failed', 'failed'])
    expect((await dogsOf(key)).every((d) => d.hidden_at === null)).toBe(true)
    const runs = await runsOf(key)
    expect(runs.some((r) => r.status === 'running')).toBe(false)
  })
  it('mass-hide guard: 5 of 10 second-missing dogs -> nobody hidden', async () => {
    const key = newKey('mass')
    const all = ids(key, 10)
    await syncSource(entry(key, async () => all), db, at(0))
    await syncSource(entry(key, async () => all.slice(5)), db, at(1))
    const s = await syncSource(entry(key, async () => all.slice(5)), db, at(2))
    expect(s.hidden).toBe(0)
    expect((await dogsOf(key)).filter((d) => d.hidden_at !== null)).toHaveLength(0)
  })
  it('paused / opted_out stubs are skipped before any scrape', async () => {
    const key = newKey('paused')
    await syncSource(entry(key, async () => ids(key, 3)), db, at(0))
    await db.from('unclaimed_shelters').update({ source_status: 'paused' }).eq('source', key)
    let scraped = false
    const s = await syncSource(entry(key, async () => { scraped = true; return ids(key, 3) }), db, at(1))
    expect(s.outcome).toBe('skipped')
    expect(scraped).toBe(false)
  })
  it('two concurrent runs of a new source: no duplicate dogs, no run left running', async () => {
    const key = newKey('conc')
    const mk = () => entry(key, async () => ids(key, 8))
    const results = await Promise.allSettled([syncSource(mk(), db, at(0)), syncSource(mk(), db, at(0))])
    log('ADV concurrent', results.map((r) => (r.status === 'fulfilled' ? `${r.value.outcome}:${r.value.reasons.join('|')}` : `REJECTED ${String(r.reason)}`)))
    expect(await dogsOf(key)).toHaveLength(8)
    const runs = await runsOf(key)
    log('ADV concurrent runs', runs.map((r) => r.status))
    expect(runs.some((r) => r.status === 'running')).toBe(false)
  })
  it('hostile source ids with traversal stay one dog each', async () => {
    const key = newKey('trav')
    const s = await syncSource(entry(key, async () => [dog(key, '../../etc/x'), dog(key, 'a/b'), dog(key, 'a_b')]), db, at(0))
    expect(s.outcome).toBe('ok')
    expect(await dogsOf(key)).toHaveLength(3)
  })
})

describe('adv: FINDINGS', () => {
  // F1: gate runs outside any try/catch; a malformed dog (breed null) throws and the sync_runs row stays 'running'.
  it('F1: a thrown error after the run row is created leaves it "running" forever', async () => {
    const key = newKey('stuck')
    const bad = { ...dog(key, 'X1'), breed: null } as unknown as ScrapedDog
    const outcome = await syncSource(entry(key, async () => [bad, ...ids(key, 3)]), db, at(0)).then(
      (s) => `resolved:${s.outcome}`,
      (e) => `REJECTED:${String(e)}`,
    )
    const runs = await runsOf(key)
    log('ADV F1 outcome', outcome, 'run statuses', runs.map((r) => `${r.status}/finished=${r.finished_at}`))
    expect(runs.some((r) => r.status === 'running')).toBe(false)
  })

  // F2: stub status read once at the start; a pause that lands mid-run is overwritten by the auto-publish.
  it('F2: a stub paused during the run is published (approved) anyway', async () => {
    const key = newKey('wave-pause')
    const s = await syncSource(
      entry(key, async () => {
        await db.from('unclaimed_shelters').update({ source_status: 'paused' }).eq('source', key)
        return ids(key, 5)
      }, async () => 5),
      db, at(0),
    ).catch((e) => e)
    // first call has no stub yet when listDogs runs? the stub is created BEFORE listDogs, so the update above hits it.
    const stub = await stubOf(key)
    log('ADV F2 summary', JSON.stringify(s), 'stub status after', stub.source_status, stub.approved_by)
    expect(stub.source_status).toBe('paused')
  })

  // F3: a stub opted out during the run still gets its existing dogs updated/unhidden, and `published: true` is
  // reported although the database refused the status change.
  it('F3: opted-out mid-run: dogs still written, summary claims published', async () => {
    const key = newKey('wave-optout')
    await syncSource(entry(key, async () => ids(key, 5)), db, at(0)) // stub pending, 5 dogs
    const s = await syncSource(
      entry(key, async () => {
        await db.from('unclaimed_shelters').update({ source_status: 'opted_out', opted_out_at: at(1).toISOString(), opt_out_note: 'adv' }).eq('source', key)
        return ids(key, 5, { name: 'RENAMED AFTER OPT-OUT' })
      }, async () => 5),
      db, at(1),
    )
    const stub = await stubOf(key)
    const { data: rows } = await db.from('dogs').select('name').eq('source', key)
    log('ADV F3 summary', JSON.stringify(s), 'stub status', stub.source_status, 'names', [...new Set((rows ?? []).map((r) => r.name))])
    expect(s.published).toBe(false)
    expect((rows ?? []).every((r) => r.name !== 'RENAMED AFTER OPT-OUT')).toBe(true)
  })

  // F4: dates
  it('F4: date conversion edge cases', async () => {
    const cases = ['20261208', '123456789012', '12345-06-01', '+275760-09-13', '2026-02-30', '0000-01-01', '99999999999', '-000001-01-01', '1e12']
    const out: Record<string, unknown> = {}
    for (const c of cases) {
      try { out[c] = [toIsoDate(c), toIsoTimestamp(c)] } catch (e) { out[c] = `THROWS ${String(e)}` }
    }
    log('ADV F4 dates', JSON.stringify(out))
  })
  it('F4b: one dog with an odd date breaks the whole apply step', async () => {
    const key = newKey('baddate')
    const all = ids(key, 5)
    all[2] = dog(key, 'D2', { intakeDate: '+275760-09-13' })
    const s = await syncSource(entry(key, async () => all), db, at(0)).catch((e) => ({ outcome: 'REJECTED', reasons: [String(e)] }))
    log('ADV F4b', JSON.stringify(s), 'dogs written', (await dogsOf(key)).length)
    expect((s as { outcome: string }).outcome).toBe('ok')
  })
  it('F4c: a far-future-year date string', async () => {
    const key = newKey('baddate2')
    const all = ids(key, 5)
    all[2] = dog(key, 'D2', { intakeDate: '12345-06-01' })
    const s = await syncSource(entry(key, async () => all), db, at(0)).catch((e) => ({ outcome: 'REJECTED', reasons: [String(e)] }))
    log('ADV F4c', JSON.stringify(s), 'dogs written', (await dogsOf(key)).length)
  })
})
