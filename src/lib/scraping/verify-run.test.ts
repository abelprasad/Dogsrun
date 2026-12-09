import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { collectFacts, evaluate, render, type RunRow, type SourceFacts } from './verify-run'

const NOW = new Date('2026-12-10T08:00:00Z')
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()
const run = (dogs_seen: number, dogs_removed = 0, status = 'ok'): RunRow => ({ status, dogs_seen, dogs_removed })
const facts = (over: Partial<SourceFacts> = {}): SourceFacts => ({
  source: 's', liveDogs: 100, runs: [run(100), run(98)],
  stub: { source_status: 'approved', claimed_at: null, last_ok_at: hoursAgo(1) }, ...over,
})
const problems = (f: SourceFacts) => evaluate([f], NOW)[0].problems

describe('evaluate', () => {
  it('happy path: no problems', () => {
    expect(evaluate([facts()], NOW)[0]).toMatchObject({ state: 'ok', seen: 100, prevSeen: 98, okAgeHours: 1, problems: [] })
  })
  it('latest run not ok (failed, blocked, still running, none)', () => {
    for (const status of ['failed', 'blocked', 'running']) expect(problems(facts({ runs: [run(0, 0, status), run(100)] })).join()).toContain(`latest run is ${status}`)
    expect(problems(facts({ runs: [] }))).toContain('no sync run recorded')
  })
  it('seen below 50% of the previous successful run, and exactly 50% is fine', () => {
    expect(problems(facts({ runs: [run(49), run(100)] })).join()).toMatch(/under 50%/)
    expect(problems(facts({ runs: [run(50), run(100)] }))).toEqual([])
  })
  it('the previous run to compare with is the last ok one, not a failed one', () => {
    expect(problems(facts({ runs: [run(40), run(0, 0, 'failed'), run(100)] })).join()).toMatch(/previous 100/)
  })
  it('no previous ok run: nothing to compare', () => {
    expect(problems(facts({ runs: [run(10)] }))).toEqual([])
  })
  it('hid more than 30% of live dogs, exactly 30% is fine, zero live with hides is not', () => {
    expect(problems(facts({ runs: [run(100, 31), run(100)] })).join()).toMatch(/hid 31/)
    expect(problems(facts({ runs: [run(100, 30), run(100)] }))).toEqual([])
    expect(problems(facts({ liveDogs: 0, runs: [run(5, 1), run(5)] })).join()).toMatch(/hid 1/)
  })
  it('last_ok_at older than 36h or never', () => {
    expect(problems(facts({ stub: { source_status: 'approved', claimed_at: null, last_ok_at: hoursAgo(37) } })).join()).toMatch(/37h ago/)
    expect(problems(facts({ stub: { source_status: 'approved', claimed_at: null, last_ok_at: hoursAgo(36) } }))).toEqual([])
    expect(problems(facts({ stub: { source_status: 'approved', claimed_at: null, last_ok_at: null } })).join()).toMatch(/never/)
  })
  it('paused, opted-out and claimed sources are skipped, not anomalies', () => {
    for (const stub of [
      { source_status: 'paused', claimed_at: null, last_ok_at: null },
      { source_status: 'opted_out', claimed_at: null, last_ok_at: null },
      { source_status: 'approved', claimed_at: hoursAgo(5), last_ok_at: null },
    ]) expect(evaluate([facts({ stub, runs: [] })], NOW)[0].state).toBe('skipped')
  })
  it('a source with no listing row is an anomaly', () => {
    expect(evaluate([facts({ stub: null })], NOW)[0].state).toBe('ANOMALY')
  })
})

describe('render', () => {
  it('has a row per source and a verdict, with only keys and counts', () => {
    const text = render(evaluate([facts(), facts({ source: 't', runs: [run(10), run(100)] })], NOW))
    expect(text).toContain('| s | ok | 100 | 98 | 0 | 100 | 1 |  |')
    expect(text).toMatch(/\| t \| ANOMALY /)
    expect(text).toContain('1 of 2 sources have an anomaly.')
    expect(render(evaluate([facts()], NOW))).toContain('All 1 sources look fine.')
  })
})

describe('collectFacts (fake database)', () => {
  type Rec = Record<string, unknown>
  const tables: Record<string, Rec[]> = {
    unclaimed_shelters: [{ id: 'u1', source: 's', source_status: 'approved', claimed_at: null, last_ok_at: hoursAgo(1) }],
    sync_runs: [{ source: 's', status: 'ok', dogs_seen: 7, dogs_removed: 1 }],
    dogs: [
      { unclaimed_shelter_id: 'u1', hidden_at: null, status: 'available' },
      { unclaimed_shelter_id: 'u1', hidden_at: null, status: 'adopted' },
      { unclaimed_shelter_id: 'u1', hidden_at: 'x', status: 'available' },
      { unclaimed_shelter_id: 'other', hidden_at: null, status: 'available' },
    ],
  }
  // Minimal chainable fake that really applies eq / is / in, so the filters are exercised.
  const fake = {
    from(table: string) {
      let rows = tables[table]
      let head = false
      const q: Rec = {
        select: (_c: string, o?: { head?: boolean }) => { head = Boolean(o?.head); return q },
        eq: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] === v); return q },
        is: (c: string, v: unknown) => { rows = rows.filter((r) => r[c] === v); return q },
        in: (c: string, v: unknown[]) => { rows = rows.filter((r) => v.includes(r[c])); return q },
        order: () => q,
        limit: () => q,
        then: (resolve: (v: unknown) => void) => resolve({ data: head ? null : rows, count: rows.length, error: null }),
      }
      return q
    },
  } as unknown as Pick<SupabaseClient, 'from'>

  it('reads the stub, runs and live count for each source', async () => {
    const [f, missing] = await collectFacts(fake, ['s', 'nope'])
    expect(f).toMatchObject({ source: 's', liveDogs: 1, runs: [{ status: 'ok', dogs_seen: 7 }] })
    expect(missing).toMatchObject({ source: 'nope', stub: null })
  })
})
