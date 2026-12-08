# Petango: can one generic adapter list adoptable dogs by account id?

Research only; nothing built. Evidence is limited to what the PSPCA adapter
(`src/lib/scraping/adapters/pspca.ts`) and `docs/scraping-sources.md` already
record. No new Petango URLs were fetched for this note.

## What PSPCA actually uses

| Thing | Evidence | Shelter-agnostic? |
| --- | --- | --- |
| Public detail page `https://ws.petango.com/webservices/adoptablesearch/wsAdoptableAnimalDetails.aspx?id=<petId>` | Fetched without any auth key (verified Nov 11, 2026). Returns a label/value table: Animal ID, Species, Breed, Age, Gender, Size, Color, Spayed/Neutered, Site, Location. | Yes in shape: it takes only an animal id, no account id. **Unknown** whether it works for any shelter's animal (only PSPCA ids were tried). |
| Photos `g.petango.com/photos/846/...` | 846 is PSPCA's Petango account number; it appears only in photo paths. | The account id shows up here, but photo URLs are not a list. |
| Animal list | **Not from Petango.** PSPCA's own WordPress site (`pspca.org/adopt/?animal-type=dog&location=...`) renders the list; the Petango id comes from the `Pet ID` field on each `pspca.org/animals/<slug>/` page. | No. This part is PSPCA-specific WordPress. |

## Answer

- **Confirmed:** the per-animal detail page is public, keyless, and keyed by
  animal id only. A generic "read one Petango animal" function is plausible
  (PSPCA's `fetchDog` already does exactly this).
- **Not confirmed (unknown):** whether Petango exposes an adoptable-animals
  **list** for an account id without an auth key. PSPCA never needed one, so
  nothing in this repo tests it. The `wsAdoptableAnimalDetails.aspx` path sits
  under `webservices/adoptablesearch/`, which suggests a sibling list
  endpoint exists, but that is a guess from the URL, not evidence.
- **Unknown:** whether such a list endpoint, if it exists, needs the
  per-shelter auth key (the PSPCA notes only say the *detail* page does not),
  what query parameters select dogs, and whether it reports a total count.
- **Unknown:** whether other Petango shelters embed their list on their own
  site the way PSPCA does, which would make each one a custom scraper again.

## What would settle it (not done; needs approval to fetch)

1. Find the shelter-facing Petango search/list widget URL for a shelter that
   uses Petango (the page that PSPCA-style sites embed), check its network
   calls once, and see whether an account id (or auth key) is a query param.
2. Try one other Petango shelter's animal id on the detail page.

Until then a generic Petango adapter would have to take a shelter-specific
list source (like PSPCA's WordPress pager) plus the generic detail reader.
