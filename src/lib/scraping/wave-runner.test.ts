import { describe, expect, it, vi } from 'vitest'
import { hostedRefusal, isLocalUrl } from './db-guard'
import type { SourceEntry } from './registry'
import { APPROVED_WAVES } from './waves'
import { dryRunSource, parseArgs, runWave, selectKeys, type WaveResult } from './wave-runner'
import { AdapterBlockedError, type ScrapedDog, type ShelterAdapter } from './types'

const entry = (key: string): SourceEntry => ({ key, platform: 'shelterluv', meta: { city: 'x', state: 'PA', websiteUrl: 'https://x.test' }, create: () => { throw new Error('no network in tests') } })
const lookup = (key: string) => (key === 'ghost' ? undefined : entry(key))
const ok = (source: string): WaveResult => ({ source, outcome: 'ok', reasons: [], seen: 5 })

function harness(run: (e: SourceEntry) => Promise<WaveResult>, keys = ['a', 'b', 'c']) {
  const events: string[] = []
  const lines: string[] = []
  const done = runWave({
    keys, lookup, delayMs: 1234,
    run: async (e) => { events.push(`run:${e.key}`); return run(e) },
    sleep: async (ms) => { events.push(`sleep:${ms}`) },
    log: (l) => lines.push(l),
  })
  return { done, events, lines }
}

describe('runWave', () => {
  it('runs sources in order, sleeping the delay between (not before the first or after the last)', async () => {
    const h = harness(async (e) => ok(e.key))
    const r = await h.done
    expect(h.events).toEqual(['run:a', 'sleep:1234', 'run:b', 'sleep:1234', 'run:c'])
    expect(r.exitCode).toBe(0)
    expect(r.totals).toEqual({ sources: 3, ok: 3, skipped: 0, blocked: 0, failed: 0 })
  })

  it('prints one JSON line per source then a totals line', async () => {
    const h = harness(async (e) => ok(e.key))
    await h.done
    expect(h.lines.map((l) => JSON.parse(l))).toEqual([ok('a'), ok('b'), ok('c'), { totals: { sources: 3, ok: 3, skipped: 0, blocked: 0, failed: 0 } }])
  })

  it('a thrown failure and a blocked source do not stop the others; exit 2; no retry', async () => {
    const run = vi.fn(async (e: SourceEntry): Promise<WaveResult> => {
      if (e.key === 'a') throw new Error('boom')
      if (e.key === 'b') return { source: 'b', outcome: 'blocked', reasons: ['HTTP 403'] }
      return ok(e.key)
    })
    const h = harness(run)
    const r = await h.done
    expect(run).toHaveBeenCalledTimes(3)
    expect(r.results.map((x) => x.outcome)).toEqual(['failed', 'blocked', 'ok'])
    expect(r.results[0].reasons).toEqual(['boom'])
    expect(r.totals).toMatchObject({ failed: 1, blocked: 1, ok: 1 })
    expect(r.exitCode).toBe(2)
  })

  it('a skipped (paused / opted-out) source counts as fine: exit 0', async () => {
    const h = harness(async (e) => (e.key === 'b' ? { source: 'b', outcome: 'skipped', reasons: ['source is paused'] } : ok(e.key)))
    const r = await h.done
    expect(r.totals.skipped).toBe(1)
    expect(r.exitCode).toBe(0)
  })

  it('a key missing from the registry is a failure, not silently dropped', async () => {
    const h = harness(async (e) => ok(e.key), ['a', 'ghost'])
    const r = await h.done
    expect(r.results[1]).toMatchObject({ source: 'ghost', outcome: 'failed' })
    expect(r.exitCode).toBe(2)
  })
})

describe('selectKeys / parseArgs', () => {
  it('lists every approved key once, in wave order', () => {
    const keys = selectKeys(APPROVED_WAVES)
    expect(keys.length).toBe(new Set(keys).size)
    expect(keys.slice(0, 3)).toEqual(['acct-shelterluv', 'paws-philly-shelterluv', 'mdspca-shelterluv'])
    expect(keys).toHaveLength(Object.values(APPROVED_WAVES).flat().length)
  })
  it('one source must be approved', () => {
    expect(selectKeys(APPROVED_WAVES, 'barcs-petango')).toEqual(['barcs-petango'])
    expect(() => selectKeys(APPROVED_WAVES, 'pspca-petango')).toThrow(/not in an approved wave/)
  })
  it('parses flags and rejects junk', () => {
    expect(parseArgs([])).toEqual({ dryRun: false, delayMs: 20000 })
    expect(parseArgs(['--dry-run', '--delay-ms', '0', 'acct-shelterluv'])).toEqual({ dryRun: true, delayMs: 0, source: 'acct-shelterluv' })
    for (const bad of [['--delay-ms'], ['--delay-ms', '-5'], ['--delay-ms', 'x'], ['--nope'], ['a', 'b']]) expect(parseArgs(bad)).toHaveProperty('error')
  })
})

describe('dryRunSource (no database)', () => {
  const dog = (id: string) => ({ source: 's', sourceId: id, name: id, photoUrls: [] }) as unknown as ScrapedDog
  const withAdapter = (adapter: Partial<ShelterAdapter>): SourceEntry => ({ ...entry('s'), create: () => ({ shelterName: 'S', ...adapter }) as ShelterAdapter })

  it('counts dogs, touching nothing else', async () => {
    const r = await dryRunSource(withAdapter({ listDogs: async () => [dog('1'), dog('2')], reportedTotal: async () => 2 }))
    expect(r).toEqual({ source: 's', outcome: 'ok', reasons: [], seen: 2 })
  })
  it('blocked, zero dogs and a count mismatch are not ok', async () => {
    const blocked = await dryRunSource(withAdapter({ listDogs: async () => { throw new AdapterBlockedError('s', 'http-403', 'HTTP 403') } }))
    expect(blocked.outcome).toBe('blocked')
    expect((await dryRunSource(withAdapter({ listDogs: async () => [] }))).outcome).toBe('failed')
    expect((await dryRunSource(withAdapter({ listDogs: async () => [dog('1')], reportedTotal: async () => 9 }))).outcome).toBe('failed')
  })
})

describe('hosted guard', () => {
  const hosted = 'https://abc.supabase.co'
  it('refuses a hosted database without the approval value, allows it with', () => {
    expect(hostedRefusal(hosted, {})).toMatch(/REFUSED/)
    expect(hostedRefusal(hosted, { DOGSRUN_ALLOW_HOSTED_SYNC: 'yes' })).toMatch(/REFUSED/)
    expect(hostedRefusal(hosted, { DOGSRUN_ALLOW_HOSTED_SYNC: '' })).toMatch(/REFUSED/)
    expect(hostedRefusal(hosted, { DOGSRUN_ALLOW_HOSTED_SYNC: 'yes-abel-approved' })).toBeNull()
  })
  it('allows local, refuses hostile lookalikes and empty', () => {
    expect(hostedRefusal('http://127.0.0.1:54321', {})).toBeNull()
    for (const bad of ['', 'http://127.0.0.1.evil.com', 'http://localhost.evil.com', 'http://user:pw@127.0.0.1', 'ws://127.0.0.1', 'http://localhost.']) {
      expect(isLocalUrl(bad), bad).toBe(false)
      expect(hostedRefusal(bad, {}), bad).toMatch(/REFUSED/)
    }
  })
})
