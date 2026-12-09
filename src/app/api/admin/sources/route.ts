import { NextRequest, NextResponse } from 'next/server'
import { getAdminUser } from '@/lib/auth-context'
import { supabaseAdmin } from '@/lib/supabase-server'

// Kill switch for a scraped source. Only approved <-> paused; every other transition is refused.
const TRANSITIONS = {
  pause: { from: 'approved', to: 'paused' },
  resume: { from: 'paused', to: 'approved' },
} as const

export async function POST(req: NextRequest) {
  const { user, isAdmin } = await getAdminUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { source_id, action } = await req.json().catch(() => ({}))
  if (typeof source_id !== 'string' || (action !== 'pause' && action !== 'resume')) {
    return NextResponse.json({ error: 'source_id and action (pause|resume) required' }, { status: 400 })
  }
  const { from, to } = TRANSITIONS[action as keyof typeof TRANSITIONS]

  const { data: stub } = await supabaseAdmin
    .from('unclaimed_shelters').select('source_status, claimed_at').eq('id', source_id).maybeSingle()
  if (!stub) return NextResponse.json({ error: 'Source not found' }, { status: 404 })
  if (stub.claimed_at) return NextResponse.json({ error: 'This listing is claimed; its source cannot be paused or resumed' }, { status: 409 })
  if (stub.source_status !== from) {
    return NextResponse.json({ error: `Cannot ${action} a source that is ${stub.source_status} (only ${from} sources can be ${to})` }, { status: 409 })
  }

  // Conditional update: a concurrent change between the read and this write matches no row instead of overwriting.
  const { data: updated, error } = await supabaseAdmin
    .from('unclaimed_shelters').update({ source_status: to })
    .eq('id', source_id).eq('source_status', from).is('claimed_at', null).select('id')
  if (error) return NextResponse.json({ error: 'Could not update the source' }, { status: 500 })
  if (!updated?.length) return NextResponse.json({ error: 'The source changed while you were looking; refresh and try again' }, { status: 409 })

  return NextResponse.json({ success: true, status: to })
}
