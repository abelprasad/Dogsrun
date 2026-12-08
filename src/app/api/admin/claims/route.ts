import { NextRequest, NextResponse } from 'next/server'
import { getAdminUser } from '@/lib/auth-context'
import { supabaseAdmin } from '@/lib/supabase-server'
import { OPEN_CLAIM_STATUSES } from '@/lib/claims'

// Admin decision on a claim. Approving moves the stub's dogs to the claiming organization (one transaction in
// transfer_claimed_shelter). The steps are ordered so a click can be repeated safely: if the transfer fails after
// the claim is marked approved, the next click re-runs only the transfer.
export async function POST(req: NextRequest) {
  const { user, isAdmin } = await getAdminUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { claim_id, action } = await req.json().catch(() => ({}))
  if (typeof claim_id !== 'string' || !['approve', 'reject'].includes(action)) {
    return NextResponse.json({ error: 'claim_id and action (approve|reject) required' }, { status: 400 })
  }
  const decidedBy = user.email ?? 'admin'
  const now = new Date().toISOString()

  const { data: claim } = await supabaseAdmin
    .from('claims')
    .select('id, status, unclaimed_shelter_id, org_id')
    .eq('id', claim_id)
    .maybeSingle()
  if (!claim) return NextResponse.json({ error: 'Claim not found' }, { status: 404 })

  const stubId = claim.unclaimed_shelter_id as string

  if (action === 'reject') {
    if (claim.status === 'approved') {
      return NextResponse.json({ error: 'An approved claim cannot be rejected' }, { status: 409 })
    }
    await supabaseAdmin.from('claims')
      .update({ status: 'rejected', decided_by: decidedBy, decided_at: now })
      .eq('id', claim.id)
    // One open claim left alone is no longer a dispute.
    const { data: open } = await supabaseAdmin.from('claims').select('id')
      .eq('unclaimed_shelter_id', stubId).in('status', [...OPEN_CLAIM_STATUSES])
    if (open?.length === 1) await supabaseAdmin.from('claims').update({ status: 'pending' }).eq('id', open[0].id)
    return NextResponse.json({ success: true, status: 'rejected' })
  }

  // approve
  if (!['pending', 'disputed', 'approved'].includes(claim.status)) {
    return NextResponse.json({ error: `A ${claim.status} claim cannot be approved` }, { status: 409 })
  }
  if (!claim.org_id) {
    return NextResponse.json({ error: 'The claiming organization no longer exists' }, { status: 409 })
  }

  const [{ data: stub }, { data: org }] = await Promise.all([
    supabaseAdmin.from('unclaimed_shelters').select('source_status, claimed_at').eq('id', stubId).maybeSingle(),
    supabaseAdmin.from('organizations').select('type, approval_status, is_active').eq('id', claim.org_id).maybeSingle(),
  ])
  if (!stub) return NextResponse.json({ error: 'Listing not found' }, { status: 404 })
  if (stub.claimed_at) {
    return NextResponse.json({ success: true, status: 'approved', skipped: true, message: 'Already claimed' })
  }
  if (stub.source_status !== 'approved') {
    return NextResponse.json({ error: 'Approve the listing source first (it is not approved)' }, { status: 409 })
  }
  if (!org || org.type !== 'shelter' || org.approval_status !== 'approved' || org.is_active === false) {
    return NextResponse.json({ error: 'Approve the shelter organization first (it is not an approved, active shelter)' }, { status: 409 })
  }

  if (claim.status !== 'approved') {
    const { error } = await supabaseAdmin.from('claims')
      .update({ status: 'approved', decided_by: decidedBy, decided_at: now })
      .eq('id', claim.id)
    if (error) return NextResponse.json({ error: 'Could not approve the claim' }, { status: 500 })
  }

  const { data: moved, error: transferError } = await supabaseAdmin.rpc('transfer_claimed_shelter', {
    p_unclaimed_shelter_id: stubId,
    p_org_id: claim.org_id,
  })
  if (transferError) {
    console.error('Claim transfer failed:', transferError.message)
    return NextResponse.json({ error: `Claim approved but the transfer failed: ${transferError.message}. Click Approve again to retry.` }, { status: 500 })
  }

  await supabaseAdmin.from('claims')
    .update({ status: 'rejected', decided_by: decidedBy, decided_at: now, notes: 'Another claim was approved' })
    .eq('unclaimed_shelter_id', stubId)
    .neq('id', claim.id)
    .in('status', [...OPEN_CLAIM_STATUSES])

  return NextResponse.json({ success: true, status: 'approved', dogs_moved: moved })
}
