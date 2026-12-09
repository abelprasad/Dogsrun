/**
 * DOGSRUN: generic dry-run scraper for any source in the registry. Imports nothing, writes nothing to Supabase.
 *
 *   npx tsx scripts/scrape-source.ts <source-key> [--max-pages N] [--limit N] [--json]
 *
 * Petango keys need their authkey in env: npx tsx --env-file=.env.local scripts/scrape-source.ts barcs-petango
 *
 * Exit codes: 0 ok, 2 blocked/failed run (a failed sync, not an empty import), 1 unexpected error.
 */
import { getSource, SOURCES } from '../src/lib/scraping/registry'
import { PETANGO_SOURCES } from '../src/lib/scraping/adapters/petango-sources'
import { checkCount } from '../src/lib/scraping/check-count'
import { dedupeExact } from '../src/lib/scraping/dedup'
import { AdapterBlockedError } from '../src/lib/scraping/types'

const out = (line = '') => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

const args = process.argv.slice(2)
const key = args[0]
const entry = key ? (getSource(key) ?? PETANGO_SOURCES.find((s) => s.key === key)) : undefined
if (!entry) {
  err(`Usage: scrape-source.ts <source-key>. Known: ${[...SOURCES, ...PETANGO_SOURCES].map((s) => s.key).join(', ')}`)
  process.exit(1)
}
const flag = (name: string): number | null => {
  const i = args.indexOf(name)
  const v = i === -1 ? NaN : Number(args[i + 1])
  return Number.isFinite(v) && v >= 0 ? v : null
}
const limit = flag('--limit') ?? 10
const json = args.includes('--json')

async function main(): Promise<void> {
  const adapter = entry!.create({ maxPages: flag('--max-pages') ?? 5, maxDetailFetches: 5 })
  out(`DOGSRUN dry run: ${entry!.key} (${adapter.shelterName}, ${entry!.platform}). Imports nothing.`)
  const startedAt = Date.now()
  let dogs
  try {
    dogs = await adapter.listDogs()
  } catch (error) {
    if (error instanceof AdapterBlockedError) {
      err(`BLOCKED / FAILED RUN [${error.reason}]: ${error.message}`)
      process.exit(2)
    }
    throw error
  }
  const { unique, duplicates } = dedupeExact(dogs)
  const count = checkCount(dogs.length, (await adapter.reportedTotal?.()) ?? null)
  const named = unique.filter((d) => d.name).length
  const withPhoto = unique.filter((d) => d.photoUrls.length > 0).length
  const withBreed = unique.filter((d) => d.breed).length
  const prefixes = [...new Set(unique.map((d) => d.sourceId.replace(/\d+$/, '')))].slice(0, 5)
  const summary = {
    source: entry!.key, seen: dogs.length, unique: unique.length, duplicates: duplicates.length,
    named, withPhoto, withBreed, idPrefixes: prefixes,
    countCheck: count.ok ? `ok (reported ${count.reported ?? 'no total'})` : `MISMATCH: ${count.message}`,
    seconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
  }
  if (json) {
    out(JSON.stringify({ ...summary, dogs: unique.slice(0, limit) }, null, 2))
    return
  }
  out(JSON.stringify(summary))
  for (const d of unique.slice(0, limit)) {
    out(`- ${d.name} | ${d.sourceId} | ${d.breed}${d.mix ? ' (mix)' : ''} | ${d.ageYears ?? '?'}y | ${d.sex} | ${d.photoUrls.length} photos | ${d.sourceUrl}`)
  }
}

main().catch((error) => {
  err(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
