import { describe, expect, it, vi } from 'vitest'

const sendEmail = vi.hoisted(() => vi.fn())
const upserts = vi.hoisted(() => [] as number[])
vi.mock('@/lib/resend', () => ({ sendEmail }))
vi.mock('@/lib/supabase-server', () => {
  const builder: Record<string, unknown> = {}
  const chain = () => builder
  Object.assign(builder, {
    update: chain, eq: chain, in: chain,
    upsert: (rows: unknown[]) => { upserts.push(rows.length); return builder },
    then: (resolve: (value: unknown) => void) => resolve({ error: null }),
  })
  return { supabaseAdmin: { from: () => builder } }
})

const { deliverDigest, DIGEST_EMAIL_MAX_DOGS } = await import('./digest')

const matches = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `dog-${i}`, name: `Dog ${i}`, sex: null, organizations: null,
}))

describe('deliverDigest', () => {
  it('lists at most 50 dogs, gives the total, and writes alert rows in batches', async () => {
    await deliverDigest('rescue', { id: 'criteria' }, matches(230), 'r@dogsrun-test.local', 'hi')
    const { subject, html } = sendEmail.mock.calls[0][0]
    expect(subject).toBe('230 dogs matching your criteria on DOGSRUN')
    expect(html.match(/\/dogs\/dog-/g)).toHaveLength(DIGEST_EMAIL_MAX_DOGS)
    expect(html).toContain('Showing 50 of 230 matching dogs')
    expect(html).toContain('/dashboard/rescue')
    expect(upserts).toEqual([100, 100, 30])
  })
})
