/**
 * DOGSRUN: run one registered source into the database.
 *
 *   node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/sync-source.ts <source-key>
 *
 * SAFETY: refuses any database that is not local (127.0.0.1 / localhost). Running against the hosted project is a
 * production change that needs Abel's explicit yes; to do it deliberately set DOGSRUN_ALLOW_HOSTED_SYNC=yes-abel-approved.
 * Exit codes: 0 ok or skipped, 2 blocked/failed run (nothing changed), 3 refused, 1 unexpected error.
 */
import { createClient } from '@supabase/supabase-js'
import { hostedRefusal } from '../src/lib/scraping/db-guard'
import { getSource, SOURCES } from '../src/lib/scraping/registry'
import { syncSource } from '../src/lib/scraping/sync'

const out = (line: string) => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

const [key, ...extra] = process.argv.slice(2)
// This script always writes. An ignored `--dry-run` once looked like a dry run, so anything extra is an error.
if (extra.length > 0) {
  err(`Unexpected argument(s): ${extra.join(' ')}. sync-source.ts writes to the database; for a dry run use scripts/scrape-source.ts.`)
  process.exit(1)
}
const entry = key ? getSource(key) : undefined
if (!entry) {
  err(`Usage: sync-source.ts <source-key>. Known: ${SOURCES.map((s) => s.key).join(', ')}`)
  process.exit(1)
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const refusal = hostedRefusal(url, process.env)
if (refusal) {
  err(refusal)
  process.exit(3)
}

async function main(): Promise<void> {
  const db = createClient(url, serviceKey)
  const summary = await syncSource(entry!, db)
  out(JSON.stringify(summary))
  process.exit(summary.outcome === 'ok' || summary.outcome === 'skipped' ? 0 : 2)
}
main().catch((error) => {
  err(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
