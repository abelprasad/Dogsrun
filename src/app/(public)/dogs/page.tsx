import Image from 'next/image'
import Link from 'next/link'
import { supabaseAdmin } from '@/lib/supabase-server'
import { daysUntilEuthanasia, daysLeftLabel, isDogUrgent } from '@/lib/urgency'
import Pagination from '@/components/ui/pagination'
import Section from '@/components/ui/section'
import Card from '@/components/ui/card'
import BrowseFilters, { type UrgencyFilter } from '@/components/browse-filters'
import { PUBLIC_VISIBLE_STATUSES } from '@/lib/dog-status'
import { parsePageParam } from '@/lib/pagination'
import { countDogOwners, isUuid, safeWebsiteUrl, sortShelters } from './browse-utils'
import { formatAge } from '@/lib/format-age'
import { US_STATE_NAMES } from '@/lib/us-states'
import { dogSearchFilter } from '@/lib/search-terms'

const PAGE_SIZE = 12
const DOG_OWNER_COUNT_PAGE_SIZE = 1000

type Tab = 'dogs' | 'shelters' | 'rescues'

interface OrganizationSummary {
  id: string
  name: string | null
  city: string | null
  state: string | null
}

interface DogCard {
  id: string
  name: string | null
  breed: string | null
  mix: boolean | null
  age_years: number | null
  weight_lbs: number | null
  sex: string | null
  color?: string[] | null
  status: string | null
  euthanasia_date: string | null
  photo_url: string | null
  dogsrun_id: string | null
  organizations: Omit<OrganizationSummary, 'id'> | null
}

// Row shape of the public_dogs view (a dog plus its public owner, organization or unclaimed shelter).
type PublicDogRow = Omit<DogCard, 'organizations'> & {
  owner_name: string | null
  owner_city: string | null
  owner_state: string | null
}

interface ShelterCard extends OrganizationSummary {
  dog_count: number
  kind: 'organization' | 'stub'
  website_url: string | null
}

interface UnclaimedShelterSummary extends OrganizationSummary {
  website_url: string | null
}

interface RescueCriteriaSummary {
  breeds: string[] | null
  states_served: string[] | null
}

interface RescueCard extends OrganizationSummary {
  criteria: RescueCriteriaSummary | null
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'dogs', label: 'Dogs' },
  { key: 'shelters', label: 'Shelters' },
  { key: 'rescues', label: 'Rescues' },
]

const HERO: Record<Tab, { heading: string; sub: string }> = {
  dogs: {
    heading: 'Find the dog before the clock wins.',
    sub: 'Every urgent case in the DOGSRUN network, sorted by time left. Open a profile to see what the shelter needs you to know first.',
  },
  shelters: {
    heading: 'Shelters in the network.',
    sub: 'Verified shelter partners and shelters listed from public adoption pages.',
  },
  rescues: {
    heading: 'Rescues in the network.',
    sub: "Active rescue organizations and the dogs they're ready to take.",
  },
}

function sanitizeQuery(q: string | undefined): string {
  return (q || '').replace(/[%(),]/g, '').trim().slice(0, 60)
}

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string
    page?: string
    state?: string
    q?: string
    urgency?: string
    shelter_id?: string
    unclaimed_shelter_id?: string
  }>
}) {
  const {
    tab: tabParam,
    page: pageParam,
    state: stateParam,
    q: qParam,
    urgency: urgencyParam,
    shelter_id: shelterIdParam,
    unclaimed_shelter_id: unclaimedShelterIdParam,
  } = await searchParams
  const stateFilter = stateParam && stateParam.length === 2 ? stateParam.toUpperCase() : ''
  const tab: Tab = (tabParam === 'shelters' || tabParam === 'rescues') ? tabParam : 'dogs'
  const urgency: UrgencyFilter = urgencyParam === 'urgent' || urgencyParam === 'available' ? urgencyParam : 'all'
  const shelterId = isUuid(shelterIdParam) ? shelterIdParam : null
  const unclaimedShelterId = isUuid(unclaimedShelterIdParam) ? unclaimedShelterIdParam : null
  const hasInvalidOwnerFilter =
    (shelterIdParam !== undefined && !shelterId) ||
    (unclaimedShelterIdParam !== undefined && !unclaimedShelterId)
  const query = sanitizeQuery(qParam)
  const page = parsePageParam(pageParam)
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  const baseParams = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams()
    p.set('tab', tab)
    if (stateFilter) p.set('state', stateFilter)
    if (query) p.set('q', query)
    if (urgency !== 'all') p.set('urgency', urgency)
    if (shelterId) p.set('shelter_id', shelterId)
    if (unclaimedShelterId) p.set('unclaimed_shelter_id', unclaimedShelterId)
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) p.delete(k)
      else p.set(k, v)
    }
    return `/dogs?${p.toString()}`
  }

  // ── Dogs ──────────────────────────────────────────────────────────────────
  let dogs: (DogCard & { _daysLeft: number | null; _urgent: boolean })[] = []
  let dogCount = 0
  let totalPages = 1

  if (tab === 'dogs' && !hasInvalidOwnerFilter) {
    // public_dogs applies the publish rule once: not hidden, and owned by an active non-test organization
    // or by an approved unclaimed shelter. Never query `dogs` directly for public pages.
    let dbQuery = supabaseAdmin
      .from('public_dogs')
      .select('*', { count: 'exact' })
      .order('euthanasia_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (urgency === 'urgent') {
      dbQuery = dbQuery.in('status', PUBLIC_VISIBLE_STATUSES).or('status.eq.urgent,euthanasia_date.not.is.null')
    } else if (urgency === 'available') {
      dbQuery = dbQuery.eq('status', 'available').is('euthanasia_date', null)
    } else {
      dbQuery = dbQuery.in('status', PUBLIC_VISIBLE_STATUSES)
    }

    if (stateFilter) dbQuery = dbQuery.eq('owner_state', stateFilter)
    if (shelterId) dbQuery = dbQuery.eq('shelter_id', shelterId)
    if (unclaimedShelterId) dbQuery = dbQuery.eq('unclaimed_shelter_id', unclaimedShelterId)
    const searchFilter = dogSearchFilter(query)
    if (searchFilter) dbQuery = dbQuery.or(searchFilter)

    const { data, count, error } = await dbQuery
    if (error) console.error('Dogs query failed:', error.message)
    const rows = (data || []) as PublicDogRow[]
    dogs = rows
      .map(({ owner_name, owner_city, owner_state, ...d }) => {
        const daysLeft = daysUntilEuthanasia(d.euthanasia_date)
        return {
          ...d,
          organizations: { name: owner_name, city: owner_city, state: owner_state },
          _daysLeft: daysLeft,
          _urgent: isDogUrgent(d.status, d.euthanasia_date),
        }
      })
      .sort((a, b) => Number(b._urgent) - Number(a._urgent))
    dogCount = count || 0
    totalPages = Math.max(1, Math.ceil(dogCount / PAGE_SIZE))
  }

  // ── Shelters ──────────────────────────────────────────────────────────────
  let shelters: ShelterCard[] = []

  if (tab === 'shelters') {
    let shelterQuery = supabaseAdmin
      .from('organizations')
      .select('id, name, city, state')
      .eq('type', 'shelter')
      .eq('approval_status', 'approved')
      .eq('is_test', false)
      .eq('is_active', true)
      .order('name')
    if (stateFilter) shelterQuery = shelterQuery.eq('state', stateFilter)
    if (query) shelterQuery = shelterQuery.or(`name.ilike.%${query}%,city.ilike.%${query}%`)
    const stubQuery = supabaseAdmin
      .from('unclaimed_shelters')
      .select('id, name, city, state, website_url')
      .eq('source_status', 'approved')
      .is('opted_out_at', null)
      .order('name')
    let filteredStubQuery = stubQuery
    if (stateFilter) filteredStubQuery = filteredStubQuery.eq('state', stateFilter)
    if (query) filteredStubQuery = filteredStubQuery.or(`name.ilike.%${query}%,city.ilike.%${query}%`)

    const [orgResult, stubResult] = await Promise.all([shelterQuery, filteredStubQuery])
    if (orgResult.error) throw new Error(`Shelters query failed: ${orgResult.error.message}`)
    if (stubResult.error) throw new Error(`Public shelter listings query failed: ${stubResult.error.message}`)

    const shelterOrgs = (orgResult.data || []) as OrganizationSummary[]
    const shelterStubs = (stubResult.data || []) as UnclaimedShelterSummary[]
    const ownerRows: { shelter_id: string | null; unclaimed_shelter_id: string | null }[] = []
    const firstOwnerPage = await supabaseAdmin
      .from('public_dogs')
      .select('shelter_id, unclaimed_shelter_id', { count: 'exact' })
      .in('status', PUBLIC_VISIBLE_STATUSES)
      .range(0, DOG_OWNER_COUNT_PAGE_SIZE - 1)
    if (firstOwnerPage.error) throw new Error(`Shelter dog counts query failed: ${firstOwnerPage.error.message}`)
    ownerRows.push(...(firstOwnerPage.data || []))

    for (let from = DOG_OWNER_COUNT_PAGE_SIZE; from < (firstOwnerPage.count || 0); from += DOG_OWNER_COUNT_PAGE_SIZE) {
      const { data, error } = await supabaseAdmin
        .from('public_dogs')
        .select('shelter_id, unclaimed_shelter_id')
        .in('status', PUBLIC_VISIBLE_STATUSES)
        .range(from, from + DOG_OWNER_COUNT_PAGE_SIZE - 1)
      if (error) throw new Error(`Shelter dog counts query failed: ${error.message}`)
      ownerRows.push(...(data || []))
    }

    const ownerCounts = countDogOwners(ownerRows)
    shelters = sortShelters([
      ...shelterOrgs.map(s => ({
        ...s,
        kind: 'organization' as const,
        website_url: null,
        dog_count: ownerCounts.get(s.id) || 0,
      })),
      ...shelterStubs.map(s => ({
        ...s,
        kind: 'stub' as const,
        dog_count: ownerCounts.get(s.id) || 0,
      })),
    ])
  }

  // ── Rescues ───────────────────────────────────────────────────────────────
  let rescues: RescueCard[] = []

  if (tab === 'rescues') {
    let rescueQuery = supabaseAdmin
      .from('organizations')
      .select('id, name, city, state')
      .eq('type', 'rescue')
      .eq('approval_status', 'approved')
      .eq('is_test', false)
      .eq('is_active', true)
      .order('name')
    if (stateFilter) rescueQuery = rescueQuery.eq('state', stateFilter)
    if (query) rescueQuery = rescueQuery.or(`name.ilike.%${query}%,city.ilike.%${query}%`)
    const { data, error } = await rescueQuery
    if (error) console.error('Rescues query failed:', error.message)
    const orgs = (data || []) as OrganizationSummary[]

    const criteria = await Promise.all(
      orgs.map(o =>
        supabaseAdmin
          .from('rescue_criteria')
          .select('breeds, states_served')
          .eq('rescue_id', o.id)
          .eq('is_active', true)
          .maybeSingle()
      )
    )
    rescues = orgs.map((o, i) => ({ ...o, criteria: criteria[i].data as RescueCriteriaSummary | null }))
  }
  // ── State dropdown: only the states that have listings ───────────────────
  // Dogs belong to shelters (organizations or approved unclaimed stubs), so their states cover the dogs' states.
  const stateRows = tab === 'rescues'
    ? [await supabaseAdmin.from('organizations').select('state')
        .eq('type', 'rescue').eq('approval_status', 'approved').eq('is_test', false).eq('is_active', true)]
    : await Promise.all([
        supabaseAdmin.from('organizations').select('state')
          .eq('type', 'shelter').eq('approval_status', 'approved').eq('is_test', false).eq('is_active', true),
        supabaseAdmin.from('unclaimed_shelters').select('state')
          .eq('source_status', 'approved').is('opted_out_at', null),
      ])
  const stateOptions = Array.from(new Set(
    stateRows.flatMap((r) => ((r.data || []) as { state: string | null }[]).map((o) => (o.state || '').toUpperCase()))
  )).filter((code) => code in US_STATE_NAMES)

  const hero = HERO[tab]
  const filtersActive = Boolean(stateFilter || query || urgency !== 'all' || shelterId || unclaimedShelterId)
  const emptyCard = 'px-6 py-16 text-center'
  const resultsLabel = tab === 'dogs' ? `${dogCount} ${dogCount === 1 ? 'dog' : 'dogs'}` : tab === 'shelters' ? `${shelters.length} shelters` : `${rescues.length} rescues`
  const emptyTitle = 'text-sm font-black uppercase tracking-[0.24em] text-amber-text'
  const emptyText = 'mx-auto mt-4 max-w-md text-base leading-7 text-muted'
  const emptyLink =
    'btn-shadow inline-flex min-h-11 items-center border-2 border-amber-text bg-amber px-5 py-2 text-xs font-black uppercase tracking-[0.14em] text-on-amber hover:brightness-95'
  const clearLink = (
    <Link
      href={`/dogs?tab=${tab}`}
      className="btn-shadow mt-8 inline-flex border-2 border-amber-text bg-amber px-6 py-3 text-sm font-black uppercase tracking-[0.14em] text-on-amber hover:brightness-95"
    >
      {tab === 'dogs' ? 'Browse all dogs' : `Show all ${tab}`}
    </Link>
  )

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Hero */}
      <Section tone="page" first className="paws-md">
          <p className="mb-5 flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-green">
            <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
            DOGSRUN Network
          </p>
          <h1 className="max-w-5xl text-[clamp(2.25rem,6vw,4.5rem)] font-black uppercase leading-[0.92] tracking-tight text-green">
            {hero.heading.split('clock')[0]}
            {hero.heading.includes('clock') && <span className="text-rust">clock</span>}
            {hero.heading.includes('clock') && hero.heading.split('clock')[1]}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-muted">{hero.sub}</p>

          {/* Tabs */}
          <div className="mt-8 flex gap-2">
            {TABS.map(t => (
              <Link
                key={t.key}
                href={baseParams({ tab: t.key, page: null })}
                aria-current={tab === t.key ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center border-2 px-4 text-xs font-black uppercase tracking-[0.18em] transition-colors sm:px-6 ${
                  tab === t.key
                    ? 'border-amber-text bg-amber text-on-amber'
                    : 'border-line text-muted hover:border-ink hover:text-ink'
                }`}
              >
                {t.label}
              </Link>
            ))}
          </div>
      </Section>

      {/* Search and filters: their own band above the results */}
      <Section tone="band" compact heavy>
        <BrowseFilters
          tab={tab}
          currentState={stateFilter}
          currentUrgency={urgency}
          currentQuery={query}
          states={stateOptions}
          shelterId={shelterId}
          unclaimedShelterId={unclaimedShelterId}
        />
      </Section>

      {/* Results */}
      <Section tone="page" label={resultsLabel}>
        {tab === 'dogs' && (
          <>
            {dogs.length > 0 ? (
              <>
                <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {dogs.map((dog) => (
                    <li key={dog.id}>
                      <Link
                        href={`/dogs/${dog.id}`}
                        className={`tag-shadow group flex h-full flex-col border-2 border-t-8 bg-card transition before:top-[-7px]! hover:-translate-y-0.5 ${
                          dog._urgent ? 'border-rust' : 'border-ink border-t-green'
                        }`}
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-card-alt">
                          {dog.photo_url ? (
                            <Image
                              src={dog.photo_url}
                              alt={dog.name || 'Dog photo'}
                              fill
                              className="object-cover object-top"
                              unoptimized
                              sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-7xl font-black text-muted">
                              {dog.name?.[0] || 'D'}
                            </div>
                          )}
                          <span className="absolute left-3 top-3 border border-ink bg-kraft px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-ink">
                            Available
                          </span>
                          {dog._urgent && (
                            <span className="absolute right-3 top-3 bg-rust px-2.5 py-1 text-[11px] font-black uppercase tracking-[0.1em] text-white">
                              {daysLeftLabel(dog._daysLeft) || 'Urgent'}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
                          <h2 className="text-2xl font-black uppercase leading-tight tracking-tight text-green">
                            {dog.name || 'Unnamed Dog'}
                          </h2>
                          <p className="mt-1 text-sm text-muted">
                            {dog.breed || 'Breed unknown'}{dog.mix ? ' mix' : ''} · <span className="capitalize">{dog.sex || '—'}</span>
                          </p>
                          <p className="text-sm text-muted">
                            {formatAge(dog.age_years)}{dog.weight_lbs ? ` · ${dog.weight_lbs} lb` : ''}
                          </p>
                          <div className="mt-3 flex items-end justify-between gap-3 text-sm text-muted">
                            <span>
                              {dog.organizations?.name || 'Shelter partner'}
                              {dog.organizations?.state ? ` · ${dog.organizations.state}` : ''}
                            </span>
                            <span className="shrink-0 text-xs font-black uppercase tracking-[0.1em] text-amber-text group-hover:underline">
                              Review →
                            </span>
                          </div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>

              </>
            ) : (
              <Card className={emptyCard}>
                <p className={emptyTitle}>No dogs found</p>
                <p className={emptyText}>
                  No dogs match{' '}
                  {[
                    query && `"${query}"`,
                    stateFilter && `in ${US_STATE_NAMES[stateFilter] ?? stateFilter}`,
                    urgency !== 'all' && `(${urgency} only)`,
                  ].filter(Boolean).join(' ') || 'these filters'}
                  {' '}right now.
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  {stateFilter && (
                    <Link href={baseParams({ state: null, page: null })} className={emptyLink}>Search without the state filter</Link>
                  )}
                  {query && (
                    <Link href={baseParams({ q: null, page: null })} className={emptyLink}>Clear the search</Link>
                  )}
                  <Link href="/dogs?tab=dogs" className={emptyLink}>Show all dogs</Link>
                </div>
              </Card>
            )}
          </>
        )}

        {/* ── Shelters tab ── */}
        {tab === 'shelters' && (
          shelters.length > 0 ? (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {shelters.map((shelter) => {
                const dogsHref = shelter.kind === 'organization'
                  ? `/dogs?tab=dogs&shelter_id=${shelter.id}`
                  : `/dogs?tab=dogs&unclaimed_shelter_id=${shelter.id}`
                const websiteUrl = shelter.kind === 'stub' ? safeWebsiteUrl(shelter.website_url) : null
                return (
                  <li key={`${shelter.kind}-${shelter.id}`}>
                    <article className="tag-shadow h-full border-2 border-t-8 border-ink border-t-green bg-card p-6 pt-8">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-amber text-2xl font-black text-on-amber">
                          {shelter.name?.[0] || 'S'}
                        </div>
                        <span className={`border-2 px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
                          shelter.kind === 'organization'
                            ? 'border-amber-text text-amber-text'
                            : 'border-line text-muted'
                        }`}>
                          {shelter.kind === 'organization' ? 'Verified' : 'Listed from public adoption page'}
                        </span>
                      </div>
                      <h2 className="mt-5 text-2xl font-black tracking-tight text-green">{shelter.name}</h2>
                      {(shelter.city || shelter.state) && (
                        <p className="mt-1 text-sm text-muted">
                          {shelter.city}{shelter.city && shelter.state ? ', ' : ''}{shelter.state}
                        </p>
                      )}
                      {websiteUrl && (
                        <a
                          href={websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-block text-sm font-bold text-link underline underline-offset-4 hover:text-ink-strong"
                        >
                          Visit shelter website ↗
                        </a>
                      )}
                      <div className="mt-6 flex items-end justify-between border-t-2 border-line pt-5">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted">Dogs listed</p>
                          <p className="mt-1 text-4xl font-black text-ink-strong">{shelter.dog_count}</p>
                        </div>
                        <Link
                          href={dogsHref}
                          className="py-2 text-xs font-black uppercase tracking-[0.14em] text-amber-text hover:underline"
                        >
                          View dogs →
                        </Link>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Card className={emptyCard}>
              <p className={emptyTitle}>No shelter partners</p>
              <p className={emptyText}>
                {filtersActive ? 'No shelters match these filters.' : "Shelters appear here once approved by the DOGSRUN team."}
              </p>
              {filtersActive && clearLink}
            </Card>
          )
        )}

        {/* ── Rescues tab ── */}
        {tab === 'rescues' && (
          rescues.length > 0 ? (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rescues.map((rescue) => {
                const breeds: string[] = rescue.criteria?.breeds || []
                const states: string[] = rescue.criteria?.states_served || []
                return (
                  <li key={rescue.id} className="tag-shadow h-full border-2 border-t-8 border-ink border-t-rust bg-card p-6 pt-8">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-rust text-2xl font-black text-white">
                        {rescue.name?.[0] || 'R'}
                      </div>
                      <span className="border-2 border-rust px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-rust">
                        Active rescue
                      </span>
                    </div>
                    <h2 className="mt-5 text-2xl font-black tracking-tight text-green">{rescue.name}</h2>
                    {(rescue.city || rescue.state) && (
                      <p className="mt-1 text-sm text-muted">
                        {rescue.city}{rescue.city && rescue.state ? ', ' : ''}{rescue.state}
                      </p>
                    )}
                    {states.length > 0 && (
                      <div className="mt-5">
                        <p className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-muted">Serves</p>
                        <div className="flex flex-wrap gap-1.5">
                          {states.slice(0, 8).map(s => (
                            <span key={s} className="bg-amber px-2 py-0.5 text-[11px] font-black text-on-amber">{s}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {breeds.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-2 text-[10px] font-black uppercase tracking-[0.22em] text-muted">Breed focus</p>
                        <p className="text-sm text-ink">{breeds.slice(0, 4).join(', ')}{breeds.length > 4 ? ` +${breeds.length - 4}` : ''}</p>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <Card className={emptyCard}>
              <p className={emptyTitle}>No rescue partners</p>
              <p className={emptyText}>
                {filtersActive ? 'No rescues match these filters.' : "Rescues appear here once approved by the DOGSRUN team."}
              </p>
              {filtersActive && clearLink}
            </Card>
          )
        )}
      </Section>

      {/* Pagination: its own strip */}
      {tab === 'dogs' && totalPages > 1 && (
        <Section tone="band" compact>
          <Pagination
            page={page}
            totalPages={totalPages}
            getHref={(p) => baseParams({ page: String(p) })}
            summary={<>Page {page} of {totalPages} · {dogCount} dogs</>}
            className="flex flex-wrap items-center justify-between gap-4"
          />
        </Section>
      )}
    </div>
  )
}
