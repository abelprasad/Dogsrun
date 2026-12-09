/**
 * DOGSRUN: refresh every approved-wave source (or one), one at a time, with a polite pause between shelters.
 *
 *   node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/sync-wave.ts [--dry-run] [--delay-ms N] [source-key]
 *
 * --dry-run scrapes only: no database access at all, prints counts (access tests).
 * SAFETY: same guard as sync-source.ts (src/lib/scraping/db-guard.ts): a non-local database is refused unless
 * DOGSRUN_ALLOW_HOSTED_SYNC=yes-abel-approved. One JSON line per source, then a totals line.
 * Exit codes: 0 every source ok or skipped, 2 any blocked or failed, 3 refused, 1 usage / unexpected error.
 * Run by .github/workflows/scheduled-sync.yml (docs/scheduled-sync.md).
 */
import { createClient } from '@supabase/supabase-js'
import { hostedRefusal } from '../src/lib/scraping/db-guard'
import { getSource } from '../src/lib/scraping/registry'
import { syncSource } from '../src/lib/scraping/sync'
import { APPROVED_WAVES } from '../src/lib/scraping/waves'
import { dryRunSource, parseArgs, runWave, selectKeys } from '../src/lib/scraping/wave-runner'

const out = (line: string) => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if ('error' in args) {
    err(`${args.error}. Usage: sync-wave.ts [--dry-run] [--delay-ms N] [source-key]`)
    process.exit(1)
  }
  const keys = selectKeys(APPROVED_WAVES, args.source)

  let run = dryRunSource
  if (!args.dryRun) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
    const refusal = hostedRefusal(url, process.env)
    if (refusal) {
      err(refusal)
      process.exit(3)
    }
    const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY ?? '')
    run = (entry) => syncSource(entry, db)
  }

  const { exitCode } = await runWave({
    keys,
    lookup: getSource,
    run,
    delayMs: args.delayMs,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: out,
  })
  process.exit(exitCode)
}
main().catch((error) => {
  err(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
