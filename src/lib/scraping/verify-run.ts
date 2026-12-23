/**
 * Post-run sanity check for the scheduled sync (scripts/verify-sync-run.ts). Read only.
 *
 * Per source: the latest sync_runs row is ok (a paused / opted-out / claimed source is skipped, the engine
 * records no row for it), seen is not below 50% of the previous successful run's seen, the dogs hidden in
 * this run are not more than 30% of the source's live dogs, and last_ok_at is within 36 hours.
 * Output carries only source keys and counts.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { HIDE_BLOCKED_PREFIX, hideLimit } from './plan'

export const MIN_SEEN_SHARE = 0.5
export const MAX_OK_AGE_HOURS = 36

export type RunRow = { status: string; dogs_seen: number; dogs_removed: number; error?: string | null }
export type SourceFacts = {
  source: string
  stub: { source_status: string; claimed_at: string | null; last_ok_at: string | null } | null
  runs: RunRow[] // newest first
  liveDogs: number
}
export type Row = { source: string; state: 'ok' | 'skipped' | 'ANOMALY'; seen: number | null; prevSeen: number | null; hidden: number | null; live: number; okAgeHours: number | null; problems: string[]; warnings: string[] }

export function evaluate(facts: SourceFacts[], now: Date): Row[] {
  return facts.map((f) => {
    const row: Row = { source: f.source, state: 'ok', seen: null, prevSeen: null, hidden: null, live: f.liveDogs, okAgeHours: null, problems: [], warnings: [] }
    if (!f.stub) { row.problems.push('no listing row'); row.state = 'ANOMALY'; return row }
    if (f.stub.claimed_at || f.stub.source_status === 'paused' || f.stub.source_status === 'opted_out') { row.state = 'skipped'; return row }

    const [latest, ...older] = f.runs
    const prev = older.find((r) => r.status === 'ok')
    row.prevSeen = prev?.dogs_seen ?? null
    if (!latest) row.problems.push('no sync run recorded')
    else if (latest.status !== 'ok') row.problems.push(`latest run is ${latest.status}`)
    else {
      row.seen = latest.dogs_seen
      row.hidden = latest.dogs_removed
      if (prev && prev.dogs_seen > 0 && latest.dogs_seen < MIN_SEEN_SHARE * prev.dogs_seen) row.problems.push(`seen ${latest.dogs_seen} is under ${MIN_SEEN_SHARE * 100}% of the previous ${prev.dogs_seen}`)
      // liveDogs is counted after the hide, so add the hidden ones back to get the list the planner limited.
      const limit = hideLimit(f.liveDogs + latest.dogs_removed)
      if (latest.dogs_removed > limit) row.problems.push(`hid ${latest.dogs_removed} dogs, over the limit of ${limit}`)
      const blocked = latest.error?.split('; ').find((reason) => reason.startsWith(HIDE_BLOCKED_PREFIX))
      if (blocked) row.warnings.push(blocked)
    }
    if (f.stub.last_ok_at) row.okAgeHours = Math.round(((now.getTime() - new Date(f.stub.last_ok_at).getTime()) / 3_600_000) * 10) / 10
    if (row.okAgeHours === null || !(row.okAgeHours <= MAX_OK_AGE_HOURS)) row.problems.push(`last_ok_at is ${row.okAgeHours === null ? 'never' : `${row.okAgeHours}h ago`} (limit ${MAX_OK_AGE_HOURS}h)`)
    if (row.problems.length) row.state = 'ANOMALY'
    return row
  })
}

/** Markdown table (works in a terminal and in $GITHUB_STEP_SUMMARY) plus a verdict line. */
export function render(rows: Row[]): string {
  const cell = (v: number | null) => (v === null ? '-' : String(v))
  const bad = rows.filter((r) => r.state === 'ANOMALY').length
  return [
    '| source | state | seen | prev seen | hidden | live | ok age h | problems |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.source} | ${r.state} | ${cell(r.seen)} | ${cell(r.prevSeen)} | ${cell(r.hidden)} | ${r.live} | ${cell(r.okAgeHours)} | ${[...r.problems, ...r.warnings.map((w) => `warning: ${w}`)].join('; ')} |`),
    '',
    bad ? `${bad} of ${rows.length} sources have an anomaly.` : `All ${rows.length} sources look fine.`,
  ].join('\n')
}

/** Reads the facts `evaluate` needs. Read only. */
export async function collectFacts(db: Pick<SupabaseClient, 'from'>, keys: string[]): Promise<SourceFacts[]> {
  const { data: stubs, error } = await db.from('unclaimed_shelters').select('id, source, source_status, claimed_at, last_ok_at').in('source', keys)
  if (error) throw new Error(`could not read listings: ${error.message}`)
  const facts: SourceFacts[] = []
  for (const source of keys) {
    const stub = (stubs ?? []).find((s) => s.source === source)
    if (!stub) { facts.push({ source, stub: null, runs: [], liveDogs: 0 }); continue }
    const { data: runs, error: runsError } = await db.from('sync_runs').select('status, dogs_seen, dogs_removed, error').eq('source', source).order('started_at', { ascending: false }).limit(10)
    if (runsError) throw new Error(`could not read runs for ${source}: ${runsError.message}`)
    const { count, error: liveError } = await db.from('dogs').select('id', { count: 'exact', head: true })
      .eq('unclaimed_shelter_id', stub.id).is('hidden_at', null).in('status', ['available', 'urgent'])
    if (liveError) throw new Error(`could not count live dogs for ${source}: ${liveError.message}`)
    facts.push({ source, stub, runs: (runs ?? []) as RunRow[], liveDogs: count ?? 0 })
  }
  return facts
}
