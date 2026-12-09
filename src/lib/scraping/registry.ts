/**
 * Known scrape sources. Add a shelter here (one entry) instead of copying an
 * adapter. `create` returns a fresh adapter; options are adapter-specific
 * limits (page / detail caps).
 */
import type { ShelterAdapter } from './types'
import { ACCT_CONFIG, ACCT_SOURCE } from './adapters/acct'
import { PSPCA_SOURCE, PspcaPetangoAdapter } from './adapters/pspca'
import { PETANGO_SOURCES } from './adapters/petango-sources'
import { createShelterluvAdapter, type ShelterluvConfig } from './adapters/shelterluv'

export type SourceLimits = { maxPages?: number; maxDetailFetches?: number }

/** Public facts used when the shelter's stub is first created (shown on its public listing). */
export type SourceMeta = { city: string; state: string; websiteUrl: string }

export type SourceEntry = {
  key: string
  platform: 'shelterluv' | 'petango'
  meta: SourceMeta
  create: (limits?: SourceLimits) => ShelterAdapter
}

// Wave 1 Shelterluv shelters. The shelter ID is the `GID` in the shelter's own embed code (verified 2026-12-08 on
// the shelters' public adopt pages). idPattern is the wrong-shelter guard; each prefix was read from a real dry
// run (2026-12-08: PAWS 21 dogs, Maryland SPCA 36 dogs, count checks ok).
export const PAWS_PHILLY_CONFIG: ShelterluvConfig = {
  source: 'paws-philly-shelterluv',
  shelterName: 'PAWS Philadelphia',
  shelterId: 14408,
  idPattern: /^PHLP-A-\d+$/,
}
export const MDSPCA_CONFIG: ShelterluvConfig = {
  source: 'mdspca-shelterluv',
  shelterName: 'Maryland SPCA',
  shelterId: 40863,
  idPattern: /^MDSP-A-\d+$/,
}

export const SOURCES: readonly SourceEntry[] = [
  {
    key: PAWS_PHILLY_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Philadelphia', state: 'PA', websiteUrl: 'https://phillypaws.org' },
    create: (limits) => createShelterluvAdapter(PAWS_PHILLY_CONFIG, limits),
  },
  {
    key: MDSPCA_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Baltimore', state: 'MD', websiteUrl: 'https://mdspca.org' },
    create: (limits) => createShelterluvAdapter(MDSPCA_CONFIG, limits),
  },
  {
    key: ACCT_SOURCE,
    platform: 'shelterluv',
    meta: { city: 'Philadelphia', state: 'PA', websiteUrl: 'https://acctphilly.org' },
    create: (limits) => createShelterluvAdapter(ACCT_CONFIG, limits),
  },
  {
    key: PSPCA_SOURCE,
    platform: 'petango',
    meta: { city: 'Philadelphia', state: 'PA', websiteUrl: 'https://pspca.org' },
    create: (limits) => new PspcaPetangoAdapter(limits),
  },
  ...PETANGO_SOURCES,
]

export function getSource(key: string): SourceEntry | undefined {
  return SOURCES.find((entry) => entry.key === key)
}
