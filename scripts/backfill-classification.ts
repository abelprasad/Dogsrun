/**
 * DOGSRUN: backfill dogs.breed_canonical / breed_group / size_class / age_group (internal data-quality fields).
 *
 *   node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/backfill-classification.ts            (dry run, default)
 *   node --env-file=.env.local node_modules/tsx/dist/cli.mjs scripts/backfill-classification.ts --apply    (writes)
 *
 * Reads every dog (service role, pages of 1000), computes the four fields with src/lib/classify.ts and, with
 * --apply, updates only rows where a value would change. The dry run writes nothing and prints counts per group
 * and the 15 most common raw-breed -> canonical mappings.
 *
 * SAFETY: refuses any database that is not local (127.0.0.1 / localhost). Running against the hosted project is a
 * production write that needs Abel's explicit yes; to do it deliberately set DOGSRUN_ALLOW_HOSTED_SYNC=yes-abel-approved.
 * The migration 20261210000000_dog_classification.sql must already be applied.
 * Exit codes: 0 ok, 3 refused, 1 unexpected error.
 */
import { createClient } from '@supabase/supabase-js'
import { classifyDog } from '../src/lib/classify'

const out = (line: string) => process.stdout.write(`${line}\n`)
const err = (line: string) => process.stderr.write(`${line}\n`)

const apply = process.argv.includes('--apply')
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
if (!isLocalUrl(url) && process.env.DOGSRUN_ALLOW_HOSTED_SYNC !== 'yes-abel-approved') {
  err('REFUSED: the database is not local. A hosted backfill needs Abel\'s explicit yes (see the header of this script).')
  process.exit(3)
}

const PAGE = 1000
const WRITE_CONCURRENCY = 10
const FIELDS = ['breed_canonical', 'breed_group', 'size_class', 'age_group'] as const

type DogRow = {
  id: string
  breed: string | null
  mix: boolean | null
  weight_lbs: number | null
  age_years: number | null
  breed_canonical: string | null
  breed_group: string | null
  size_class: string | null
  age_group: string | null
}

function tally(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1)
}
const asObject = (m: Map<string, number>) => Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]))

async function main(): Promise<void> {
  const db = createClient(url, serviceKey)
  const changes: Array<{ id: string; values: Record<string, string> }> = []
  const groups = new Map<string, number>()
  const sizes = new Map<string, number>()
  const ages = new Map<string, number>()
  const mappings = new Map<string, number>()
  let total = 0

  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('dogs')
      .select('id, breed, mix, weight_lbs, age_years, breed_canonical, breed_group, size_class, age_group')
      .order('id').range(from, from + PAGE - 1)
    if (error) throw new Error(`could not read dogs: ${error.message}`)
    if (!data || data.length === 0) break
    for (const dog of data as DogRow[]) {
      total++
      const c = classifyDog({ breed: dog.breed, mix: dog.mix, weight_lbs: dog.weight_lbs, age_years: dog.age_years })
      tally(groups, c.breed_group)
      tally(sizes, c.size_class)
      tally(ages, c.age_group)
      tally(mappings, `${dog.breed ?? '(null)'}${dog.mix ? ' [mix]' : ''} -> ${c.breed_canonical}`)
      if (FIELDS.some((f) => dog[f] !== c[f])) changes.push({ id: dog.id, values: { ...c } })
    }
    if (data.length < PAGE) break
  }

  out(`dogs read: ${total}`)
  out(`rows that would change: ${changes.length}`)
  out(`breed_group: ${JSON.stringify(asObject(groups))}`)
  out(`size_class: ${JSON.stringify(asObject(sizes))}`)
  out(`age_group: ${JSON.stringify(asObject(ages))}`)
  out('15 most common raw -> canonical mappings:')
  for (const [k, v] of [...mappings.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) out(`  ${v}\t${k}`)

  if (!apply) {
    out('DRY RUN: nothing written. Pass --apply to write.')
    return
  }
  let written = 0
  const failed: string[] = []
  for (let i = 0; i < changes.length; i += WRITE_CONCURRENCY) {
    await Promise.all(changes.slice(i, i + WRITE_CONCURRENCY).map(async (c) => {
      const { error } = await db.from('dogs').update(c.values).eq('id', c.id)
      if (error) failed.push(`${c.id}: ${error.message}`)
      else written++
    }))
  }
  out(`written: ${written}${failed.length ? `, failed: ${failed.length} (${failed.slice(0, 5).join('; ')})` : ''}`)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  err(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
