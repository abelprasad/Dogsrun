import { describe, expect, it } from 'vitest'
import { formatAge } from './format-age'

describe('formatAge', () => {
  it('formats missing and invalid ages as an em dash', () => {
    expect(formatAge(null)).toBe('—')
    expect(formatAge(undefined)).toBe('—')
    expect(formatAge(Number.NaN)).toBe('—')
    expect(formatAge(Number.POSITIVE_INFINITY)).toBe('—')
    expect(formatAge(-0.1)).toBe('—')
  })

  it('formats ages under one month', () => {
    expect(formatAge(0)).toBe('Under 1 month')
    expect(formatAge(0.01)).toBe('Under 1 month')
    expect(formatAge(0, 'short')).toBe('Under 1 month')
  })

  it('formats months with long and short styles', () => {
    expect(formatAge(1 / 12)).toBe('1 month')
    expect(formatAge(0.72)).toBe('9 months')
    expect(formatAge(1 / 12, 'short')).toBe('1 mo')
    expect(formatAge(0.72, 'short')).toBe('9 mo')
  })

  it('rounds ages at the year boundary before formatting', () => {
    expect(formatAge(11.6 / 12)).toBe('1 year')
    expect(formatAge(11.6 / 12, 'short')).toBe('1y')
    expect(formatAge(4.999)).toBe('5 years')
  })

  it('formats years and remaining months with correct singulars', () => {
    expect(formatAge(1)).toBe('1 year')
    expect(formatAge(4)).toBe('4 years')
    expect(formatAge(4.25)).toBe('4 years 3 months')
    expect(formatAge(13 / 12)).toBe('1 year 1 month')
    expect(formatAge(4.25, 'short')).toBe('4y 3m')
    expect(formatAge(4, 'short')).toBe('4y')
  })

  it('supports older dogs', () => {
    expect(formatAge(25)).toBe('25 years')
    expect(formatAge(25, 'short')).toBe('25y')
  })
})
