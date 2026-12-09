export interface DogOwnerIds {
  shelter_id: string | null
  unclaimed_shelter_id: string | null
}

export interface ShelterSortFields {
  kind: 'organization' | 'stub'
  name: string | null
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string | undefined): value is string {
  return value !== undefined && UUID_PATTERN.test(value)
}

export function safeWebsiteUrl(value: string | null): string | null {
  if (!value) return null

  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function countDogOwners(rows: readonly DogOwnerIds[]): Map<string, number> {
  const counts = new Map<string, number>()

  for (const row of rows) {
    const ownerId = row.shelter_id ?? row.unclaimed_shelter_id
    if (ownerId) counts.set(ownerId, (counts.get(ownerId) || 0) + 1)
  }

  return counts
}

export function sortShelters<T extends ShelterSortFields>(shelters: readonly T[]): T[] {
  return [...shelters].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'organization' ? -1 : 1
    return (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
  })
}
