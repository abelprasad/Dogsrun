/**
 * Petango-embed shelters. One entry per shelter; the lead wires this list into registry.ts / waves.ts on merge.
 * Each shelter's authkey lives in env PETANGO_AUTHKEY_<KEY_UPPERCASE_UNDERSCORE> (see petango.ts), never in code.
 */
import type { SourceEntry } from '../registry'
import { createPetangoAdapter, type PetangoConfig } from './petango'

export type PetangoSourceEntry = SourceEntry & {
  platform: 'petango'
  meta: { city: string; state: string; websiteUrl: string }
}

function petangoSource(
  config: PetangoConfig,
  meta: PetangoSourceEntry['meta'],
): PetangoSourceEntry {
  return {
    key: config.source,
    platform: 'petango',
    meta,
    create: (limits) => createPetangoAdapter(config, { maxDetailFetches: limits?.maxDetailFetches }),
  }
}

export const PETANGO_SOURCES: readonly PetangoSourceEntry[] = [
  // Verified 2026-12-08: list page returns 97 dogs, authkey read from https://www.barcs.org/adopt-dogs.
  petangoSource(
    { source: 'barcs-petango', shelterName: 'BARCS (Baltimore Animal Rescue & Care Shelter)' },
    { city: 'Baltimore', state: 'MD', websiteUrl: 'https://www.barcs.org/adopt-dogs' },
  ),
  // UNVERIFIED: awanj.org answered a Cloudflare challenge (HTTP 403) on 2026-12-08, so its authkey was never read
  // and this entry has not run. Set PETANGO_AUTHKEY_AWANJ_PETANGO once the shelter shares its key.
  petangoSource(
    { source: 'awanj-petango', shelterName: 'Animal Welfare Association (NJ)' },
    { city: 'Voorhees', state: 'NJ', websiteUrl: 'https://www.awanj.org/adopt-a-pet/dogs/' },
  ),
  petangoSource(
    { source: 'luzerne-petango', shelterName: 'SPCA of Luzerne County' },
    { city: 'Wilkes-Barre', state: 'PA', websiteUrl: 'https://www.spcaluzernecounty.org/adoption/available-pets/dogs.html' },
  ),
  petangoSource(
    { source: 'aacspca-petango', shelterName: 'SPCA of Anne Arundel County' },
    { city: 'Annapolis', state: 'MD', websiteUrl: 'https://aacspca.org/adoptable-animal-search/' },
  ),
  petangoSource(
    { source: 'fairfaxcounty-petango', shelterName: 'Fairfax County Animal Shelter' },
    { city: 'Fairfax', state: 'VA', websiteUrl: 'https://www.fairfaxcounty.gov/animalservices/adopt-dog' },
  ),
  petangoSource(
    { source: 'bentoncounty-petango', shelterName: 'Benton County Canine Shelter' },
    { city: 'Kennewick', state: 'WA', websiteUrl: 'https://www.bentoncountywa.gov/services/public_services/canine_shelter/adoptions.php' },
  ),
  petangoSource(
    { source: 'pawmetto-petango', shelterName: 'Pawmetto Lifeline' },
    { city: 'Columbia', state: 'SC', websiteUrl: 'https://pawmettolifeline.org/adoption/adopt-a-dog/' },
  ),
  petangoSource(
    { source: 'rochester-petango', shelterName: 'Rochester Animal Services' },
    { city: 'Rochester', state: 'NY', websiteUrl: 'https://www.cityofrochester.gov/departments/department-recreation-and-human-services-drhs/adopt-dog' },
  ),
]
