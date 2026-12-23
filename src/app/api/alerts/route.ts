import { CONTACT_EMAIL, SITE_URL } from '@/lib/constants'
import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, supabaseAdmin } from '@/lib/supabase-server'
import { escapeHtml, escapeHtmlOrDash, sanitizeSubject } from '@/lib/html'
import { dogMatchesCriteria, type MatchCriteria } from '@/lib/matching'
import { alertsRatelimit, getClientIp } from '@/lib/ratelimit'
import { ALERT_STATUS } from '@/lib/alert-status'
import { sendEmail } from '@/lib/resend'
import { formatAge } from '@/lib/format-age'


interface RescueOrg {
  id: string;
  name: string;
  email: string;
  approval_status: string;
  is_test: boolean;
  is_active: boolean;
}

interface RescueCriteria extends MatchCriteria {
  id: string;
  rescue_id: string;
  organizations: RescueOrg | null;
}

interface ShelterOrg {
  name: string;
  city: string;
  state: string;
  is_test: boolean;
}

interface Match {
  criteria: RescueCriteria;
  org: RescueOrg;
}


export async function POST(req: NextRequest) {
  const alertsRatelimit_result = await alertsRatelimit.limit(getClientIp(req))
  if (!alertsRatelimit_result.success) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }
  // Auth check — only logged-in shelter users or admins can trigger alert matching
  const supabaseAuth = await createSupabaseServerClient()
  const { data: { user } } = await supabaseAuth.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const [{ data: requesterOrg }, { data: adminRow }] = await Promise.all([
    supabaseAdmin
      .from('organizations')
      .select('id, type, approval_status')
      .eq('id', user.id)
      .maybeSingle(),
    supabaseAdmin
      .from('admins')
      .select('id')
      .eq('email', user.email)
      .maybeSingle(),
  ])
  const isAdmin = !!adminRow

  let dog_id: string
  try {
    const body = await req.json()
    dog_id = body.dog_id
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!dog_id) {
    return NextResponse.json({ error: 'dog_id required' }, { status: 400 })
  }

  const { data: dog, error: dogError } = await supabaseAdmin
    .from('dogs')
    .select('*, organizations(name, city, state, is_test)')
    .eq('id', dog_id)
    .single()

  if (dogError || !dog) {
    return NextResponse.json({ error: 'Dog not found' }, { status: 404 })
  }

  // Don't fire real alerts for dogs belonging to test shelters
  const shelterOrg = dog.organizations as ShelterOrg | null
  if (shelterOrg?.is_test) {
    return NextResponse.json({ message: 'Skipped: test shelter dog does not trigger alerts', matches: 0 })
  }

  const canTriggerAlerts = isAdmin ||
    (requesterOrg?.type === 'shelter' &&
      requesterOrg.approval_status === 'approved' &&
      dog.shelter_id === requesterOrg.id)

  if (!canTriggerAlerts) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Instant alerts are for dogs an organization entered by hand, or flagged "needs rescue" (plan decision 7).
  // A dog listed from public info (no owner yet) or synced from a source without the flag goes to the digest only.
  if (!dog.shelter_id || (dog.source && !dog.needs_rescue)) {
    return NextResponse.json({ message: 'Skipped: this dog is covered by the digest, not instant alerts', matches: 0 })
  }

  const { data: criteriaList } = await supabaseAdmin
    .from('rescue_criteria')
    .select('*, organizations(id, name, email, approval_status, is_test, is_active)')
    .eq('is_active', true)
    .eq('organizations.is_active', true)

  const rescueCriteria = (criteriaList ?? []) as RescueCriteria[]
  if (rescueCriteria.length === 0) {
    return NextResponse.json({ message: 'No active rescue criteria found' })
  }

  // Fetch existing alerts for this dog to prevent duplicates. Rows stuck in
  // 'failed' are excluded so the next run can retry the email send.
  const { data: existingAlerts } = await supabaseAdmin
    .from('alerts')
    .select('rescue_id, status')
    .eq('dog_id', dog_id)
    .neq('status', ALERT_STATUS.FAILED)

  const alreadyAlerted = new Set((existingAlerts || []).map((a: { rescue_id: string; status: string }) => a.rescue_id))

  const matches: Match[] = []

  for (const criteria of rescueCriteria) {
    // Embedded filter (no !inner) nulls inactive orgs instead of dropping the row.
    const org = criteria.organizations
    if (!org) continue

    if (org.id === dog.shelter_id) continue
    if (org.approval_status !== 'approved') continue
    if (org.is_test) continue  // Don't send real alerts to test rescue orgs
    if (alreadyAlerted.has(org.id)) continue

    if (dogMatchesCriteria(dog, criteria)) {
      matches.push({ criteria, org })
    }
  }

  if (matches.length === 0) {
    return NextResponse.json({ message: 'No matches found', dog: dog.name })
  }

  const results = await Promise.allSettled(
    matches.map(async ({ criteria, org }) => {
      const shelter = dog.organizations as ShelterOrg

      const specialNeeds = []
      if (dog.parvo) specialNeeds.push('Parvo')
      if (dog.tripod) specialNeeds.push('Tripod / Amputee')
      if (dog.blind) specialNeeds.push('Blind / Vision Impaired')
      if (dog.other_issues) specialNeeds.push(`Other &mdash; &quot;${escapeHtml(dog.other_issues_notes)}&quot;`)

      const specialNeedsRow = specialNeeds.length > 0 ? `
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Special Needs</td>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #dc2626; font-size: 16px; font-weight: 700;">${specialNeeds.join(', ')}</td>
        </tr>
      ` : ''

      const colorRow = dog.color && dog.color.length > 0 ? `
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Color</td>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${dog.color.map((color: string) => escapeHtml(color)).join(', ')}</td>
        </tr>
      ` : ''

      const safeDogName = escapeHtmlOrDash(dog.name)
      const safeBreed = escapeHtmlOrDash(dog.breed)
      const safeState = escapeHtmlOrDash(dog.state)
      const safeSex = escapeHtmlOrDash(dog.sex)
      const safeShelterName = escapeHtmlOrDash(shelter?.name)
      const safeShelterCity = escapeHtml(shelter?.city)
      const safeShelterState = escapeHtml(shelter?.state)

      // Track the send lifecycle: row starts as 'sending' so a crash or a
      // Resend failure never leaves a phantom 'sent' alert behind. Upsert on
      // (dog_id, rescue_id) so retrying a 'failed' row reuses it.
      const { data: alertData, error: alertError } = await supabaseAdmin.from('alerts').upsert({
        dog_id: dog.id,
        rescue_id: org.id,
        criteria_id: criteria.id,
        status: ALERT_STATUS.SENDING,
        sent_at: new Date().toISOString(),
      }, { onConflict: 'dog_id,rescue_id' }).select().single()

      if (alertError || !alertData) throw new Error(`Alert row insert failed: ${alertError?.message ?? 'no row returned'}`)

      try {
        await sendEmail({
        from: `DOGSRUN Alerts <${CONTACT_EMAIL}>`,
        to: org.email,
        subject: `New dog match: ${sanitizeSubject(dog.name ?? 'Unnamed')} (${sanitizeSubject(dog.breed ?? 'Unknown breed')})`,
        html: `
          <div style="background-color: #f9fafb; padding: 32px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;">
            <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e5e7eb; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
              <div style="background-color: #c08a3e; padding: 24px; text-align: center;">
                <span style="color: #ffffff; font-size: 24px; font-weight: 800; letter-spacing: -0.025em;">DOGSRUN</span>
              </div>
              <div style="padding: 32px 40px;">
                <h1 style="color: #111827; font-size: 20px; font-weight: 700; margin-bottom: 24px; text-align: center;">
                  A dog matching your criteria is available
                </h1>
                <p style="color: #4b5563; font-size: 16px; line-height: 24px; margin-bottom: 32px; text-align: center;">
                  A new dog has just been listed by a shelter that matches your rescue organization&apos;s saved matching criteria.
                </p>
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 32px; border-radius: 8px; overflow: hidden; background-color: #fdfaf5;">
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; width: 35%;">Name</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px; font-weight: 700;">${safeDogName}</td>
                  </tr>
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Breed</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${safeBreed}${dog.mix ? ' mix' : ''}</td>
                  </tr>
                  ${colorRow}
                  ${specialNeedsRow}
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Age</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${escapeHtml(formatAge(dog.age_years))}</td>
                  </tr>
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Weight</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${dog.weight_lbs ? `${dog.weight_lbs} lbs` : '—'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Sex</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${safeSex}</td>
                  </tr>
                  <tr>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">State</td>
                    <td style="padding: 12px 16px; border-bottom: 1px solid #f973161a; color: #111827; font-size: 16px;">${safeState}</td>
                  </tr>
                  <tr>
                    <td style="padding: 12px 16px; color: #6b7280; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Shelter</td>
                    <td style="padding: 12px 16px; color: #111827; font-size: 16px;">${safeShelterName}, ${safeShelterCity} ${safeShelterState}</td>
                  </tr>
                </table>
                <div style="text-align: center; margin-bottom: 32px;">
                  <a href="${SITE_URL}/dashboard/rescue"
                     style="background-color: #c08a3e; color: #ffffff; padding: 16px 32px; border-radius: 12px; text-decoration: none; display: inline-block; font-weight: 700; font-size: 16px;">
                    View Match &amp; Respond
                  </a>
                </div>
                <div style="text-align: center;">
                  <a href="${SITE_URL}/dashboard/rescue" style="color: #c08a3e; text-decoration: underline; font-size: 14px; font-weight: 600;">View all matches on your dashboard</a>
                </div>
              </div>
              <div style="background-color: #f9fafb; padding: 24px 40px; border-top: 1px solid #e5e7eb; text-align: center;">
                <p style="color: #9ca3af; font-size: 12px; line-height: 18px; margin: 0;">
                  You received this alert because your rescue organization has active matching criteria on DOGSRUN. To update your criteria, <a href="${SITE_URL}/dashboard/rescue" style="color: #c08a3e; text-decoration: underline;">log in to your rescue portal</a>.
                </p>
              </div>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <p style="color: #d1d5db; font-size: 12px;">&copy; ${new Date().getFullYear()} DOGSRUN. All rights reserved.</p>
            </div>
          </div>
        `,
        })

        const { error: sentError } = await supabaseAdmin.from('alerts').update({ status: ALERT_STATUS.SENT }).eq('id', alertData.id)
        // The email is out, so this is not a failed send: log it and leave the row on 'sending'.
        if (sentError) console.error(`Alert ${alertData.id} sent but not marked sent:`, sentError.message)
      } catch (sendError) {
        const { error: failedError } = await supabaseAdmin.from('alerts').update({ status: ALERT_STATUS.FAILED }).eq('id', alertData.id)
        if (failedError) console.error(`Alert ${alertData.id} not marked failed:`, failedError.message)
        throw sendError
      }
    })
  )

  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      console.error(`Alert failed for dog ${dog.id}, rescue ${matches[i].org.id}:`,
        result.reason instanceof Error ? result.reason.message : result.reason)
    }
  })

  const sent = results.filter(r => r.status === 'fulfilled').length
  const failed = results.filter(r => r.status === 'rejected').length
  const skipped = alreadyAlerted.size
  const message = `Alerts sent: ${sent}, failed: ${failed}${skipped > 0 ? `, skipped (already alerted): ${skipped}` : ''}`

  if (failed > 0) {
    return NextResponse.json({ error: message, message, matches: matches.length, sent, failed }, { status: 502 })
  }

  return NextResponse.json({ message, matches: matches.length, sent, failed })
}
