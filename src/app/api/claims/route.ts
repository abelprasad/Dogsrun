import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabase-server'
import { claimsRatelimit, getClientIp } from '@/lib/ratelimit'
import { claimDomainMatch, OPEN_CLAIM_STATUSES } from '@/lib/claims'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A signed-in shelter asks to take over a listing made from its public info. Nothing moves here: an admin approves.
export async function POST(req: NextRequest) {
  const limited = await claimsRatelimit.limit(getClientIp(req))
  if (!limited.success) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  const supabaseAuth = await createSupabaseServerClient()
  const { data: { user } } = await supabaseAuth.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('id, name, email, type')
    .eq('id', user.id)
    .maybeSingle()
  if (!org || org.type !== 'shelter') {
    return NextResponse.json({ error: 'Only a registered shelter can claim a listing' }, { status: 403 })
  }

  let stubId: unknown
  try {
    stubId = (await req.json()).unclaimed_shelter_id
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  if (typeof stubId !== 'string' || !UUID.test(stubId)) {
    return NextResponse.json({ error: 'unclaimed_shelter_id required' }, { status: 400 })
  }

  // Only a published (approved) listing that nobody has claimed yet can be claimed.
  const { data: stub } = await supabaseAdmin
    .from('unclaimed_shelters')
    .select('id, website_url, source_status, claimed_at')
    .eq('id', stubId)
    .maybeSingle()
  if (!stub || stub.source_status !== 'approved') {
    return NextResponse.json({ error: 'Listing not found' }, { status: 404 })
  }
  if (stub.claimed_at) {
    return NextResponse.json({ error: 'This listing has already been claimed' }, { status: 409 })
  }

  // Asking twice is harmless: return the claim that already exists.
  const { data: existing } = await supabaseAdmin
    .from('claims')
    .select('id, status')
    .eq('unclaimed_shelter_id', stub.id)
    .eq('org_id', org.id)
    .in('status', ['pending', 'disputed', 'approved'])
    .maybeSingle()
  if (existing) return NextResponse.json({ success: true, status: existing.status, existing: true })

  const claimantEmail = org.email ?? user.email ?? ''
  const { data: claim, error: insertError } = await supabaseAdmin
    .from('claims')
    .insert({
      unclaimed_shelter_id: stub.id,
      org_id: org.id,
      claimant_name: org.name,
      claimant_email: claimantEmail,
      domain_match: claimDomainMatch(claimantEmail, stub.website_url),
      status: 'pending',
    })
    .select('id, status')
    .single()
  if (insertError || !claim) {
    console.error('Claim insert failed:', insertError?.message)
    return NextResponse.json({ error: 'Could not record the claim' }, { status: 500 })
  }

  // Two competing claims freeze until a human decides (plan decision 6). Counting after our own insert means
  // two simultaneous requests both see each other.
  const { data: open } = await supabaseAdmin
    .from('claims')
    .select('id')
    .eq('unclaimed_shelter_id', stub.id)
    .in('status', [...OPEN_CLAIM_STATUSES])
  let status = claim.status
  if ((open?.length ?? 0) > 1) {
    await supabaseAdmin.from('claims').update({ status: 'disputed' }).in('id', open!.map(c => c.id))
    status = 'disputed'
  }

  return NextResponse.json({ success: true, status })
}
