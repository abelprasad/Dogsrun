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
import { getSource, SOURCES } from '../src/lib/scraping/registry'
import { syncSource } from '../src/lib/scraping/sync'

const out = (line: string) => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

const key = process.argv[2]
const entry = key ? getSource(key) : undefined
if (!entry) {
  err(`Usage: sync-source.ts <source-key>. Known: ${SOURCES.map((s) => s.key).join(', ')}`)
  process.exit(1)
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
function isLocalUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return (u.protocol === 'http:' || u.protocol === 'https:') && ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(u.hostname) && !u.username && !u.password
  } catch {
    return false
  }
}
const isLocal = isLocalUrl(url)
if (!isLocal && process.env.DOGSRUN_ALLOW_HOSTED_SYNC !== 'yes-abel-approved') {
  err('REFUSED: the database is not local. A hosted sync needs Abel\'s explicit yes (see the header of this script).')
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
