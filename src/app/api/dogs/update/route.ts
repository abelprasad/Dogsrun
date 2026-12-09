import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabase-server'
import { VALID_DOG_STATUSES } from '@/lib/dog-status'
import { classifyDog } from '@/lib/classify'
import { REQUIRED_DOG_FIELD_ERRORS } from '@/lib/dog-form'

const EDITABLE_DOG_FIELDS = [
  'name',
  'breed',
  'mix',
  'age_years',
  'weight_lbs',
  'sex',
  'color',
  'state',
  'description',
  'photo_url',
  'parvo',
  'tripod',
  'blind',
  'other_issues',
  'other_issues_notes',
  'euthanasia_date',
  'intake_date',
  'status',
  'needs_rescue',
  'needs_rescue_note',
  'needs_rescue_by',
] as const

const VALID_SEXES = new Set(['male', 'female', 'unknown'])

export async function POST(req: NextRequest) {
  try {
    const supabaseAuth = await createSupabaseServerClient()
    const { data: { user } } = await supabaseAuth.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const { dog_id, ...updateFields } = body

    if (!dog_id) {
      return NextResponse.json({ error: 'dog_id is required' }, { status: 400 })
    }


    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('id, approval_status')
      .eq('id', user.id)
      .single()

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 403 })
    }
    if (org.approval_status !== 'approved') {
      return NextResponse.json(
        { error: 'Your shelter account is awaiting approval. You can edit dogs once it is approved.', code: 'awaiting_approval' },
        { status: 403 },
      )
    }

    const { data: dog } = await supabaseAdmin
      .from('dogs')
      .select('shelter_id, breed, weight_lbs, age_years')
      .eq('id', dog_id)
      .single()

    if (!dog || dog.shelter_id !== org.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const updates: Record<string, unknown> = {}
    for (const field of EDITABLE_DOG_FIELDS) {
      if (field in updateFields) updates[field] = updateFields[field]
    }

    // Mandatory fields can never be blanked: name, breed and state, when sent, must be non-empty text (trimmed).
    for (const field of ['name', 'breed', 'state'] as const) {
      if (field in updates) {
        const value = typeof updates[field] === 'string' ? (updates[field] as string).trim() : ''
        if (!value) return NextResponse.json({ error: `${field} is required`, fieldErrors: { [field]: REQUIRED_DOG_FIELD_ERRORS[field] } }, { status: 400 })
        updates[field] = value
      }
    }
    if ('sex' in updates && typeof updates.sex === 'string' && !VALID_SEXES.has(updates.sex)) {
      return NextResponse.json({ error: 'Invalid sex value' }, { status: 400 })
    }
    if ('status' in updates) {
      if (typeof updates.status !== 'string' || !VALID_DOG_STATUSES.has(updates.status)) {
        return NextResponse.json({ error: 'Invalid status value' }, { status: 400 })
      }
    }
    if ('age_years' in updates) {
      const age = updates.age_years ? Number(updates.age_years) : null
      if (age !== null && (!Number.isFinite(age) || age < 0)) {
        return NextResponse.json({ error: 'Invalid age_years value' }, { status: 400 })
      }
      updates.age_years = age
    }
    if ('weight_lbs' in updates) {
      const weight = updates.weight_lbs ? Number(updates.weight_lbs) : null
      if (weight !== null && (!Number.isFinite(weight) || weight < 0)) {
        return NextResponse.json({ error: 'Invalid weight_lbs value' }, { status: 400 })
      }
      updates.weight_lbs = weight
    }
    if ('needs_rescue' in updates) {
      if (typeof updates.needs_rescue !== 'boolean') {
        return NextResponse.json({ error: 'Invalid needs_rescue value' }, { status: 400 })
      }
      // The note and deadline only mean something while the dog is flagged.
      if (!updates.needs_rescue) {
        updates.needs_rescue_note = null
        updates.needs_rescue_by = null
      }
    }
    if ('needs_rescue_note' in updates && updates.needs_rescue_note !== null) {
      if (typeof updates.needs_rescue_note !== 'string' || updates.needs_rescue_note.length > 500) {
        return NextResponse.json({ error: 'Invalid needs_rescue_note value' }, { status: 400 })
      }
      updates.needs_rescue_note = updates.needs_rescue_note.trim() || null
    }
    if ('needs_rescue_by' in updates && updates.needs_rescue_by !== null) {
      if (typeof updates.needs_rescue_by !== 'string' || Number.isNaN(Date.parse(updates.needs_rescue_by))) {
        return NextResponse.json({ error: 'Invalid needs_rescue_by value' }, { status: 400 })
      }
    }
    if ('color' in updates && updates.color !== null && !Array.isArray(updates.color)) {
      return NextResponse.json({ error: 'Invalid color value' }, { status: 400 })
    }

    // Internal classification: derived on the server from the merged breed/weight/age, never accepted from the
    // request body (it is not in EDITABLE_DOG_FIELDS).
    if ('breed' in updates || 'weight_lbs' in updates || 'age_years' in updates) {
      Object.assign(updates, classifyDog({
        breed: ('breed' in updates ? updates.breed : dog.breed) as string | null,
        weight_lbs: ('weight_lbs' in updates ? updates.weight_lbs : dog.weight_lbs) as number | null,
        age_years: ('age_years' in updates ? updates.age_years : dog.age_years) as number | null,
      }))
    }

    const { error } = await supabaseAdmin
      .from('dogs')
      .update(updates)
      .eq('id', dog_id)

    if (error) {
      console.error('Error updating dog:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Update API Error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
