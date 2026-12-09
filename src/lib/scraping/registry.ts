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
export const HUMANE_ANIMAL_PARTNERS_CONFIG: ShelterluvConfig = {
  source: 'humaneanimalpartners-shelterluv',
  shelterName: 'Humane Animal Partners',
  shelterId: 3534,
  idPattern: /^DEL-A-\d+$/,
}
export const BERKS_ARL_CONFIG: ShelterluvConfig = {
  source: 'berksarl-shelterluv',
  shelterName: 'Animal Rescue League of Berks County',
  shelterId: 1347,
  idPattern: /^ARLB-A-\d+$/,
}
export const HSTB_CONFIG: ShelterluvConfig = {
  source: 'hstb-shelterluv',
  shelterName: 'Humane Society of Tampa Bay',
  shelterId: 5937,
  idPattern: /^HSTB-A-\d+$/,
}
export const HUMANE_SOCIETY_NCFL_CONFIG: ShelterluvConfig = {
  source: 'humanesocietyncfl-shelterluv',
  shelterName: 'Humane Society of North Central Florida',
  shelterId: 817,
  idPattern: /^CHUA-A-\d+$/,
}
export const HOUSTON_HUMANE_CONFIG: ShelterluvConfig = {
  source: 'houstonhumane-shelterluv',
  shelterName: 'Houston Humane Society',
  shelterId: 100000960,
  idPattern: /^HHTX-A-\d+$/,
}
export const ANTI_CRUELTY_CONFIG: ShelterluvConfig = {
  source: 'anticruelty-shelterluv',
  shelterName: 'Anti-Cruelty',
  shelterId: 100000846,
  idPattern: /^ACIL-A-\d+$/,
}
export const ANGEL_CITY_PITS_CONFIG: ShelterluvConfig = {
  source: 'angelcitypits-shelterluv',
  shelterName: 'Angel City Pit Bulls',
  shelterId: 1091,
  idPattern: /^ACPB-A-\d+$/,
}
export const HIGH_COUNTRY_CONFIG: ShelterluvConfig = {
  source: 'highcountry-shelterluv',
  shelterName: 'High Country Humane',
  shelterId: 13575,
  idPattern: /^HCHF-A-\d+$/,
}
export const PAWS_ATLANTA_CONFIG: ShelterluvConfig = {
  source: 'pawsatlanta-shelterluv',
  shelterName: 'PAWS Atlanta',
  shelterId: 13912,
  idPattern: /^PATL-A-\d+$/,
}
export const CARTERET_COUNTY_CONFIG: ShelterluvConfig = {
  source: 'carteretcounty-shelterluv',
  shelterName: 'Carteret County Humane Society',
  shelterId: 100000209,
  idPattern: /^TSNC-A-\d+$/,
}
export const ASHEVILLE_HUMANE_CONFIG: ShelterluvConfig = {
  source: 'ashevillehumane-shelterluv',
  shelterName: 'Asheville Humane Society',
  shelterId: 1579,
  idPattern: /^AHS-A-\d+$/,
}
export const ETOWAH_VALLEY_CONFIG: ShelterluvConfig = {
  source: 'etowahvalley-shelterluv',
  shelterName: 'Etowah Valley Humane Society',
  shelterId: 3951,
  idPattern: /^EVHS-A-\d+$/,
}
export const HUMANE_SOCIETY_TENNESSEE_CONFIG: ShelterluvConfig = {
  source: 'hstennessee-shelterluv',
  shelterName: 'Humane Society of the Tennessee Valley',
  shelterId: 100001653,
  idPattern: /^HSTV-A-\d+$/,
}
export const HUMANE_SOCIETY_WEST_MI_CONFIG: ShelterluvConfig = {
  source: 'hswestmi-shelterluv',
  shelterName: 'Humane Society of West Michigan',
  shelterId: 5968,
  idPattern: /^HSWM-A-\d+$/,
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
  {
    key: HUMANE_ANIMAL_PARTNERS_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Wilmington', state: 'DE', websiteUrl: 'https://www.humaneanimalpartners.org/adopt/dogs/' },
    create: (limits) => createShelterluvAdapter(HUMANE_ANIMAL_PARTNERS_CONFIG, limits),
  },
  {
    key: BERKS_ARL_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Birdsboro', state: 'PA', websiteUrl: 'https://berksarl.org/dogs/' },
    create: (limits) => createShelterluvAdapter(BERKS_ARL_CONFIG, limits),
  },
  {
    key: HSTB_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Tampa/Clearwater', state: 'FL', websiteUrl: 'https://hstb.org/dog-adoption/' },
    create: (limits) => createShelterluvAdapter(HSTB_CONFIG, limits),
  },
  {
    key: HUMANE_SOCIETY_NCFL_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Gainesville', state: 'FL', websiteUrl: 'https://www.humanesocietyncfl.org/adopt/dogs-puppies/' },
    create: (limits) => createShelterluvAdapter(HUMANE_SOCIETY_NCFL_CONFIG, limits),
  },
  {
    key: HOUSTON_HUMANE_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Houston', state: 'TX', websiteUrl: 'https://www.houstonhumane.org/adopt-a-pet/dog-adoptables' },
    create: (limits) => createShelterluvAdapter(HOUSTON_HUMANE_CONFIG, limits),
  },
  {
    key: ANTI_CRUELTY_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Chicago', state: 'IL', websiteUrl: 'https://anticruelty.org/adoptable-backup' },
    create: (limits) => createShelterluvAdapter(ANTI_CRUELTY_CONFIG, limits),
  },
  {
    key: ANGEL_CITY_PITS_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Los Angeles', state: 'CA', websiteUrl: 'https://www.angelcitypits.org/available-dogs' },
    create: (limits) => createShelterluvAdapter(ANGEL_CITY_PITS_CONFIG, limits),
  },
  {
    key: HIGH_COUNTRY_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Flagstaff', state: 'AZ', websiteUrl: 'https://highcountryhumane.org/adopt-dog/' },
    create: (limits) => createShelterluvAdapter(HIGH_COUNTRY_CONFIG, limits),
  },
  {
    key: PAWS_ATLANTA_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Atlanta', state: 'GA', websiteUrl: 'https://www.pawsatlanta.org/adopt/dogs' },
    create: (limits) => createShelterluvAdapter(PAWS_ATLANTA_CONFIG, limits),
  },
  {
    key: CARTERET_COUNTY_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Newport', state: 'NC', websiteUrl: 'https://cchsshelter.com/dogs/' },
    create: (limits) => createShelterluvAdapter(CARTERET_COUNTY_CONFIG, limits),
  },
  {
    key: ASHEVILLE_HUMANE_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Asheville', state: 'NC', websiteUrl: 'https://www.ashevillehumane.org/adopt/dogs-adopt/' },
    create: (limits) => createShelterluvAdapter(ASHEVILLE_HUMANE_CONFIG, limits),
  },
  {
    key: ETOWAH_VALLEY_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Cartersville', state: 'GA', websiteUrl: 'https://etowahvalleyhumane.org/adopt/adoptable-pets/' },
    create: (limits) => createShelterluvAdapter(ETOWAH_VALLEY_CONFIG, limits),
  },
  {
    key: HUMANE_SOCIETY_TENNESSEE_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Knoxville', state: 'TN', websiteUrl: 'https://www.humanesocietytennessee.org/adoptable-pets/' },
    create: (limits) => createShelterluvAdapter(HUMANE_SOCIETY_TENNESSEE_CONFIG, limits),
  },
  {
    key: HUMANE_SOCIETY_WEST_MI_CONFIG.source,
    platform: 'shelterluv',
    meta: { city: 'Grand Rapids', state: 'MI', websiteUrl: 'https://www.hswestmi.org/adoptabledogs' },
    create: (limits) => createShelterluvAdapter(HUMANE_SOCIETY_WEST_MI_CONFIG, limits),
  },
  ...PETANGO_SOURCES,
]

export function getSource(key: string): SourceEntry | undefined {
  return SOURCES.find((entry) => entry.key === key)
}
