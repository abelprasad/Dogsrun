/**
 * Pure parts of the wave runner (scripts/sync-wave.ts): pick the sources, run them one at a time with a pause,
 * map the outcomes to an exit code. Everything that touches the network or the database is injected, so this is
 * unit-testable with fakes.
 *
 * Rules: one source failing or being blocked never stops the others (different shelters), nothing is retried,
 * a blocked source is never worked around, and a paused / opted-out / claimed source is skipped by the sync engine
 * itself (syncSource reads the stub before it scrapes).
 */
import { checkCount } from './check-count'
import { dedupeExact } from './dedup'
import type { SourceEntry } from './registry'
import type { SyncSummary } from './sync'
import { AdapterBlockedError } from './types'

export const DEFAULT_DELAY_MS = 20_000

export type WaveResult = Pick<SyncSummary, 'source' | 'outcome' | 'reasons'> & Partial<Omit<SyncSummary, 'source' | 'outcome' | 'reasons'>>
export type WaveTotals = { sources: number; ok: number; skipped: number; blocked: number; failed: number }

export type Args = { dryRun: boolean; delayMs: number; source?: string }

/** `[--dry-run] [--delay-ms N] [source-key]`. */
export function parseArgs(argv: string[]): Args | { error: string } {
  const args: Args = { dryRun: false, delayMs: DEFAULT_DELAY_MS }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') args.dryRun = true
    else if (a === '--delay-ms') {
      const raw = argv[++i]
      const n = raw !== undefined && /^\d+$/.test(raw) ? Number(raw) : NaN
      if (!Number.isSafeInteger(n)) return { error: '--delay-ms needs a whole number of milliseconds' }
      args.delayMs = n
    } else if (a.startsWith('-') || args.source !== undefined) return { error: `unexpected argument: ${a}` }
    else args.source = a
  }
  return args
}

/** Source keys to run: every approved-wave key in wave order (no duplicates), or just `only` (which must be approved). */
export function selectKeys(waves: Record<string, readonly string[]>, only?: string): string[] {
  const keys = [...new Set(Object.values(waves).flat())]
  if (only === undefined) return keys
  if (!keys.includes(only)) throw new Error(`"${only}" is not in an approved wave. Known: ${keys.join(', ')}`)
  return [only]
}

export async function runWave(opts: {
  keys: string[]
  lookup: (key: string) => SourceEntry | undefined
  run: (entry: SourceEntry) => Promise<WaveResult>
  delayMs: number
  sleep: (ms: number) => Promise<void>
  log: (line: string) => void
}): Promise<{ results: WaveResult[]; totals: WaveTotals; exitCode: 0 | 2 }> {
  const results: WaveResult[] = []
  for (const [i, key] of opts.keys.entries()) {
    if (i > 0) await opts.sleep(opts.delayMs) // polite pause between shelters, never before the first
    const entry = opts.lookup(key)
    let result: WaveResult
    if (!entry) result = { source: key, outcome: 'failed', reasons: ['not in the source registry'] }
    else {
      try {
        result = await opts.run(entry) // one attempt, no retry
      } catch (error) {
        result = { source: key, outcome: 'failed', reasons: [error instanceof Error ? error.message : String(error)] }
      }
    }
    results.push(result)
    opts.log(JSON.stringify(result))
  }
  const count = (o: WaveResult['outcome']) => results.filter((r) => r.outcome === o).length
  const totals: WaveTotals = { sources: results.length, ok: count('ok'), skipped: count('skipped'), blocked: count('blocked'), failed: count('failed') }
  opts.log(JSON.stringify({ totals }))
  return { results, totals, exitCode: totals.blocked + totals.failed > 0 ? 2 : 0 }
}

/** --dry-run: scrape only (no database), same blocked / empty / count checks the sync gate applies. */
export async function dryRunSource(entry: SourceEntry): Promise<WaveResult> {
  const adapter = entry.create()
  try {
    const { unique } = dedupeExact(await adapter.listDogs())
    const count = checkCount(unique.length, (await adapter.reportedTotal?.()) ?? null)
    const reasons = [...(unique.length === 0 ? ['zero dogs'] : []), ...(count.ok ? [] : [count.message])]
    return { source: entry.key, outcome: reasons.length ? 'failed' : 'ok', reasons, seen: unique.length }
  } catch (error) {
    return {
      source: entry.key,
      outcome: error instanceof AdapterBlockedError ? 'blocked' : 'failed',
      reasons: [error instanceof Error ? error.message : String(error)],
    }
  }
}
