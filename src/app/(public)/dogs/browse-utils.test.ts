import { describe, expect, it } from 'vitest'
import { countDogOwners, isUuid, safeWebsiteUrl, sortShelters } from './browse-utils'

describe('browse utilities', () => {
  it('accepts canonical UUIDs and rejects malformed owner filters', () => {
    expect(isUuid('d2719a6e-3c94-4f61-9a0b-9a6b0f1b3c2d')).toBe(true)
    expect(isUuid('not-a-uuid')).toBe(false)
    expect(isUuid(undefined)).toBe(false)
  })

  it('only links to valid HTTP shelter websites', () => {
    expect(safeWebsiteUrl('https://example.org/adopt')).toBe('https://example.org/adopt')
    expect(safeWebsiteUrl('javascript:alert(1)')).toBeNull()
    expect(safeWebsiteUrl('not a URL')).toBeNull()
  })

  it('counts dogs by their public owner', () => {
    expect(countDogOwners([
      { shelter_id: 'org-1', unclaimed_shelter_id: null },
      { shelter_id: null, unclaimed_shelter_id: 'stub-1' },
      { shelter_id: 'org-1', unclaimed_shelter_id: null },
    ])).toEqual(new Map([['org-1', 2], ['stub-1', 1]]))
  })

  it('sorts verified organizations before public-listing stubs, alphabetically', () => {
    const cards = [
      { kind: 'stub' as const, name: 'Bravo' },
      { kind: 'organization' as const, name: 'zulu' },
      { kind: 'organization' as const, name: 'Alpha' },
    ]

    expect(sortShelters(cards).map(card => card.name)).toEqual(['Alpha', 'zulu', 'Bravo'])
  })
})
