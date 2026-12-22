import { describe, expect, it } from 'vitest'
import { planChanges, type ExistingDog } from './plan'
import type { ScrapedDog } from './types'

const PREV_OK = '2026-12-08T12:00:00.000Z'
const BEFORE_PREV = '2026-12-08T08:00:00.000Z'
const AT_PREV = PREV_OK
const NOW = new Date('2026-12-09T12:00:00.000Z')

function s(id: string): ScrapedDog {
  return {
    source: 'x', sourceId: id, sourceUrl: 'u', name: id, breed: 'b', mix: false, ageYears: null, weightLbs: null,
    sex: 'unknown', color: [], description: '', photoUrls: [], status: 'available', intakeDate: null,
    euthanasiaDate: null, scrapedAt: 't', lastCheckedAt: 't',
  }
}
function e(id: string, over: Partial<ExistingDog> = {}): ExistingDog {
  return { id: `uuid-${id}`, source_id: id, last_checked_at: AT_PREV, hidden_at: null, status: 'available', ...over }
}

describe('planChanges', () => {
  it('inserts new dogs, updates seen dogs, and unhides a seen hidden dog', () => {
    const p = planChanges({ existing: [e('A'), e('B', { hidden_at: 'x' })], scraped: [s('A'), s('B'), s('C')], previousOkAt: PREV_OK, now: NOW })
    expect(p.toInsert.map((d) => d.sourceId)).toEqual(['C'])
    expect(p.toUpdate.map((u) => [u.id, u.unhide])).toEqual([['uuid-A', false], ['uuid-B', true]])
    expect(p.toHide).toEqual([])
  })
  it('first miss changes nothing; second consecutive miss hides', () => {
    const first = planChanges({ existing: [e('A'), e('GONE', { last_checked_at: AT_PREV })], scraped: [s('A')], previousOkAt: PREV_OK, now: NOW })
    expect(first.toHide).toEqual([])
    expect(first.firstMisses).toBe(1)
    const second = planChanges({ existing: [e('A'), e('GONE', { last_checked_at: BEFORE_PREV })], scraped: [s('A')], previousOkAt: PREV_OK, now: NOW })
    expect(second.toHide).toEqual(['uuid-GONE'])
  })
  it('never hides on the first successful run (no previous good run)', () => {
    const p = planChanges({ existing: [e('GONE', { last_checked_at: BEFORE_PREV })], scraped: [s('A')], previousOkAt: null, now: NOW })
    expect(p.toHide).toEqual([])
  })
  it('does not mass-hide: more than max(3, 30%) second-misses hides nobody and says so', () => {
    const existing = ['A', 'B', 'C', 'D', 'E', 'F'].map((id) => e(id, { last_checked_at: BEFORE_PREV }))
    const p = planChanges({ existing, scraped: [], previousOkAt: PREV_OK, now: NOW })
    expect(p.hideBlocked).toBe(true)
    expect(p.toHide).toEqual([])
    const few = planChanges({ existing: existing.slice(0, 3), scraped: [], previousOkAt: PREV_OK, now: NOW })
    expect(few.hideBlocked).toBe(false)
    expect(few.toHide).toHaveLength(3)
  })
  it('ignores already hidden and non-live dogs when looking for misses', () => {
    const p = planChanges({
      existing: [e('H', { hidden_at: 'x', last_checked_at: BEFORE_PREV }), e('AD', { status: 'adopted', last_checked_at: BEFORE_PREV })],
      scraped: [], previousOkAt: PREV_OK, now: NOW,
    })
    expect(p.toHide).toEqual([])
  })
})
