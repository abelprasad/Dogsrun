/**
 * Digest completeness and dashboard reads with two organizations of each type (npm run test:db, LOCAL stack only).
 */
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { isLocalUrl } from '../scraping/db-guard'

const sendEmail = vi.hoisted(() => vi.fn())
vi.mock('@/lib/resend', () => ({ sendEmail }))

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!isLocalUrl(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
const { getRescueAlerts, getShelterDogs } = await import('./portal')
const { deliverDigest, findDigestMatches } = await import('../digest')

const [shelterA, shelterB, rescueA, rescueB] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const orgIds = [shelterA, shelterB, rescueA, rescueB]
const bulk = Array.from({ length: 1100 }, () => randomUUID())
const [urgentDog, adoptedDog, hiddenDog, otherDog] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
const STATE = 'ZZ'
let criteriaA: string

async function ok(result: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await result
  if (error) throw new Error(error.message)
}

beforeAll(async () => {
  // Not is_test: public_dogs leaves test organizations out. Local database only, removed below.
  await ok(db.from('organizations').insert(orgIds.map((id, i) => ({
    id, name: `[TEST] portal ${i}`, type: i < 2 ? 'shelter' : 'rescue', email: `portal-${id}@dogsrun-test.local`,
    city: 'Testville', state: STATE, approval_status: 'approved', is_test: false,
  }))))
  const dog = (id: string, shelter_id: string, over: object = {}) => ({
    id, shelter_id, name: '[TEST] portal dog', state: STATE, status: 'available', hidden_at: null, ...over,
  })
  for (let i = 0; i < bulk.length; i += 500) {
    await ok(db.from('dogs').insert(bulk.slice(i, i + 500).map((id) => dog(id, shelterA))))
  }
  await ok(db.from('dogs').insert([
    dog(urgentDog, shelterA, { status: 'urgent' }),
    dog(adoptedDog, shelterA, { status: 'adopted' }),
    dog(hiddenDog, shelterA, { hidden_at: new Date().toISOString() }),
    dog(otherDog, shelterB),
  ]))
  const criteria = await db.from('rescue_criteria').insert({ rescue_id: rescueA, states_served: [STATE] }).select('id').single()
  if (criteria.error) throw new Error(criteria.error.message)
  criteriaA = criteria.data.id
  await ok(db.from('alerts').insert({ dog_id: otherDog, rescue_id: rescueB, status: 'responded' }))
}, 60_000)

afterAll(async () => {
  await ok(db.from('alerts').delete().in('rescue_id', [rescueA, rescueB]))
  await ok(db.from('organizations').delete().in('id', orgIds))
}, 60_000)

describe('digest and dashboards', () => {
  it('matches more than 1000 dogs, urgent first, and records every one of them', async () => {
    const criteria = { id: criteriaA, states_served: [STATE] }
    const { matches } = await findDigestMatches(rescueA, criteria)
    const ids = new Set(matches.map((m) => m.id))
    expect([...bulk, urgentDog, otherDog].every((id) => ids.has(id))).toBe(true)
    expect(ids.has(adoptedDog) || ids.has(hiddenDog)).toBe(false)
    expect(matches[0].status === 'urgent' || Boolean(matches[0].euthanasia_date)).toBe(true)

    sendEmail.mockResolvedValue({})
    await deliverDigest(rescueA, criteria, matches, 'portal@dogsrun-test.local', 'hi')
    const { count } = await db.from('alerts').select('id', { count: 'exact', head: true }).eq('rescue_id', rescueA).eq('status', 'sent')
    expect(count).toBe(matches.length)
  }, 120_000)

  it('gives a rescue only its own alerts, with urgent dogs and shelter names', async () => {
    const mine = await getRescueAlerts(rescueA)
    expect(mine.length).toBeGreaterThan(1100)
    expect(mine.every((a) => a.rescue_id === rescueA)).toBe(true)
    expect(mine.find((a) => a.dog_id === urgentDog)?.dogs).toMatchObject({ status: 'urgent', organizations: { name: '[TEST] portal 0' } })
    expect((await getRescueAlerts(rescueB)).map((a) => a.dog_id)).toEqual([otherDog])
  }, 60_000)

  it('drops hidden dogs, and unanswered matches for dogs no longer listed', async () => {
    await ok(db.from('alerts').upsert(
      [adoptedDog, hiddenDog].map((dog_id) => ({ dog_id, rescue_id: rescueB, status: 'sent' })),
      { onConflict: 'dog_id,rescue_id' },
    ))
    expect((await getRescueAlerts(rescueB)).map((a) => a.dog_id)).toEqual([otherDog])
  })

  it('gives a shelter only its own dogs, with rescue interest', async () => {
    const { data, count } = await getShelterDogs(shelterB, 0, 9)
    expect(count).toBe(1)
    expect(data?.map((d) => d.id)).toEqual([otherDog])
    // one from the digest above, one answered: both belong to this shelter's dog
    expect(data?.[0].alerts).toEqual(expect.arrayContaining([{ status: 'responded' }, { status: 'sent' }]))
  })
})
