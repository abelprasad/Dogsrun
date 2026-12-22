/**
 * Every status the code can write must be accepted by the database constraint (npm run test:db, LOCAL stack only).
 */
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ALERT_STATUS } from './alert-status'
import { DOG_STATUSES } from './dog-status'
import { isLocalUrl } from './scraping/db-guard'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!isLocalUrl(url)) throw new Error('local only')
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')

const shelterId = randomUUID()
const rescueId = randomUUID()
const dogId = randomUUID()

beforeAll(async () => {
  const orgs = await db.from('organizations').insert(
    [shelterId, rescueId].map((id, i) => ({
      id, name: `[TEST] status ${id}`, type: i === 0 ? 'shelter' : 'rescue', email: `status-${id}@dogsrun-test.local`,
      approval_status: 'approved', is_test: true,
    })),
  )
  if (orgs.error) throw new Error(orgs.error.message)
  const dog = await db.from('dogs').insert({ id: dogId, shelter_id: shelterId, name: '[TEST] status dog' })
  if (dog.error) throw new Error(dog.error.message)
})

afterAll(async () => {
  // dogs and alerts cascade from the organizations
  await db.from('organizations').delete().in('id', [shelterId, rescueId])
})

describe('status constraints', () => {
  it.each(Object.values(ALERT_STATUS))('alerts accepts "%s"', async (status) => {
    const { error } = await db.from('alerts')
      .upsert({ dog_id: dogId, rescue_id: rescueId, status }, { onConflict: 'dog_id,rescue_id' })
    expect(error).toBeNull()
  })

  it.each([...DOG_STATUSES])('dogs accepts "%s"', async (status) => {
    const { error } = await db.from('dogs').update({ status }).eq('id', dogId)
    expect(error).toBeNull()
  })

  it('still rejects an unknown status', async () => {
    const { error } = await db.from('dogs').update({ status: 'bogus' }).eq('id', dogId)
    expect(error?.code).toBe('23514')
  })
})
