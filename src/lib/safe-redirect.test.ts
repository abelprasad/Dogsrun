import { describe, expect, it } from 'vitest'
import { sameOriginUrl } from './safe-redirect'

const BASE = 'https://dogsrun.org/auth/callback?code=abc'
const to = (raw: string | null) => sameOriginUrl(raw, BASE, '/dashboard/welcome').href

describe('sameOriginUrl', () => {
  it.each([
    ['backslash', '/\\evil.com'],
    ['tab', '/\t/evil.com'],
    ['newline', '/\n/evil.com'],
    ['protocol-relative', '//evil.com'],
    ['absolute', 'https://evil.com/'],
    ['absolute same origin', 'https://dogsrun.org/x'],
    ['javascript', 'javascript:alert(1)'],
    ['relative', 'evil.com'],
    ['empty', ''],
  ])('falls back for %s', (_name, raw) => {
    expect(to(raw)).toBe('https://dogsrun.org/dashboard/welcome')
  })

  it('falls back when there is no value', () => {
    expect(to(null)).toBe('https://dogsrun.org/dashboard/welcome')
  })

  it.each(['/dashboard', '/auth/reset-password?step=2#form', '/dogs/abc'])('keeps the valid path %s', (path) => {
    expect(to(path)).toBe(`https://dogsrun.org${path}`)
  })

  it('stays on this origin even when the parsed path starts with //', () => {
    expect(new URL(to('/.//evil.com')).host).toBe('dogsrun.org')
  })
})
