/**
 * Known scrape sources. Add a shelter here (one entry) instead of copying an
 * adapter. `create` returns a fresh adapter; options are adapter-specific
 * limits (page / detail caps).
 */
import type { ShelterAdapter } from './types'
import { ACCT_CONFIG, ACCT_SOURCE } from './adapters/acct'
import { PSPCA_SOURCE, PspcaPetangoAdapter } from './adapters/pspca'
import { createShelterluvAdapter } from './adapters/shelterluv'

export type SourceLimits = { maxPages?: number; maxDetailFetches?: number }

export type SourceEntry = {
  key: string
  platform: 'shelterluv' | 'petango'
  create: (limits?: SourceLimits) => ShelterAdapter
}

export const SOURCES: readonly SourceEntry[] = [
  {
    key: ACCT_SOURCE,
    platform: 'shelterluv',
    create: (limits) => createShelterluvAdapter(ACCT_CONFIG, limits),
  },
  {
    key: PSPCA_SOURCE,
    platform: 'petango',
    create: (limits) => new PspcaPetangoAdapter(limits),
  },
]

export function getSource(key: string): SourceEntry | undefined {
  return SOURCES.find((entry) => entry.key === key)
}
