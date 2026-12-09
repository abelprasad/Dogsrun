/**
 * Tolerant dog search (pure, no I/O). Turns what a visitor typed into ilike patterns for dogs.name and dogs.breed.
 *
 * Shelters spell breeds many ways ("American Pit Bull Terrier", "Terrier, Pit Bull", "Pit Bull"), so a plain
 * ilike on "pitbull" finds nothing. The synonyms come from the breed table in breeds.ts (the same one the
 * classifier uses); NICKNAMES only adds the few that table does not carry.
 *
 * Injection safety: the query is reduced to letters, digits and single spaces, so none of % _ , ( ) " \ can
 * reach the PostgREST filter string. The only extra characters are the hyphens and commas this file adds itself.
 */
import { BREEDS, type BreedEntry } from './breeds'
import { normalizeBreedText } from './classify'

/** At most this many breed variants are searched. */
export const MAX_VARIANTS = 8
const MAX_QUERY_LENGTH = 60
/** Stems shorter than this are not searched as breed text ("lab" would hit "collab"); the longer alias covers them. */
const MIN_STEM = 4

/** Nicknames the breed table does not have (or that should search wider than its alias). Keys are compact (no spaces). */
const NICKNAMES: Record<string, string[]> = {
  pit: ['pit bull'],
  pittie: ['pit bull'],
  pitty: ['pit bull'],
  chi: ['chihuahua'],
  bully: ['bully'],
  staffy: ['staffordshire'], // both Staffordshire breeds, not only the Bull Terrier alias
}

const compact = (s: string) => s.replace(/ /g, '')

const ENTRY_BY_KEY = new Map<string, BreedEntry>()
for (const b of BREEDS) {
  for (const k of [b.name, ...b.aliases]) {
    const key = compact(normalizeBreedText(k))
    if (key && !ENTRY_BY_KEY.has(key)) ENTRY_BY_KEY.set(key, b)
  }
}

/** Lowercase letters, digits and single spaces only. */
export function cleanQuery(q: string | null | undefined): string {
  return (typeof q === 'string' ? q : '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim()
}

/** The breed's names and aliases, minus any that contain a shorter one (the shorter already matches it). */
function stemsOf(entry: BreedEntry): string[] {
  const all = [...new Set([entry.name, ...entry.aliases].map(normalizeBreedText))].filter((s) => compact(s).length >= MIN_STEM)
  return all.filter((s) => !all.some((o) => o !== s && s.includes(o)))
}

/** "pit bull" -> also "pit-bull", "pitbull"; two words also get the shelter style "bull, pit". */
function spellings(stems: string[]): string[] {
  const out = [...stems]
  for (const s of stems) if (s.includes(' ')) out.push(s.replace(/ /g, '-'), compact(s))
  for (const s of stems) {
    const w = s.split(' ')
    if (w.length === 2) out.push(`${w[1]}, ${w[0]}`)
  }
  return out
}

export type SearchVariants = { name: string[]; breed: string[] }

export function searchVariants(q: string | null | undefined): SearchVariants {
  const cleaned = cleanQuery(q)
  if (!cleaned) return { name: [], breed: [] }

  const key = compact(cleaned)
  const entry = ENTRY_BY_KEY.get(normalizeBreedText(cleaned).replace(/ /g, ''))
  const stems = NICKNAMES[key] ?? (entry ? stemsOf(entry) : null)
  // A known breed word searches the breed text by its synonyms; anything else searches the typed text as it is.
  const breed = stems ? spellings(stems) : spellings([cleaned])
  return { name: [cleaned], breed: [...new Set(breed)].slice(0, MAX_VARIANTS) }
}

/** PostgREST `or` filter for the dogs tab, or null when nothing searchable was typed. */
export function dogSearchFilter(q: string | null | undefined): string | null {
  const { name, breed } = searchVariants(q)
  // Values are double-quoted so the commas in "shepherd, german" stay inside the value; no value contains a quote.
  const conditions = [...name.map((v) => `name.ilike."%${v}%"`), ...breed.map((v) => `breed.ilike."%${v}%"`)]
  return conditions.length ? conditions.join(',') : null
}
