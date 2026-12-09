/** Adversary round 2: consequence of the 1000-row read cap. LOCAL only, adversary2-sync-* rows only, no deletes. */
import { createClient } from '@supabase/supabase-js'
import { expect, it } from 'vitest'
import { syncSource } from './sync'
import type { ScrapedDog, ShelterAdapter } from './types'
import type { SourceEntry } from './registry'
const log = (...parts: unknown[]) => process.stdout.write(`${parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' ')}
`)

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
const key = `adversary2-sync-stale-${Date.now().toString(36)}`
const dog = (id: string): ScrapedDog => ({ source: key, sourceId: id, sourceUrl: 'https://example.invalid/x', name: id, breed: 'Mutt', mix: true, ageYears: 2,
  weightLbs: 30, sex: 'male', color: [], description: '', photoUrls: [], status: 'available', intakeDate: null, euthanasiaDate: null,
  scrapedAt: '2031-01-01T00:00:00.000Z', lastCheckedAt: '2031-01-01T00:00:00.000Z' })
const mk = (list: () => ScrapedDog[]): SourceEntry => {
  const adapter: ShelterAdapter = { source: key, shelterName: 'Adv2 stale', listDogs: async () => list() }
  return { key, platform: 'shelterluv', meta: { city: 'T', state: 'PA', websiteUrl: 'https://example.invalid' }, create: () => adapter }
}
const at = (m: number) => new Date(Date.UTC(2032, 0, 1, 0, m, 0))
it('A7: live dogs beyond the first 1000 rows are never refreshed and never hidden after they leave the shelter', async () => {
  const all = Array.from({ length: 1100 }, (_, i) => dog(`D${i}`))
  await syncSource(mk(() => all), db, at(0))
  const kept = all.slice(0, 1000) // D1000..D1099 have left the shelter
  const rs = []
  for (const m of [1, 2, 3]) rs.push(await syncSource(mk(() => kept), db, at(m)))
  const { data } = await db.from('dogs').select('source_id, hidden_at, last_checked_at').eq('source', key).in('source_id', ['D1000', 'D1050', 'D1099'])
  log('A7 runs', JSON.stringify(rs.map((r) => ({ o: r.outcome, hidden: r.hidden, why: r.reasons.join().slice(0, 60) }))))
  log('A7 departed dogs', JSON.stringify(data))
  expect(data!.every((d) => d.hidden_at !== null)).toBe(true)
}, 240_000)

it('A8: no dog is left unrefreshed by a row cap (the paged read sees all 1100 dogs)', async () => {
  const k2 = `adversary2-sync-first-${Date.now().toString(36)}`
  const mk2 = (list: () => ScrapedDog[]): SourceEntry => {
    const adapter: ShelterAdapter = { source: k2, shelterName: 'Adv2 first', listDogs: async () => list() }
    return { key: k2, platform: 'shelterluv', meta: { city: 'T', state: 'PA', websiteUrl: 'https://example.invalid' }, create: () => adapter }
  }
  const all = Array.from({ length: 1100 }, (_, i) => ({ ...dog(`D${i}`), source: k2 }))
  for (const m of [0, 1, 2, 3]) await syncSource(mk2(() => all), db, at(10 + m))
  // The adversary's original A8 hunted for a dog the row cap left unrefreshed (and then checked it is hidden only on
  // a SECOND miss). With the paged read no such dog exists, so the property is asserted directly: after four runs
  // every one of the 1100 dogs was refreshed by the last run. (Adapted by the lead after the round-2 fix.)
  const { data: stale } = await db.from('dogs').select('source_id').eq('source', k2).lt('last_checked_at', at(13).toISOString()).limit(5)
  expect(stale ?? []).toEqual([])
}, 400_000)
