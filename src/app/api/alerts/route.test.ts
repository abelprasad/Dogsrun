import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rescues: [] as string[],
  insertFailsFor: new Set<string>(),
  updates: [] as { id: string; status: string }[],
  sendEmail: vi.fn(),
}))

vi.mock('@/lib/resend', () => ({ sendEmail: state.sendEmail }))
vi.mock('@/lib/ratelimit', () => ({
  alertsRatelimit: { limit: async () => ({ success: true }) },
  getClientIp: () => '127.0.0.1',
}))
vi.mock('@/lib/supabase-server', () => {
  const dog = {
    id: 'dog-1', shelter_id: 'shelter-1', name: 'Rex', breed: 'Labrador', state: 'PA', sex: 'male',
    organizations: { name: 'Shelter', city: 'Philadelphia', state: 'PA', is_test: false },
  }
  function from(table: string) {
    let row: Record<string, string> | null = null
    let patch: { status: string } | null = null
    const builder: Record<string, unknown> = {}
    const chain = () => builder
    Object.assign(builder, {
      select: chain, neq: chain,
      eq: (column: string, value: string) => {
        if (patch && column === 'id') state.updates.push({ id: value, status: patch.status })
        return builder
      },
      upsert: (value: Record<string, string>) => { row = value; return builder },
      update: (value: { status: string }) => { patch = value; return builder },
      maybeSingle: async () => ({ data: table === 'admins' ? { id: 'admin' } : null }),
      single: async () => {
        if (table === 'dogs') return { data: dog, error: null }
        if (state.insertFailsFor.has(row!.rescue_id)) return { data: null, error: { message: 'violates check constraint' } }
        return { data: { id: `alert-${row!.rescue_id}` }, error: null }
      },
      then: (resolve: (value: unknown) => void) => resolve({
        error: null,
        data: table === 'rescue_criteria'
          ? state.rescues.map((id) => ({
            id: `criteria-${id}`, rescue_id: id, states_served: ['PA'], accepts_mixes: true,
            organizations: { id, name: id, email: `${id}@dogsrun-test.local`, approval_status: 'approved', is_test: false, is_active: true },
          }))
          : [],
      }),
    })
    return builder
  }
  return {
    supabaseAdmin: { from },
    createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u', email: 'a@dogsrun-test.local' } } }) } }),
  }
})

const { POST } = await import('./route')
const post = () => POST(new NextRequest('http://localhost/api/alerts', { method: 'POST', body: JSON.stringify({ dog_id: 'dog-1' }) }))

beforeEach(() => {
  state.rescues = ['r1', 'r2']
  state.insertFailsFor.clear()
  state.updates.length = 0
  state.sendEmail.mockReset().mockResolvedValue({})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('POST /api/alerts', () => {
  it('returns 200 and marks every row sent when every email goes out', async () => {
    const res = await post()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ matches: 2, sent: 2, failed: 0 })
    expect(state.updates.map((u) => u.status)).toEqual(['sent', 'sent'])
  })

  it('returns 502 with counts and logs the failure when one send fails', async () => {
    state.sendEmail.mockRejectedValueOnce(new Error('Resend send failed: nope'))
    const res = await post()
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ matches: 2, sent: 1, failed: 1, error: 'Alerts sent: 1, failed: 1' })
    expect(state.updates.map((u) => u.status).sort()).toEqual(['failed', 'sent'])
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('dog dog-1, rescue '), 'Resend send failed: nope')
  })

  it('returns 502 and sends nothing for a row that cannot be inserted', async () => {
    state.insertFailsFor.add('r1').add('r2')
    const res = await post()
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ sent: 0, failed: 2 })
    expect(state.sendEmail).not.toHaveBeenCalled()
  })
})
