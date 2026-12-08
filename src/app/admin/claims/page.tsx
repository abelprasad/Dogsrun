import { supabaseAdmin } from '@/lib/supabase-server'
import ClaimActions from './claim-actions'

interface ClaimRow {
  id: string
  status: string
  claimant_name: string | null
  claimant_email: string
  domain_match: boolean | null
  created_at: string
  decided_by: string | null
  unclaimed_shelter_id: string
  unclaimed_shelters: { name: string; website_url: string | null; city: string | null; state: string | null; source_status: string; claimed_at: string | null } | null
  organizations: { name: string; approval_status: string; is_active: boolean | null } | null
}

const STATUS_TONE: Record<string, string> = {
  pending: 'bg-[#c08a3e] text-[#140a08]',
  disputed: 'bg-[#a8583f] text-white',
  approved: 'bg-[#2f6b4a] text-white',
  rejected: 'bg-white/10 text-[#f8f1e8]/60',
}

export default async function AdminClaimsPage() {
  const { data } = await supabaseAdmin
    .from('claims')
    .select('*, unclaimed_shelters(name, website_url, city, state, source_status, claimed_at), organizations(name, approval_status, is_active)')
    .order('created_at', { ascending: false })
    .limit(100)
  const claims = (data ?? []) as ClaimRow[]

  const open = claims.filter(c => c.status === 'pending' || c.status === 'disputed')
  const decided = claims.filter(c => c.status === 'approved' || c.status === 'rejected')

  const dogCounts = new Map<string, number>()
  await Promise.all(open.map(async c => {
    const { count } = await supabaseAdmin
      .from('dogs').select('id', { count: 'exact', head: true }).eq('unclaimed_shelter_id', c.unclaimed_shelter_id)
    dogCounts.set(c.unclaimed_shelter_id, count ?? 0)
  }))

  return (
    <div className="min-h-screen bg-[#0b140e] text-[#f8f1e8]">
      <header className="border-b border-white/10 px-5 pb-8 pt-10 sm:px-10 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-[11px] font-black uppercase tracking-[0.3em] text-[#c08a3e]">DOGSRUN · admin</p>
          <h1 className="mt-4 text-4xl font-black uppercase tracking-tight">Claims <span className="text-[#c08a3e]">queue.</span></h1>
          <p className="mt-3 text-sm text-[#f8f1e8]/55">
            A shelter asks to take over a listing made from its public page. Approving moves the listing&apos;s dogs into the
            shelter&apos;s account. Two competing claims freeze until you approve one. Nothing is emailed from here.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-5 py-10 sm:px-10 lg:px-16">
        <section>
          <p className="mb-4 text-[11px] font-black uppercase tracking-[0.28em] text-[#f8f1e8]/45">Needs a decision ({open.length})</p>
          {open.length === 0 ? (
            <p className="border border-white/10 p-6 text-sm text-[#f8f1e8]/50">No open claims.</p>
          ) : (
            <div className="space-y-3">
              {open.map(c => (
                <div key={c.id} className="border border-white/10 bg-[#122016] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-lg font-black">{c.unclaimed_shelters?.name ?? 'Unknown listing'}
                        <span className="ml-3 text-xs font-bold text-[#f8f1e8]/45">
                          {[c.unclaimed_shelters?.city, c.unclaimed_shelters?.state].filter(Boolean).join(', ')} · {dogCounts.get(c.unclaimed_shelter_id) ?? 0} dogs
                        </span>
                      </p>
                      <p className="mt-1 text-sm text-[#f8f1e8]/70">
                        Claimed by <strong>{c.organizations?.name ?? c.claimant_name ?? 'unknown'}</strong> ({c.claimant_email})
                      </p>
                      <p className="mt-1 text-xs text-[#f8f1e8]/50">
                        Listing site: {c.unclaimed_shelters?.website_url ?? 'none on record'} · Email domain match:{' '}
                        <strong className={c.domain_match ? 'text-[#7ddba3]' : c.domain_match === false ? 'text-[#c98a7a]' : ''}>
                          {c.domain_match === null ? 'cannot tell' : c.domain_match ? 'yes' : 'no'}
                        </strong>
                        {' · '}Organization: {c.organizations?.approval_status ?? 'missing'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] ${STATUS_TONE[c.status] ?? ''}`}>{c.status}</span>
                      <ClaimActions claimId={c.id} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <p className="mb-4 text-[11px] font-black uppercase tracking-[0.28em] text-[#f8f1e8]/45">Decided ({decided.length})</p>
          <div className="divide-y divide-white/10 border border-white/10">
            {decided.map(c => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>{c.unclaimed_shelters?.name ?? 'Unknown listing'} → {c.organizations?.name ?? c.claimant_name ?? 'unknown'}</span>
                <span className="flex items-center gap-3 text-xs text-[#f8f1e8]/50">
                  {c.decided_by ?? ''}
                  <span className={`px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] ${STATUS_TONE[c.status] ?? ''}`}>{c.status}</span>
                </span>
              </div>
            ))}
            {decided.length === 0 && <p className="p-5 text-sm text-[#f8f1e8]/50">Nothing decided yet.</p>}
          </div>
        </section>
      </main>
    </div>
  )
}
