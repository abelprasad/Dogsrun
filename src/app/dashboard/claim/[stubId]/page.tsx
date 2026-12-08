import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAuthContext } from '@/lib/auth-context'
import { supabaseAdmin } from '@/lib/supabase-server'
import ClaimButton from './claim-button'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function ClaimListingPage({ params }: { params: Promise<{ stubId: string }> }) {
  const { stubId } = await params
  const { org } = await requireAuthContext()
  if (!UUID.test(stubId)) notFound()

  // Only a published (approved) listing can be claimed; anything else looks like it does not exist.
  const { data: stub } = await supabaseAdmin
    .from('unclaimed_shelters')
    .select('id, name, city, state, website_url, source_status, claimed_at')
    .eq('id', stubId)
    .maybeSingle()
  if (!stub || stub.source_status !== 'approved') notFound()

  const { data: existing } = org
    ? await supabaseAdmin.from('claims').select('status')
        .eq('unclaimed_shelter_id', stub.id).eq('org_id', org.id).in('status', ['pending', 'disputed', 'approved']).maybeSingle()
    : { data: null }

  const place = [stub.city, stub.state].filter(Boolean).join(', ')

  return (
    <div className="min-h-screen bg-[#f8f1e8]">
      <main className="mx-auto max-w-2xl px-8 py-12">
        <h1 className="text-3xl font-black tracking-tight text-[#13241d]">Claim this listing</h1>
        <div className="mt-6 rounded-lg border border-[#13241d]/15 bg-[#fffaf2] p-6">
          <p className="text-xl font-bold text-[#13241d]">{stub.name}</p>
          {place && <p className="mt-1 text-sm text-[#5d6a64]">{place}</p>}
          {stub.website_url && <p className="mt-1 text-sm text-[#5d6a64]">{stub.website_url}</p>}
          <p className="mt-4 text-sm leading-6 text-[#13241d]/80">
            DOGSRUN lists this shelter&apos;s dogs from its public adoption page. If you run this shelter, claiming the listing
            moves its dogs into your DOGSRUN account so you can edit them and flag dogs that need a rescue. An admin checks
            every claim before anything changes.
          </p>
        </div>

        <div className="mt-6">
          {stub.claimed_at ? (
            <p className="text-sm font-semibold text-[#13241d]">This listing has already been claimed.</p>
          ) : !org ? (
            <p className="text-sm text-[#13241d]">
              Register your shelter first, then come back to this page:{' '}
              <Link className="font-bold underline" href="/register?type=shelter">Register a shelter</Link>
            </p>
          ) : org.type !== 'shelter' ? (
            <p className="text-sm text-[#13241d]">Only a registered shelter account can claim a listing. You are signed in as a rescue.</p>
          ) : (
            <ClaimButton stubId={stub.id} initialStatus={existing?.status ?? null} />
          )}
        </div>
      </main>
    </div>
  )
}
