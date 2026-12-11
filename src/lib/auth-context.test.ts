import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  redirect: (url: string) => { throw new Error(`REDIRECT:${url}`) },
}))

const getUser = vi.fn()
const signOut = vi.fn().mockResolvedValue({ error: null })
vi.mock('./supabase-server', () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser, signOut } }),
}))

import { getAuthContext, requireAuthContext } from './auth-context'

const stale = () => Object.assign(new Error('Invalid Refresh Token: Refresh Token Not Found'), {
  name: 'AuthApiError', status: 400, code: 'refresh_token_not_found',
})

describe('stale session cookie', () => {
  it('getAuthContext treats a thrown refresh_token_not_found as signed out', async () => {
    getUser.mockRejectedValueOnce(stale())
    const ctx = await getAuthContext()
    expect(ctx.user).toBeNull()
    expect(ctx.org).toBeNull()
    expect(ctx.isAdmin).toBe(false)
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('also handles the error returned (not thrown) form', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null }, error: stale() })
    expect((await getAuthContext()).user).toBeNull()
  })

  it('requireAuthContext redirects to login', async () => {
    getUser.mockRejectedValueOnce(stale())
    await expect(requireAuthContext()).rejects.toThrow('REDIRECT:/auth/login')
  })

  it('does not swallow unrelated errors', async () => {
    getUser.mockRejectedValueOnce(Object.assign(new Error('boom'), { code: 'unexpected_failure' }))
    await expect(getAuthContext()).rejects.toThrow('boom')
  })
})
