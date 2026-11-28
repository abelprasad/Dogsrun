import { describe, expect, it } from 'vitest'
import { dedupeExact, findFuzzyCandidates } from '../dedup'
import {
  extractPetangoPhotoUrls,
  extractPspcaDescription,
  findNextPageUrl,
  mapPetangoDetail,
  parsePetangoDetailHtml,
  parsePspcaDetailHtml,
  parsePspcaListHtml,
  PSPCA_LIST_URL,
  PSPCA_LOCATION,
} from './pspca'

/**
 * Fixtures are trimmed copies of the real pages fetched Nov 11, 2026:
 * - list: pspca.org/adopt/?animal-type=dog&location=pennsylvania-spca-philadelphia
 * - detail: pspca.org/animals/ace-2/ (Ace, Pet ID 61215860)
 * - petango: ws.petango.com/.../wsAdoptableAnimalDetails.aspx?id=61215860
 *   (public, no auth key needed)
 */
const LIST_HTML = `
<ul class="animals-browse-grid" jx-form-results="true">
<ul jx-form-results-items="true">
<li class="card animal">
  <a href="https://pspca.org/animals/ace-2/" class="card-link">
    <div class="media">
      <img src="https://g.petango.com/photos/846/5f9e5647-7c4e-42e0-ac18-6851845647a2.jpg" alt="Ace" loading="lazy" width="400" height="400">
    </div>
    <span class="in-foster-badge">I&#039;m in a foster home</span>
    <div class="text-and-button">
      <div class="name-and-description">
        <span class="pill small collie-blue location"><svg></svg> Philadelphia</span>
        <h3 class="heading-6" data-wg-notranslate>Ace</h3>
        <p class="small-text">Male | Adult</p>
      </div>
      <span class="btn tertiary">Meet Ace</span>
    </div>
  </a>
</li>
<li class="card animal">
  <a href="https://pspca.org/animals/bobo/" class="card-link">
    <div class="media">
      <img src="https://g.petango.com/photos/846/aaaa0000-0000-0000-0000-000000000000.jpg" alt="Bobo" loading="lazy" width="400" height="400">
    </div>
    <div class="text-and-button">
      <div class="name-and-description">
        <span class="pill small collie-blue location"><svg></svg> Philadelphia</span>
        <h3 class="heading-6" data-wg-notranslate>Bobo</h3>
        <p class="small-text">Male | Senior</p>
      </div>
      <span class="btn tertiary">Meet Bobo</span>
    </div>
  </a>
</li>
<li class="card animal">
  <a href="https://pspca.org/animals/maddy/" class="card-link">
    <div class="media">
      <img src="https://g.petango.com/photos/846/bbbb0000-0000-0000-0000-000000000000.jpg" alt="Maddy" loading="lazy" width="400" height="400">
    </div>
    <div class="text-and-button">
      <div class="name-and-description">
        <span class="pill small collie-blue location"><svg></svg> Lancaster</span>
        <h3 class="heading-6" data-wg-notranslate>Maddy</h3>
        <p class="small-text">Female | Adult</p>
      </div>
      <span class="btn tertiary">Meet Maddy</span>
    </div>
  </a>
</li>
</ul>
</ul>
<link rel="next" href="https://pspca.org/adopt/page/2/" />
`

const DETAIL_HTML = `
<span class="pill large transparent">Philadelphia</span>
<p class="large semibold">Hi, my name is</p>
<div class="single-animal-title-row">
  <h1 class="heading-2 russian-blue" data-wg-notranslate>Ace</h1>
</div>
<div class="single-animal-traits">
  <span class="pill large trait">Adult</span>
</div>
<dl class="single-animal-stats">
  <div class="single-animal-stat"><dt>Pet ID</dt><dd>61215860</dd></div>
  <div class="single-animal-stat"><dt>Animal Type</dt><dd>Dog</dd></div>
  <div class="single-animal-stat"><dt>Sex</dt><dd>Male (Altered)</dd></div>
  <div class="single-animal-stat"><dt>Breed</dt><dd>Mix / Terrier, Pit Bull</dd></div>
  <div class="single-animal-stat"><dt>Weight</dt><dd>52 pounds</dd></div>
  <div class="single-animal-stat"><dt>Color</dt><dd>Tan</dd></div>
</dl>
<img src="https://g.petango.com/photos/846/5f9e5647-7c4e-42e0-ac18-6851845647a2.jpg" alt="Ace">
<img src="https://g.petango.com/photos/846/c4e652e5-0820-442b-b5c4-1e9a633b758d.jpg" alt="Ace">
<img src="https://g.petango.com/photos/846/5f9e5647-7c4e-42e0-ac18-6851845647a2.jpg" alt="Ace">
<div class="container single-animal-description" data-jazzy-scroll="fade-in">
  <div class="single-animal-description-inner">
    <h2 class="heading-3 russian-blue">About <u>Ace</u></h2>
    <div class="content-styles">
      <p>Meet Ace!</p>
      <p>This sweet boy was rescued by our Animal Law Enforcement team, but is ready for his fresh start. He is spending his days in a foster home and is proving just what a great companion he can be.</p>
      <p>If you are interested in adopting, email adoptions@pspca.org. <br />_______________<br />The Pennsylvania SPCA<br />350 E Erie Ave., Philadelphia, PA 19134</p>
    </div>
  </div>
</div>
`

const PETANGO_HTML = `
<table class="detail-table" border="0" cellspacing="0">
  <tr id="trAnimalID">
    <td class="detail-label" align="right"><b>Animal ID</b></td>
    <td class="detail-value"><span id="lblID">61215860</span>&nbsp;</td>
  </tr>
  <tr id="trSpecies">
    <td class="detail-label" align="right"><b>Species</b></td>
    <td class="detail-value"><span id="lblSpecies">Dog</span>&nbsp;</td>
  </tr>
  <tr id="trBreed">
    <td class="detail-label" align="right"><b>Breed</b></td>
    <td class="detail-value"><span id="lbBreed">Terrier, Pit Bull/Mix</span>&nbsp;</td>
  </tr>
  <tr id="trAge">
    <td class="detail-label" align="right"><b>Age</b></td>
    <td class="detail-value"><span id="lbAge">8 years  1 month 20 days</span>&nbsp;</td>
  </tr>
  <tr id="trSex">
    <td class="detail-label" align="right"><b>Gender</b></td>
    <td class="detail-value"><span id="lbSex">Male</span>&nbsp;</td>
  </tr>
  <tr id="trSize">
    <td class="detail-label" align="right"><b>Size</b></td>
    <td class="detail-value"><span id="lblSize">Large</span>&nbsp;</td>
  </tr>
  <tr id="trColor">
    <td class="detail-label" align="right"><b>Color</b></td>
    <td class="detail-value"><span id="lblColor">Tan</span>&nbsp;</td>
  </tr>
  <tr id="trSite">
    <td class="detail-label" align="right"><b>Site</b></td>
    <td class="detail-value"><span id="lblSite">Pennsylvania SPCA-Philadelphia</span>&nbsp;</td>
  </tr>
  <tr id="trLocation">
    <td class="detail-label" align="right"><b>Location</b></td>
    <td class="detail-value"><span id="lblLocation">Foster Care</span>&nbsp;</td>
  </tr>
</table>
<a href="https://g.petango.com/photos/846/5f9e5647-7c4e-42e0-ac18-6851845647a2.jpg">1</a>
<a href="https://g.petango.com/photos/846/8b3b4bf4-b1d0-4af9-b067-b00921a4306e.jpg">2</a>
<p>Meet Ace!</p>
<p>This sweet boy was rescued by our Animal Law Enforcement team, but is ready for his fresh start. He is spending his days in a foster home and is proving just what a great companion he can be.</p>
<p>If you are interested in adopting, email adoptions@pspca.org.</p>
`

describe('parsePspcaListHtml', () => {
  it('returns Philadelphia cards with name, sex/age, slug, and photo', () => {
    const entries = parsePspcaListHtml(LIST_HTML)
    expect(entries).toHaveLength(2)
    expect(entries[0]).toEqual({
      slug: 'ace-2',
      detailUrl: 'https://pspca.org/animals/ace-2/',
      name: 'Ace',
      sexAgeGroup: 'Male | Adult',
      location: PSPCA_LOCATION,
      photoUrl: 'https://g.petango.com/photos/846/5f9e5647-7c4e-42e0-ac18-6851845647a2.jpg',
      inFoster: true,
    })
    expect(entries[1].name).toBe('Bobo')
    expect(entries[1].sexAgeGroup).toBe('Male | Senior')
    expect(entries[1].inFoster).toBe(false)
  })

  it('skips non-Philadelphia cards (Lancaster Maddy is not imported)', () => {
    const entries = parsePspcaListHtml(LIST_HTML)
    expect(entries.map((entry) => entry.name)).not.toContain('Maddy')
  })

  it('dedupes repeat cards by detail URL', () => {
    expect(parsePspcaListHtml(`${LIST_HTML}${LIST_HTML}`)).toHaveLength(2)
  })

  it('returns an empty list when there are no cards', () => {
    expect(parsePspcaListHtml('<ul class="animals-browse-grid"></ul>')).toEqual([])
  })
})

describe('findNextPageUrl', () => {
  it('follows the Yoast rel=next link and re-applies the filters', () => {
    expect(findNextPageUrl(LIST_HTML, PSPCA_LIST_URL)).toBe(
      'https://pspca.org/adopt/page/2/?animal-type=dog&location=pennsylvania-spca-philadelphia',
    )
  })

  it('returns null on the last page (no rel=next)', () => {
    const lastPage = LIST_HTML.replace(
      '<link rel="next" href="https://pspca.org/adopt/page/2/" />',
      '',
    )
    expect(findNextPageUrl(lastPage, PSPCA_LIST_URL)).toBeNull()
  })
})

describe('parsePspcaDetailHtml', () => {
  it('maps Ace: Petango ID, breed/mix, weight, sex, color, photos', () => {
    const dog = parsePspcaDetailHtml(DETAIL_HTML, 'https://pspca.org/animals/ace-2/')
    expect(dog).not.toBeNull()
    expect(dog?.source).toBe('pspca-petango')
    expect(dog?.sourceId).toBe('61215860')
    expect(dog?.sourceUrl).toBe('https://pspca.org/animals/ace-2/')
    expect(dog?.name).toBe('Ace')
    expect(dog?.breed).toBe('Terrier, Pit Bull')
    expect(dog?.mix).toBe(true)
    expect(dog?.weightLbs).toBe(52)
    expect(dog?.sex).toBe('male')
    expect(dog?.color).toEqual(['Tan'])
    expect(dog?.status).toBe('available')
    // PSPCA detail carries no exact age; Petango enrichment fills it.
    expect(dog?.ageYears).toBeNull()
    expect(dog?.intakeDate).toBeNull()
    expect(dog?.euthanasiaDate).toBeNull()
    expect(dog?.description).toContain('sweet boy was rescued')
    expect(dog?.description).not.toContain('Meet Ace!')
    expect(dog?.description).not.toContain('If you are interested')
    // Duplicate photo URL appears twice in the fixture; kept once.
    expect(dog?.photoUrls).toHaveLength(2)
    expect(dog?.photoUrls[0]).toContain('g.petango.com/photos/846/')
  })

  it('returns null for a cat (Animal Type is not Dog)', () => {
    const cat = DETAIL_HTML.replace('<dd>Dog</dd>', '<dd>Cat</dd>')
    expect(parsePspcaDetailHtml(cat, 'https://pspca.org/animals/ace-2/')).toBeNull()
  })

  it('returns null for a non-Philadelphia detail page', () => {
    const lancaster = DETAIL_HTML.replace(
      '<span class="pill large transparent">Philadelphia</span>',
      '<span class="pill large transparent">Lancaster</span>',
    )
    expect(parsePspcaDetailHtml(lancaster, 'https://pspca.org/animals/ace-2/')).toBeNull()
  })

  it('returns null when there is no numeric Pet ID', () => {
    const noId = DETAIL_HTML.replace('<dd>61215860</dd>', '<dd></dd>')
    expect(parsePspcaDetailHtml(noId, 'https://pspca.org/animals/ace-2/')).toBeNull()
  })
})

describe('extractPspcaDescription', () => {
  it('keeps the story paragraph and drops the opener and contact block', () => {
    const description = extractPspcaDescription(DETAIL_HTML)
    expect(description).toContain('sweet boy was rescued')
    expect(description).not.toContain('Meet Ace!')
    expect(description).not.toContain('adoptions@pspca.org')
  })

  it('returns an empty string when there is no description block', () => {
    expect(extractPspcaDescription('<p>Nothing here</p>')).toBe('')
  })
})

describe('extractPetangoPhotoUrls', () => {
  it('dedupes Petango photo URLs', () => {
    expect(extractPetangoPhotoUrls(DETAIL_HTML)).toHaveLength(2)
  })
})

describe('parsePetangoDetailHtml', () => {
  it('maps Ace with the exact age the PSPCA page does not carry', () => {
    const detail = parsePetangoDetailHtml(PETANGO_HTML)
    expect(detail).not.toBeNull()
    expect(detail?.sourceId).toBe('61215860')
    expect(detail?.name).toBe('Ace')
    expect(detail?.breed).toBe('Terrier, Pit Bull/Mix')
    // 8 years + 1 month + 20 days = 8.14 years.
    expect(detail?.ageYears).toBe(8.14)
    expect(detail?.sex).toBe('Male')
    expect(detail?.size).toBe('Large')
    expect(detail?.color).toBe('Tan')
    expect(detail?.site).toBe('Pennsylvania SPCA-Philadelphia')
    expect(detail?.location).toBe('Foster Care')
    expect(detail?.description).toContain('sweet boy was rescued')
    expect(detail?.photoUrls).toHaveLength(2)
  })

  it('returns null when the page has no Animal ID (gone/adopted dog)', () => {
    const gone = PETANGO_HTML.replace('<span id="lblID">61215860</span>', '')
    expect(parsePetangoDetailHtml(gone)).toBeNull()
  })

  it('returns null for a non-dog species', () => {
    const cat = PETANGO_HTML.replace('<span id="lblSpecies">Dog</span>', '<span id="lblSpecies">Cat</span>')
    expect(parsePetangoDetailHtml(cat)).toBeNull()
  })

  it('handles a blank Age in Petango (some dogs have none) without eating the next field', () => {
    const noAge = PETANGO_HTML.replace(
      '<span id="lbAge">8 years  1 month 20 days</span>',
      '<span id="lbAge"></span>',
    )
    const detail = parsePetangoDetailHtml(noAge)
    expect(detail).not.toBeNull()
    expect(detail?.ageYears).toBeNull()
    // The blank must not swallow Gender/Size/Color.
    expect(detail?.sex).toBe('Male')
    expect(detail?.size).toBe('Large')
    expect(detail?.color).toBe('Tan')
  })
})

describe('mapPetangoDetail', () => {
  it('builds a full ScrapedDog from a Petango detail page', () => {
    const detail = parsePetangoDetailHtml(PETANGO_HTML)
    expect(detail).not.toBeNull()
    const dog = mapPetangoDetail(detail!)
    expect(dog?.source).toBe('pspca-petango')
    expect(dog?.sourceId).toBe('61215860')
    expect(dog?.sourceUrl).toContain('ws.petango.com')
    expect(dog?.sourceUrl).toContain('id=61215860')
    expect(dog?.name).toBe('Ace')
    expect(dog?.breed).toBe('Terrier, Pit Bull')
    expect(dog?.mix).toBe(true)
    expect(dog?.ageYears).toBe(8.14)
    expect(dog?.sex).toBe('male')
    // Petango detail carries no weight; that comes from the PSPCA page.
    expect(dog?.weightLbs).toBeNull()
  })

  it('returns null for a nameless record', () => {
    const detail = parsePetangoDetailHtml(PETANGO_HTML)
    expect(detail).not.toBeNull()
    expect(mapPetangoDetail({ ...detail!, name: null })).toBeNull()
  })
})

describe('PSPCA dedup (reuses the shared dedup layer)', () => {
  it('exact-dedupes by (source, Petango ID)', () => {
    const detail = parsePetangoDetailHtml(PETANGO_HTML)
    const dog = mapPetangoDetail(detail!)
    const { unique, duplicates } = dedupeExact([dog!, dog!])
    expect(unique).toHaveLength(1)
    expect(duplicates).toHaveLength(1)
  })

  it('flags a same-name/breed/sex ACCT dog as a cross-source fuzzy candidate', () => {
    const detail = parsePetangoDetailHtml(PETANGO_HTML)
    const dog = mapPetangoDetail(detail!)
    const candidates = findFuzzyCandidates(dog!, [
      {
        id: 'acct-dog-1',
        shelterId: null,
        name: 'Ace',
        breed: 'Terrier, Pit Bull',
        sex: 'male',
        ageYears: 8.14,
        photoUrls: [],
      },
    ])
    expect(candidates).toHaveLength(1)
    expect(candidates[0].existingId).toBe('acct-dog-1')
  })
})
