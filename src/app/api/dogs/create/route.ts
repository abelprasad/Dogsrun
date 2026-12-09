import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabase-server'
import { classifyDog } from '@/lib/classify'
import { validateDogForm } from '@/lib/dog-form'

const VALID_SEXES = new Set(['male', 'female', 'unknown'])

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const bool = (v: unknown) => v === true
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
const dateOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

// Creates a dog for the signed-in, APPROVED shelter. Writes use the service role (RLS blocks browser writes);
// the approval check here mirrors the "Shelters insert own dogs" INSERT policy, which now also requires approval.
export async function POST(req: NextRequest) {
  try {
    const supabaseAuth = await createSupabaseServerClient()
    const { data: { user } } = await supabaseAuth.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, type, approval_status')
      .eq('id', user.id)
      .maybeSingle()
    if (!org || org.type !== 'shelter') {
      return NextResponse.json({ error: 'Only shelters can add dogs' }, { status: 403 })
    }
    if (org.approval_status !== 'approved') {
      return NextResponse.json(
        { error: 'Your shelter account is awaiting approval. You can add dogs once it is approved.', code: 'awaiting_approval' },
        { status: 403 },
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 })

    const name = str(body.name).trim()
    const breed = str(body.breed).trim()
    const state = str(body.state).trim()
    const fieldErrors = validateDogForm({
      name, breed, state,
      age_years: body.age_years === null || body.age_years === undefined ? '' : String(body.age_years),
      weight_lbs: body.weight_lbs === null || body.weight_lbs === undefined ? '' : String(body.weight_lbs),
    })
    if (fieldErrors) return NextResponse.json({ error: 'Please fix the highlighted fields', fieldErrors }, { status: 400 })

    const age_years = num(body.age_years)
    const weight_lbs = num(body.weight_lbs)
    if ((age_years !== null && !Number.isFinite(age_years)) || (weight_lbs !== null && !Number.isFinite(weight_lbs))) {
      return NextResponse.json({ error: 'Invalid age or weight' }, { status: 400 })
    }
    const sex = str(body.sex) || 'unknown'
    if (!VALID_SEXES.has(sex)) return NextResponse.json({ error: 'Invalid sex value' }, { status: 400 })
    if (body.color != null && !(Array.isArray(body.color) && body.color.every((c: unknown) => typeof c === 'string'))) {
      return NextResponse.json({ error: 'Invalid color value' }, { status: 400 })
    }
    const euthanasia_date = dateOrNull(body.euthanasia_date)
    const intake_date = dateOrNull(body.intake_date)
    if ((euthanasia_date && Number.isNaN(Date.parse(euthanasia_date))) || (intake_date && Number.isNaN(Date.parse(intake_date)))) {
      return NextResponse.json({ error: 'Invalid date' }, { status: 400 })
    }

    const { data: dog, error } = await supabaseAdmin
      .from('dogs')
      .insert({
        shelter_id: org.id,
        status: 'available',
        name, breed, state,
        mix: bool(body.mix),
        age_years, weight_lbs, sex,
        color: Array.isArray(body.color) && body.color.length > 0 ? body.color : null,
        description: str(body.description),
        photo_url: typeof body.photo_url === 'string' && body.photo_url ? body.photo_url : null,
        parvo: bool(body.parvo), tripod: bool(body.tripod), blind: bool(body.blind),
        other_issues: bool(body.other_issues),
        other_issues_notes: str(body.other_issues_notes),
        intake_date, euthanasia_date,
        ...classifyDog({ breed, weight_lbs, age_years }),
      })
      .select('id')
      .single()

    if (error || !dog) {
      console.error('Error creating dog:', error)
      return NextResponse.json({ error: 'Could not add the dog. Please try again.' }, { status: 500 })
    }
    return NextResponse.json({ success: true, id: dog.id })
  } catch (err) {
    console.error('Create dog API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
