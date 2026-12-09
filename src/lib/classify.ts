/**
 * Deterministic dog classifier (pure, no I/O). Plan: vault DOGSRUN/PLAN-dog-classification.
 *
 * Internal data-quality fields only: nothing here is shown to visitors. The raw `breed` text and the `mix`
 * flag are never changed; these four values are derived from them (and from weight and age).
 *
 * Multi-breed text ("A and B", Shelterluv's secondary breed joined with "and") is classified by its FIRST
 * component: the primary breed. The `mix` flag already says it is a mix; we never invent a second group.
 */
import { BREEDS, BREED_GROUPS, MIXED_BREED_NAME, UNKNOWN_BREED_NAME, type BreedGroup } from './breeds'

export { BREED_GROUPS, type BreedGroup }
export const SIZE_CLASSES = ['small', 'medium', 'large', 'xlarge', 'unknown'] as const
export const AGE_GROUPS = ['puppy', 'young', 'adult', 'senior', 'unknown'] as const
export type SizeClass = (typeof SIZE_CLASSES)[number]
export type AgeGroup = (typeof AGE_GROUPS)[number]

export type Classification = {
  breed_canonical: string
  breed_group: BreedGroup
  size_class: SizeClass
  age_group: AgeGroup
}

export type ClassifyInput = {
  breed?: string | null
  mix?: boolean | null
  weight_lbs?: number | null
  age_years?: number | null
}

const MIXED_WORDS = /^(mixed breed|mix|mixed|cross|crossbreed|cross breed|mutt|mixed breed dog)$/
const UNKNOWN_WORDS = /^(|unknown|unknown breed|n\/a|na|none|not available|unspecified|other)$/
const MIX_WORD = /\b(mix|mixed|cross|crossbreed)\b/g

const LOOKUP = new Map<string, { name: string; group: BreedGroup }>()
for (const b of BREEDS) {
  for (const key of [b.name, ...b.aliases]) LOOKUP.set(normalizeBreedText(key), { name: b.name, group: b.group })
}

/** Lowercase; drop parentheticals and apostrophes; keep letters, digits and commas; one space between words. */
function simplify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9,/]+/g, ' ')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .replace(/^[ ,]+|[ ,]+$/g, '')
}

/** Normalised lookup key: simplified, mix words removed, commas turned into spaces. */
export function normalizeBreedText(raw: string): string {
  return simplify(raw).replace(MIX_WORD, ' ').replace(/[,/]/g, ' ').replace(/\s+/g, ' ').trim()
}

function titleCase(text: string): string {
  const small = new Set(['de', 'of', 'the', 'and', 'la', 'du'])
  return text.split(' ').map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}

function breedOf(raw: string | null | undefined): { name: string; group: BreedGroup } {
  const simple = simplify(typeof raw === 'string' ? raw : '')
  if (UNKNOWN_WORDS.test(simple)) return { name: UNKNOWN_BREED_NAME, group: 'unknown' }
  if (MIXED_WORDS.test(simple)) return { name: MIXED_BREED_NAME, group: 'mixed' }

  // Primary breed = first real component of "A and B" / "A/B" ("Mix / Terrier, Pit Bull" -> the terrier).
  const components = simple.split(/ and |\//).map((c) => c.trim()).filter((c) => c && !MIXED_WORDS.test(c))
  if (components.length === 0) return { name: MIXED_BREED_NAME, group: 'mixed' }
  const cleaned = components[0].replace(MIX_WORD, ' ').replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '')
  if (UNKNOWN_WORDS.test(cleaned)) return { name: UNKNOWN_BREED_NAME, group: 'unknown' }

  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean)
  const candidates = [parts.join(' ')]
  if (parts.length >= 2) candidates.push(`${parts[1]} ${parts[0]}`) // "Retriever, Labrador" -> "labrador retriever"
  for (const key of candidates) {
    const hit = LOOKUP.get(key)
    if (hit) return hit
  }
  // Unmapped: keep a cleaned title-case version (inverted if "Noun, Modifier"), group unknown. Never guess.
  return { name: titleCase(candidates[parts.length >= 2 ? 1 : 0]), group: 'unknown' }
}

/** under 25 small, 25 to under 50 medium, 50 to under 90 large, 90 and over xlarge; null/invalid/zero unknown. */
export function sizeClassOf(weightLbs: number | null | undefined): SizeClass {
  if (typeof weightLbs !== 'number' || !Number.isFinite(weightLbs) || weightLbs <= 0) return 'unknown'
  if (weightLbs < 25) return 'small'
  if (weightLbs < 50) return 'medium'
  if (weightLbs < 90) return 'large'
  return 'xlarge'
}

/** Under 12 months (rounded months) puppy, 1 to under 3 years young, 3 to under 8 adult, 8 and over senior. */
export function ageGroupOf(ageYears: number | null | undefined): AgeGroup {
  if (typeof ageYears !== 'number' || !Number.isFinite(ageYears) || ageYears < 0) return 'unknown'
  if (Math.round(ageYears * 12) < 12) return 'puppy'
  if (ageYears < 3) return 'young'
  if (ageYears < 8) return 'adult'
  return 'senior'
}

export function classifyDog(input: ClassifyInput): Classification {
  const { name, group } = breedOf(input.breed)
  return {
    breed_canonical: name,
    breed_group: group,
    size_class: sizeClassOf(input.weight_lbs),
    age_group: ageGroupOf(input.age_years),
  }
}
