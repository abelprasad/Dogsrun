import { describe, expect, it } from 'vitest'
import { evaluateRun } from './gate'
import type { ScrapedDog } from './types'

function dog(i: number, over: Partial<ScrapedDog> = {}): ScrapedDog {
  return {
    source: 's', sourceId: `S-A-${i}`, sourceUrl: `https://x/${i}`, name: `Dog${i}`, breed: 'Beagle', mix: false,
    ageYears: 2, weightLbs: 30, sex: 'male', color: [], description: '', photoUrls: [`https://p/${i}.jpg`],
    status: 'available', intakeDate: null, euthanasiaDate: null, scrapedAt: 't', lastCheckedAt: 't', ...over,
  }
}
const many = (n: number, over: Partial<ScrapedDog> = {}) => Array.from({ length: n }, (_, i) => dog(i, over))

describe('evaluateRun', () => {
  it('passes a clean run whose count matches, and marks the count verified', () => {
    const r = evaluateRun({ scraped: many(20), reportedTotal: 20, previousLiveCount: 18 })
    expect(r).toEqual({ ok: true, countVerified: true, reasons: [] })
  })
  it('fails an empty scrape', () => {
    expect(evaluateRun({ scraped: [], reportedTotal: 0, previousLiveCount: 5 }).ok).toBe(false)
  })
  it('fails when the count does not match the source total', () => {
    const r = evaluateRun({ scraped: many(20), reportedTotal: 25, previousLiveCount: 0 })
    expect(r.ok).toBe(false)
    expect(r.reasons[0]).toMatch(/count check failed/)
  })
  it('passes but is NOT count-verified when the source reports no total', () => {
    const r = evaluateRun({ scraped: many(20), reportedTotal: null, previousLiveCount: 0 })
    expect(r.ok).toBe(true)
    expect(r.countVerified).toBe(false)
  })
  it('fails duplicate ids and nameless dogs', () => {
    const dup = [dog(1), dog(1), dog(2)]
    expect(evaluateRun({ scraped: dup, reportedTotal: 3, previousLiveCount: 0 }).reasons.join()).toMatch(/duplicate/)
    expect(evaluateRun({ scraped: [dog(1, { name: ' ' }), dog(2)], reportedTotal: 2, previousLiveCount: 0 }).reasons.join()).toMatch(/no name/)
  })
  it('fails when too many dogs have neither photo nor breed', () => {
    const bad = [...many(8), dog(100, { photoUrls: [], breed: '' }), dog(101, { photoUrls: [], breed: '' })]
    expect(evaluateRun({ scraped: bad, reportedTotal: 10, previousLiveCount: 0 }).ok).toBe(false)
    const ok = [...many(9), dog(100, { photoUrls: [], breed: '' })]
    expect(evaluateRun({ scraped: ok, reportedTotal: 10, previousLiveCount: 0 }).ok).toBe(true) // exactly 90%
  })
  it('fails a size jump only once the previous list is meaningful', () => {
    expect(evaluateRun({ scraped: many(4), reportedTotal: 4, previousLiveCount: 20 }).reasons.join()).toMatch(/jumped/)
    expect(evaluateRun({ scraped: many(45), reportedTotal: 45, previousLiveCount: 20 }).reasons.join()).toMatch(/jumped/)
    expect(evaluateRun({ scraped: many(1), reportedTotal: 1, previousLiveCount: 3 }).ok).toBe(true)
  })
  it('measures a shrinking list against the confirmed dogs, not stale ones', () => {
    expect(evaluateRun({ scraped: many(6), reportedTotal: 6, previousLiveCount: 13, previousConfirmedCount: 7 }).ok).toBe(true)
    expect(evaluateRun({ scraped: many(6), reportedTotal: 6, previousLiveCount: 30, previousConfirmedCount: 20 }).reasons)
      .toEqual(['list size jumped: 20 before, 6 now'])
  })
  it('measures a growing list against all live dogs, so recovering from a dip passes', () => {
    expect(evaluateRun({ scraped: many(22), reportedTotal: 22, previousLiveCount: 22, previousConfirmedCount: 10 }).ok).toBe(true)
    expect(evaluateRun({ scraped: many(45), reportedTotal: 45, previousLiveCount: 22, previousConfirmedCount: 10 }).ok).toBe(false)
  })
})
