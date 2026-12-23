/** Gate and planner together over several nights: the combination that locked a source on 22 Dec 2026. */
import { describe, expect, it } from 'vitest'
import { evaluateRun } from './gate'
import { liveBaselines, planChanges, type ExistingDog } from './plan'
import type { ScrapedDog } from './types'

const night = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 7, 17))

function scrapedDog(id: string): ScrapedDog {
  return {
    source: 'x', sourceId: id, sourceUrl: 'u', name: id, breed: 'b', mix: false, ageYears: null, weightLbs: null,
    sex: 'unknown', color: [], description: '', photoUrls: [], status: 'available', intakeDate: null,
    euthanasiaDate: null, scrapedAt: 't', lastCheckedAt: 't',
  }
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `D${i}`)

/** In-memory copy of what syncSource does with the gate and the plan. */
function shelter() {
  const dogs: ExistingDog[] = []
  let previousOkAt: string | null = null
  return {
    add(rows: ExistingDog[], okAt: string) { dogs.push(...rows); previousOkAt = okAt },
    listed: () => dogs.filter((d) => d.hidden_at === null).length,
    run(n: number, seen: string[]) {
      const now = night(n)
      const at = now.toISOString()
      const scraped = seen.map(scrapedDog)
      const baselines = liveBaselines(dogs, previousOkAt)
      const gate = evaluateRun({
        scraped, reportedTotal: scraped.length, previousLiveCount: baselines.live, previousConfirmedCount: baselines.confirmed,
      })
      if (!gate.ok) return { ok: false, hidden: 0 }
      const plan = planChanges({ existing: dogs, scraped, previousOkAt, now })
      for (const dog of dogs) {
        if (seen.includes(dog.source_id)) { dog.last_checked_at = at; dog.hidden_at = null }
        if (plan.toHide.includes(dog.id)) dog.hidden_at = at
      }
      dogs.push(...plan.toInsert.map((d) => ({ id: d.sourceId, source_id: d.sourceId, last_checked_at: at, hidden_at: null, status: 'available' })))
      previousOkAt = at
      return { ok: true, hidden: plan.toHide.length }
    },
  }
}

describe('several nights of sync', () => {
  it('anticruelty: 13 live, then 7 and 6 seen, passes every night and drains', () => {
    const s = shelter()
    expect(s.run(0, ids(13)).ok).toBe(true)
    const nights = [7, 7, 6, 6, 6, 6].map((n, i) => ({ ...s.run(i + 1, ids(n)), listed: s.listed() }))
    expect(nights.every((r) => r.ok)).toBe(true)
    expect(nights.map((r) => r.hidden)).toEqual([0, 0, 3, 3, 1, 0])
    expect(s.listed()).toBe(6)
  })

  it('a sudden mass miss hides nobody while the dogs were seen within 72 hours', () => {
    const s = shelter()
    s.run(0, ids(20))
    expect(s.run(1, ids(11))).toEqual({ ok: true, hidden: 0 })
    expect(s.run(2, ids(11))).toEqual({ ok: true, hidden: 0 })
    expect(s.run(3, ids(20))).toEqual({ ok: true, hidden: 0 })
    expect(s.listed()).toBe(20)
  })

  it('a list under half of the confirmed dogs still fails and changes nothing', () => {
    const s = shelter()
    s.run(0, ids(20))
    for (let n = 1; n <= 5; n++) expect(s.run(n, ids(9)).ok).toBe(false)
    expect(s.listed()).toBe(20)
  })

  it('a list dipping to 10 with 22 live can recover to 22', () => {
    const s = shelter()
    const rows = ids(22).map((id, i) => ({
      id, source_id: id, hidden_at: null, status: 'available', last_checked_at: night(i < 10 ? 0 : -1).toISOString(),
    }))
    s.add(rows, night(0).toISOString())
    expect(s.run(1, ids(22))).toEqual({ ok: true, hidden: 0 })
  })

  it('releases the longest-unseen dogs first', () => {
    const at = (n: number) => night(n).toISOString()
    const dog = (id: string, n: number): ExistingDog => ({ id, source_id: id, last_checked_at: at(n), hidden_at: null, status: 'available' })
    const plan = planChanges({
      existing: [dog('c', 2), dog('a', 0), dog('d', 4), dog('b', 1), dog('e', 4)],
      scraped: [], previousOkAt: at(5), now: night(6),
    })
    expect(plan).toMatchObject({ hideBlocked: true, toHide: ['a', 'b', 'c'], staleLeft: 2 })
  })
})
