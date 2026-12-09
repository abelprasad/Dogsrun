import { describe, expect, it } from 'vitest'
import { BREEDS } from './breeds'
import { AGE_GROUPS, BREED_GROUPS, SIZE_CLASSES, ageGroupOf, classifyDog, normalizeBreedText, sizeClassOf } from './classify'
import corpus from './__fixtures__/breeds-live.json'

type Row = { breed: string; mix: boolean; n: number; avg_lbs: string | null; avg_age: string | null }
const rows = corpus as Row[]
const run = (r: Row) => classifyDog({
  breed: r.breed, mix: r.mix,
  weight_lbs: r.avg_lbs === null ? null : Number(r.avg_lbs),
  age_years: r.avg_age === null ? null : Number(r.avg_age),
})
const canon = (breed: string, mix = false) => classifyDog({ breed, mix }).breed_canonical

describe('live corpus (183 distinct breed/mix strings)', () => {
  it('has the expected size', () => {
    expect(rows).toHaveLength(183)
    expect(rows.reduce((s, r) => s + r.n, 0)).toBe(1435)
  })

  it.each(rows.map((r) => [`${r.breed} | mix=${r.mix}`, r] as const))('%s maps to allowed values', (_label, r) => {
    const c = run(r)
    expect(c.breed_canonical.trim()).not.toBe('')
    expect(BREED_GROUPS).toContain(c.breed_group)
    expect(SIZE_CLASSES).toContain(c.size_class)
    expect(AGE_GROUPS).toContain(c.age_group)
    if (c.breed_canonical === 'Mixed breed') expect(c.breed_group).toBe('mixed')
    if (c.breed_canonical === 'Unknown') expect(c.breed_group).toBe('unknown')
  })

  it('prints the effect (dogs per group, size, age; largest breeds; unmapped strings)', () => {
    const count = (key: 'breed_group' | 'size_class' | 'age_group') => {
      const m: Record<string, number> = {}
      for (const r of rows) m[run(r)[key]] = (m[run(r)[key]] ?? 0) + r.n
      return m
    }
    const byBreed: Record<string, number> = {}
    const unknownGroup: string[] = []
    for (const r of rows) {
      const c = run(r)
      byBreed[c.breed_canonical] = (byBreed[c.breed_canonical] ?? 0) + r.n
      if (c.breed_group === 'unknown') unknownGroup.push(`${r.n}\t${r.breed} (mix=${r.mix}) -> ${c.breed_canonical}`)
    }
    const top = Object.entries(byBreed).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => `${v}\t${k}`)
    // Size/age here come from the per-string AVERAGE weight/age, so they only sanity-check the mapping.
    process.stdout.write(
      ['', 'breed_group (dogs):', JSON.stringify(count('breed_group')),
        'size_class (dogs, from avg weight):', JSON.stringify(count('size_class')),
        'age_group (dogs, from avg age):', JSON.stringify(count('age_group')),
        'top 20 canonical:', ...top, 'group unknown:', ...unknownGroup, ''].join('\n'),
    )
    expect(Object.keys(byBreed).length).toBeLessThan(rows.length)
  })
})

describe('spelling variants collapse to one canonical name', () => {
  it.each([
    ['pit bull type', 'American Pit Bull Terrier', ['Terrier, American Pit Bull', 'American Pit Bull Terrier', 'Pit Bull Terrier', 'Terrier, Pit Bull', 'Pit Bull Terrier mix', 'American Pit Bull Terrier mix', 'Pit Bull']],
    ['shepherd', 'German Shepherd', ['Shepherd, German', 'German Shepherd', 'German Shepherd Dog', 'German Shepherd Dog mix']],
    ['labrador', 'Labrador Retriever', ['Retriever, Labrador', 'Retriever, Black Labrador', 'Retriever, Yellow Labrador', 'Retriever, Chocolate Labrador', 'Labrador Retriever mix', 'Labrador Retriever']],
    ['husky', 'Siberian Husky', ['Husky', 'Siberian Husky', 'Husky, Siberian', 'Siberian Husky mix']],
    ['cattle dog', 'Australian Cattle Dog', ['Cattle Dog', 'Cattle Dog, Australian (Blue Heeler)', 'Cattle Dog, Australian (Red Heeler)', 'American Blue Heeler', 'Australian Cattle Dog']],
    ['chihuahua', 'Chihuahua', ['Chihuahua', 'Chihuahua - Smooth Coated', 'Chihuahua, Short Coat', 'Chihuahua, Long Coat', 'Chihuahua - Long Haired', 'Chihuahua - Smooth Coated mix']],
    ['malinois', 'Belgian Malinois', ['Malinois, Belgian', 'Malinois', 'Belgian Malinois', 'Shepherd, Belgian Malinois']],
    ['jack russell', 'Jack Russell Terrier', ['Terrier, Jack Russell', 'Terrier, Parson Russell', 'Jack (Parson) Russell Terrier mix']],
    ['pointer', 'German Shorthaired Pointer', ['Pointer, German Shorthaired', 'German Shorthaired Pointer']],
    ['staffordshire bull', 'Staffordshire Bull Terrier', ['Terrier, Staffordshire Bull', 'Staffordshire Bull Terrier', 'Staffordshire Bull Terrier mix']],
    ['am staff', 'American Staffordshire Terrier', ['Terrier, American Staffordshire', 'American Staffordshire Terrier', 'American Staffordshire Terrier mix']],
    ['cane corso', 'Cane Corso', ['Mastiff, Cane Corso', 'Cane Corso']],
    ['yorkshire', 'Yorkshire Terrier', ['Terrier, Yorkshire', 'Terrier, Yorkshire, Yorkie']],
    ['catahoula', 'Catahoula Leopard Dog', ['Catahoula Leopard dog', 'Catahoula Leopard Dog']],
  ])('%s', (_label, expected, spellings) => {
    for (const s of spellings) expect(canon(s), s).toBe(expected)
  })

  it('keeps the two Staffordshire breeds distinct', () => {
    expect(canon('American Staffordshire Terrier')).not.toBe(canon('Staffordshire Bull Terrier'))
  })

  it('maps the pit bull type to the terrier group', () => {
    expect(classifyDog({ breed: 'Terrier, American Pit Bull' }).breed_group).toBe('terrier')
  })
})

describe('special strings', () => {
  it('Mixed Breed -> Mixed breed / mixed (any case, with or without the mix flag)', () => {
    for (const s of ['Mixed Breed', 'mixed breed', 'MIX', 'Mutt', 'Mix / Mixed Breed']) {
      expect(classifyDog({ breed: s, mix: true })).toMatchObject({ breed_canonical: 'Mixed breed', breed_group: 'mixed' })
    }
    expect(classifyDog({ breed: 'Mixed Breed', mix: false }).breed_group).toBe('mixed')
  })

  it('empty, null and Unknown -> Unknown / unknown', () => {
    for (const s of ['', '   ', null, undefined, 'Unknown', 'unknown', 'N/A']) {
      expect(classifyDog({ breed: s })).toMatchObject({ breed_canonical: 'Unknown', breed_group: 'unknown' })
    }
  })

  it('bare group words become group-level names with the right group', () => {
    expect(classifyDog({ breed: 'Terrier' })).toMatchObject({ breed_canonical: 'Terrier (unspecified)', breed_group: 'terrier' })
    expect(classifyDog({ breed: 'Hound', mix: true })).toMatchObject({ breed_canonical: 'Hound (unspecified)', breed_group: 'hound' })
    expect(classifyDog({ breed: 'Shepherd' })).toMatchObject({ breed_canonical: 'Shepherd (unspecified)', breed_group: 'herding' })
    expect(classifyDog({ breed: 'Retriever', mix: true })).toMatchObject({ breed_canonical: 'Retriever (unspecified)', breed_group: 'sporting' })
  })

  it('multi-breed text uses the primary (first) breed', () => {
    expect(canon('Pit Bull Terrier and Presa Canario', true)).toBe('American Pit Bull Terrier')
    expect(canon('Boxer and American Pit Bull Terrier', true)).toBe('Boxer')
    expect(canon('Mix / Terrier, Pit Bull', true)).toBe('American Pit Bull Terrier')
    expect(canon('Terrier, Pit Bull/Mix', true)).toBe('American Pit Bull Terrier')
  })

  it('an unmappable breed keeps a cleaned title-case name with group unknown (never guessed)', () => {
    expect(classifyDog({ breed: 'zorblax HOUND-ish thing' })).toMatchObject({ breed_canonical: 'Zorblax Hound Ish Thing', breed_group: 'unknown' })
    expect(classifyDog({ breed: 'Foo, Bar mix' })).toMatchObject({ breed_canonical: 'Bar Foo', breed_group: 'unknown' })
  })

  it('breeds without a matching group are recognised but group unknown', () => {
    expect(classifyDog({ breed: 'Bulldog, American' })).toMatchObject({ breed_canonical: 'American Bulldog', breed_group: 'unknown' })
    expect(classifyDog({ breed: 'Husky, Alaskan' })).toMatchObject({ breed_canonical: 'Alaskan Husky', breed_group: 'unknown' })
  })

  it('assigns AKC groups', () => {
    const g = (b: string) => classifyDog({ breed: b }).breed_group
    expect(g('Boxer')).toBe('working')
    expect(g('Beagle')).toBe('hound')
    expect(g('Chihuahua')).toBe('toy')
    expect(g('Bulldog')).toBe('non-sporting')
    expect(g('Retriever, Golden')).toBe('sporting')
    expect(g('Collie, Border')).toBe('herding')
    expect(g('Terrier, Yorkshire')).toBe('toy')
  })
})

describe('breed table integrity', () => {
  it('no alias or canonical name points at two different breeds', () => {
    const seen = new Map<string, string>()
    for (const b of BREEDS) {
      for (const key of [b.name, ...b.aliases].map(normalizeBreedText)) {
        const prior = seen.get(key)
        expect(prior === undefined || prior === b.name, `"${key}" -> ${prior} and ${b.name}`).toBe(true)
        seen.set(key, b.name)
      }
    }
  })

  it('every canonical name classifies to itself', () => {
    for (const b of BREEDS) expect(classifyDog({ breed: b.name }).breed_canonical, b.name).toBe(b.name)
  })
})

describe('size thresholds (lb)', () => {
  it.each([
    [null, 'unknown'], [undefined, 'unknown'], [NaN, 'unknown'], [Infinity, 'unknown'], [-5, 'unknown'], [0, 'unknown'],
    [0.1, 'small'], [24.9, 'small'], [25, 'medium'], [49.9, 'medium'], [50, 'large'], [89.9, 'large'], [90, 'xlarge'], [160, 'xlarge'],
  ])('%s -> %s', (w, expected) => {
    expect(sizeClassOf(w as number | null)).toBe(expected)
  })
})

describe('age thresholds (years, via rounded months)', () => {
  it.each([
    [null, 'unknown'], [undefined, 'unknown'], [NaN, 'unknown'], [-0.1, 'unknown'],
    [0, 'puppy'], [0.5, 'puppy'], [0.95, 'puppy'], [11 / 12, 'puppy'], [0.96, 'young'], [1, 'young'], [2.99, 'young'],
    [3, 'adult'], [7.99, 'adult'], [7.96, 'adult'], [8, 'senior'], [14.4, 'senior'],
  ])('%s -> %s', (a, expected) => {
    expect(ageGroupOf(a as number | null)).toBe(expected)
  })
})

describe('robustness', () => {
  it('does not throw on non-string breed values from a request body', () => {
    expect(classifyDog({ breed: 42 as unknown as string })).toMatchObject({ breed_canonical: 'Unknown', breed_group: 'unknown' })
  })
})
