import { describe, expect, it } from 'vitest'
import { parseLocalDate } from './date-utils'

describe('parseLocalDate', () => {
  it('parses a date-only string as local midnight', () => {
    const d = parseLocalDate('2026-10-10')!
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 9, 10, 0])
  })

  it('parses a full ISO timestamp (the timestamptz column) as that instant', () => {
    expect(parseLocalDate('2026-12-20T14:30:00+00:00')!.toISOString()).toBe('2026-12-20T14:30:00.000Z')
    expect(parseLocalDate('2026-12-20T14:30:00.123456+00:00')!.getUTCHours()).toBe(14)
  })

  it('reads a midnight-UTC timestamp (how a typed calendar date is stored) as that local calendar day', () => {
    for (const v of ['2026-12-20T00:00:00+00:00', '2026-12-20T00:00:00Z', '2026-12-20 00:00:00+00', '2026-12-20T00:00:00.000Z']) {
      const d = parseLocalDate(v)!
      expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 20, 0])
    }
  })

  it('returns null for null, undefined and empty', () => {
    expect(parseLocalDate(null)).toBeNull()
    expect(parseLocalDate(undefined)).toBeNull()
    expect(parseLocalDate('')).toBeNull()
  })

  it('returns null for garbage instead of an Invalid Date', () => {
    expect(parseLocalDate('not a date')).toBeNull()
    expect(parseLocalDate('2026-13-45T99:99')).toBeNull()
  })
})
