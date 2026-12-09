/**
 * DOGSRUN: read-only sanity check after a scheduled sync (docs/scheduled-sync.md).
 *
 *   node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/verify-sync-run.ts [source-key]
 *
 * Prints a table and, when GITHUB_STEP_SUMMARY is set, appends it there. Only source keys and counts.
 * Same hosted-database guard as the sync (it reads the hosted project too).
 * Exit codes: 0 all fine, 1 any anomaly or error, 3 refused.
 */
import { appendFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { hostedRefusal } from '../src/lib/scraping/db-guard'
import { collectFacts, evaluate, render } from '../src/lib/scraping/verify-run'
import { APPROVED_WAVES } from '../src/lib/scraping/waves'
import { selectKeys } from '../src/lib/scraping/wave-runner'

const out = (line: string) => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const refusal = hostedRefusal(url, process.env)
  if (refusal) {
    err(refusal)
    process.exit(3)
  }
  const keys = selectKeys(APPROVED_WAVES, process.argv[2])
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
  const rows = evaluate(await collectFacts(db, keys), new Date())
  const table = render(rows)
  out(table)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Scheduled sync check\n\n${table}\n`)
  process.exit(rows.some((r) => r.state === 'ANOMALY') ? 1 : 0)
}
main().catch((error) => {
  err(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
