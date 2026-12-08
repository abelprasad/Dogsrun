import { describe, expect, it } from 'vitest'
import { checkCount } from './check-count'

describe('checkCount', () => {
  it('is ok when counts match', () => {
    expect(checkCount(126, 126)).toEqual({ ok: true, scraped: 126, reported: 126 })
  })

  it('is ok (unchecked) when the source reports nothing', () => {
    expect(checkCount(10, null)).toEqual({ ok: true, scraped: 10, reported: null })
  })

  it('reports a shortfall', () => {
    const result = checkCount(120, 126)
    expect(result).toMatchObject({ ok: false, difference: -6 })
    expect(result.ok === false && result.message).toContain('6 fewer')
  })

  it('reports a surplus', () => {
    const result = checkCount(130, 126)
    expect(result).toMatchObject({ ok: false, difference: 4 })
    expect(result.ok === false && result.message).toContain('4 more')
  })

  it('treats zero vs zero as a match and zero vs N as a mismatch', () => {
    expect(checkCount(0, 0).ok).toBe(true)
    expect(checkCount(0, 5).ok).toBe(false)
  })
})
