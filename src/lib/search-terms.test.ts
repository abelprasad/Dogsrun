import { describe, expect, it } from 'vitest'
import { cleanQuery, dogSearchFilter, MAX_VARIANTS, searchVariants } from './search-terms'

// Does a pattern from the filter match raw shelter breed text? (ilike %x%, case-insensitive substring)
const hits = (q: string, breed: string) =>
  searchVariants(q).breed.some((v) => breed.toLowerCase().includes(v))

const PIT_SPELLINGS = ['American Pit Bull Terrier', 'Terrier, Pit Bull', 'Pit Bull', 'Pitbull', 'Pit-Bull Terrier mix']

describe('searchVariants', () => {
  it.each(['pitbull', 'pit bull', 'Pit-Bull', 'pittie', 'pitty', 'pit'])('%s finds every pit bull spelling', (q) => {
    for (const breed of PIT_SPELLINGS) expect(hits(q, breed), `${q} vs ${breed}`).toBe(true)
  })

  it('lab finds labrador spellings', () => {
    for (const breed of ['Labrador Retriever', 'Retriever, Labrador', 'Black Lab', 'Labrador']) {
      expect(hits('lab', breed), breed).toBe(true)
    }
  })

  it('gsd finds german shepherd spellings, shepherd finds all shepherds', () => {
    expect(hits('gsd', 'German Shepherd Dog')).toBe(true)
    expect(hits('gsd', 'Shepherd, German')).toBe(true)
    expect(hits('shepherd', 'Australian Shepherd')).toBe(true)
  })

  it('staffy finds both Staffordshire breeds', () => {
    expect(hits('staffy', 'Staffordshire Bull Terrier')).toBe(true)
    expect(hits('staffy', 'American Staffordshire Terrier')).toBe(true)
  })

  it('chi, husky and bully map to breed words', () => {
    expect(hits('chi', 'Chihuahua, Short Coat')).toBe(true)
    expect(hits('husky', 'Siberian Husky')).toBe(true)
    expect(hits('bully', 'American Bully')).toBe(true)
  })

  it('does not match unrelated breeds', () => {
    expect(hits('pitbull', 'Beagle')).toBe(false)
    expect(hits('chi', 'Chinese Crested')).toBe(false)
  })

  it('unknown text is searched as typed, with space variants', () => {
    const v = searchVariants('Golden Doodle')
    expect(v.name).toEqual(['golden doodle'])
    expect(v.breed).toEqual(expect.arrayContaining(['golden doodle', 'golden-doodle', 'goldendoodle']))
  })

  it('a dog name is always searched as typed, even for a nickname', () => {
    expect(searchVariants('chi').name).toEqual(['chi'])
  })

  it('empty or blank input has no variants', () => {
    expect(searchVariants('')).toEqual({ name: [], breed: [] })
    expect(searchVariants('   ')).toEqual({ name: [], breed: [] })
    expect(searchVariants(null)).toEqual({ name: [], breed: [] })
    expect(dogSearchFilter('')).toBeNull()
  })

  it('caps the number of variants', () => {
    for (const q of ['lab', 'pitbull', 'gsd', 'some long unknown breed words here']) {
      expect(searchVariants(q).breed.length).toBeLessThanOrEqual(MAX_VARIANTS)
    }
  })
})

describe('dogSearchFilter (injection safety)', () => {
  it('only the generated structure contains commas, parentheses, quotes, % and underscores', () => {
    const f = dogSearchFilter('pit%bull_,(x)"\\')!
    // Strip the quoted values; what is left must be only ilike clauses joined by commas.
    const stripped = f.replace(/"[^"]*"/g, '""')
    expect(stripped).toMatch(/^(name|breed)\.ilike\.""(,(name|breed)\.ilike\."")*$/)
    for (const value of f.match(/"[^"]*"/g)!) {
      expect(value).toMatch(/^"%[\p{L}\p{N} ,-]+%"$/u)
      expect(value).not.toMatch(/[()_\\]/)
    }
  })

  it('a query of only special characters is no search at all', () => {
    expect(cleanQuery('%,()')).toBe('')
    expect(dogSearchFilter('%,()')).toBeNull()
    expect(dogSearchFilter('%25,(')).not.toMatch(/[()]/)
  })

  it('builds clauses for name and breed', () => {
    const f = dogSearchFilter('pitbull')!
    expect(f).toContain('name.ilike."%pitbull%"')
    expect(f).toContain('breed.ilike."%pit bull%"')
    expect(f).toContain('breed.ilike."%pit-bull%"')
  })
})
