import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabase-server'
import { validateCriteriaStates } from '@/lib/criteria-validation'

const VALID_SEX = new Set(['any', 'male', 'female'])
const BOOLEAN_FIELDS = ['accepts_mixes', 'accepts_parvo', 'accepts_tripod', 'accepts_blind', 'accepts_other'] as const
const LIST_FIELDS = ['breeds', 'colors', 'age_ranges', 'size_classes'] as const

function isStringList(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(s => typeof s === 'string')
}

// Saves the signed-in rescue's matching criteria. Only these fields are read from the body; rescue_id is always the
// caller's own id.
export async function POST(req: NextRequest) {
  try {
    const supabaseAuth = await createSupabaseServerClient()
    const { data: { user } } = await supabaseAuth.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, type')
      .eq('id', user.id)
      .maybeSingle()
    if (!org || org.type !== 'rescue') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    let body: Record<string, unknown>
    try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

    const statesError = validateCriteriaStates(body)
    if (statesError) return NextResponse.json({ error: statesError, fieldErrors: { states_served: statesError } }, { status: 400 })

    for (const f of LIST_FIELDS) {
      if (body[f] != null && !isStringList(body[f])) return NextResponse.json({ error: `Invalid ${f} value` }, { status: 400 })
    }
    for (const f of BOOLEAN_FIELDS) {
      if (typeof body[f] !== 'boolean') return NextResponse.json({ error: `Invalid ${f} value` }, { status: 400 })
    }
    if (typeof body.sex_preference !== 'string' || !VALID_SEX.has(body.sex_preference)) {
      return NextResponse.json({ error: 'Invalid sex_preference value' }, { status: 400 })
    }

    const list = (f: (typeof LIST_FIELDS)[number]) => (body[f] as string[] | null | undefined) ?? []
    const { error } = await supabaseAdmin.from('rescue_criteria').upsert({
      rescue_id: org.id,
      breeds: list('breeds'),
      colors: list('colors').length > 0 ? list('colors') : null,
      age_ranges: list('age_ranges').length > 0 ? list('age_ranges') : null,
      size_classes: list('size_classes').length > 0 ? list('size_classes') : null,
      sex_preference: body.sex_preference,
      accepts_mixes: body.accepts_mixes,
      states_served: body.states_served, // empty only when all_states was ticked (validated above)
      is_active: true,
      accepts_parvo: body.accepts_parvo,
      accepts_tripod: body.accepts_tripod,
      accepts_blind: body.accepts_blind,
      accepts_other: body.accepts_other,
    }, { onConflict: 'rescue_id' })

    if (error) {
      console.error('Error saving criteria:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Criteria save API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
