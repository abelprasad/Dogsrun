/**
 * Approved waves: the ONLY sources the pipeline may publish by itself.
 *
 * Adding a key here is a decision about a shelter's public listing. It needs Abel's explicit yes, and merging a
 * change to this file into main is that yes (FENCE: first public publish of a scraped shelter, adding each new
 * source). A source that is not listed stays pending_approval no matter how clean its scrape is.
 */
export const APPROVED_WAVES: Record<string, readonly string[]> = {
  'wave-1': [
    'acct-shelterluv',
    'paws-philly-shelterluv',
    'mdspca-shelterluv',
    'barcs-petango',
    'awanj-petango',
  ],
  'wave-2': [
    'luzerne-petango',
    'aacspca-petango',
    'fairfaxcounty-petango',
    'bentoncounty-petango',
    'pawmetto-petango',
    'rochester-petango',
  ],
  'wave-3': [
    'humaneanimalpartners-shelterluv',
    'berksarl-shelterluv',
    'hstb-shelterluv',
    'humanesocietyncfl-shelterluv',
    'houstonhumane-shelterluv',
    'anticruelty-shelterluv',
    'angelcitypits-shelterluv',
  ],
  'wave-4': [
    'highcountry-shelterluv',
    'pawsatlanta-shelterluv',
    'carteretcounty-shelterluv',
    'ashevillehumane-shelterluv',
    'etowahvalley-shelterluv',
    'hstennessee-shelterluv',
    'hswestmi-shelterluv',
  ],
}

export function isApprovedSource(key: string): boolean {
  return Object.values(APPROVED_WAVES).some((keys) => keys.includes(key))
}
