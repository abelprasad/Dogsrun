/**
 * Digest alert rows end up 'sent' or 'failed' (npm run test:db, LOCAL stack only). Email is mocked.
 */
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { isLocalUrl } from './scraping/db-guard'

const sendEmail = vi.hoisted(() => vi.fn())
vi.mock('@/lib/resend', () => ({ sendEmail }))

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!isLocalUrl(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
const { deliverDigest } = await import('./digest')

const shelterId = randomUUID()
const rescueId = randomUUID()
const dogIds = [randomUUID(), randomUUID(), randomUUID()]
let criteria: { id: string }

const matches = () => dogIds.map((id) => ({
  id, name: '[TEST] digest dog', breed: null, mix: false, sex: null, state: 'PA', age_years: null, weight_lbs: null,
  organizations: null,
}))
const deliver = () => deliverDigest(rescueId, criteria, matches(), 'digest@dogsrun-test.local', 'hi')
async function statuses() {
  const { data } = await db.from('alerts').select('dog_id, status').eq('rescue_id', rescueId)
  return dogIds.map((id) => data?.find((row) => row.dog_id === id)?.status)
}

beforeAll(async () => {
  const orgs = await db.from('organizations').insert(
    [shelterId, rescueId].map((id, i) => ({
      id, name: `[TEST] digest ${id}`, type: i === 0 ? 'shelter' : 'rescue', email: `digest-${id}@dogsrun-test.local`,
      approval_status: 'approved', is_test: true,
    })),
  )
  if (orgs.error) throw new Error(orgs.error.message)
  const dogs = await db.from('dogs').insert(dogIds.map((id) => ({ id, shelter_id: shelterId, name: '[TEST] digest dog' })))
  if (dogs.error) throw new Error(dogs.error.message)
  const saved = await db.from('rescue_criteria').insert({ rescue_id: rescueId, states_served: ['PA'] }).select('id').single()
  if (saved.error) throw new Error(saved.error.message)
  criteria = saved.data
})

afterAll(async () => {
  await db.from('alerts').delete().eq('rescue_id', rescueId)
  await db.from('organizations').delete().in('id', [shelterId, rescueId])
})

describe('deliverDigest', () => {
  it('marks the rows failed when the send fails', async () => {
    sendEmail.mockRejectedValueOnce(new Error('boom'))
    await expect(deliver()).rejects.toThrow('boom')
    expect(await statuses()).toEqual(['failed', 'failed', 'failed'])
  })

  it('retries failed rows to sent without touching an answered one', async () => {
    await db.from('alerts').update({ status: 'declined' }).eq('rescue_id', rescueId).eq('dog_id', dogIds[2])
    sendEmail.mockResolvedValueOnce({})
    await deliver()
    expect(await statuses()).toEqual(['sent', 'sent', 'declined'])
  })
})
