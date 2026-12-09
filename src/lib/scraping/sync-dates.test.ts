import { describe, expect, it } from 'vitest'
import { toIsoDate, toIsoTimestamp } from './sync'

describe('source date conversion', () => {
  it('turns Shelterluv unix seconds into a date and a timestamp', () => {
    expect(toIsoDate('1794601627')).toBe('2026-11-13')
    expect(toIsoTimestamp('1794601627')).toBe('2026-11-13T20:27:07.000Z')
  })
  it('passes ISO strings and rejects junk', () => {
    expect(toIsoDate('2026-03-01T10:00:00Z')).toBe('2026-03-01')
    expect(toIsoDate('not a date')).toBeNull()
    expect(toIsoDate(null)).toBeNull()
    expect(toIsoTimestamp('')).toBeNull()
  })
})
