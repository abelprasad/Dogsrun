import { CONTACT_EMAIL, SITE_URL } from '@/lib/constants'
import { escapeHtml, sanitizeSubject } from '@/lib/html'
import { supabaseAdmin } from '@/lib/supabase-server'
import { sendEmail } from '@/lib/resend'

interface InterestAlert {
  dogs: { id: string; name: string; shelter_id: string | null }
  organizations: { name: string; email: string }
  rescue_id: string
}

/**
 * Emails the shelter that a rescue responded "interested" to an alert.
 * `viaEmailMatch` selects the longer copy used by the legacy /api/respond endpoint.
 */
export async function notifyShelterOfInterest(alert: InterestAlert, { viaEmailMatch = false } = {}) {
  const dog = alert.dogs
  const rescue = alert.organizations

  // A dog listed from public info has no organization and no account to email. Record the request instead of
  // dropping it; the "Ask about this dog" email to the shelter's public contact is sent by the outreach step
  // (needs the sender, footer address and STOP handling decided), which reads rescue_requests where
  // shelter_emailed_at is null. ponytail: record only, no email until the outreach step exists.
  if (!dog.shelter_id) {
    const { error } = await supabaseAdmin
      .from('rescue_requests')
      .upsert({ dog_id: dog.id, rescue_id: alert.rescue_id }, { onConflict: 'dog_id,rescue_id', ignoreDuplicates: true })
    if (error) throw error
    return
  }

  const { data: shelter } = await supabaseAdmin
    .from('organizations')
    .select('name, email')
    .eq('id', dog.shelter_id)
    .single()

  if (!shelter) {
    console.error('notifyShelterOfInterest: shelter not found for dog', dog.id)
    return
  }

  const safeRescueName = escapeHtml(rescue.name)
  const safeRescueEmail = escapeHtml(rescue.email)
  const safeDogName = escapeHtml(dog.name)

  const html = viaEmailMatch ? `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
        <h2 style="color: #c08a3e;">Great news!</h2>
        <p><strong>${safeRescueName}</strong> has expressed interest in <strong>${safeDogName}</strong> via email match.</p>
        <div style="background: #f9f9f9; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0;"><strong>Rescue Contact:</strong> ${safeRescueName}</p>
        <p style="margin: 5px 0 0 0;"><strong>Email:</strong> <a href="mailto:${safeRescueEmail}">${safeRescueEmail}</a></p>
        </div>
        <p>You can view the dog&apos;s profile and alert history on your dashboard:</p>
        <a href="${SITE_URL}/dashboard" style="display: inline-block; background: #c08a3e; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">Go to Dashboard</a>
        <p style="color: #666; font-size: 12px; margin-top: 30px;">This is an automated notification from DOGSRUN.</p>
        </div>
        ` : `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #eee;border-radius:10px;">
            <h2 style="color:#c08a3e;">Great news!</h2>
            <p><strong>${safeRescueName}</strong> has expressed interest in <strong>${safeDogName}</strong>.</p>
            <div style="background:#f9f9f9;padding:15px;border-radius:8px;margin:20px 0;">
              <p style="margin:0;"><strong>Rescue:</strong> ${safeRescueName}</p>
              <p style="margin:5px 0 0;"><strong>Email:</strong> <a href="mailto:${safeRescueEmail}">${safeRescueEmail}</a></p>
            </div>
            <a href="${SITE_URL}/dashboard" style="display:inline-block;background:#c08a3e;color:white;padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:bold;">Go to Dashboard</a>
          </div>
        `

  await sendEmail({
    from: `DOGSRUN <${CONTACT_EMAIL}>`,
    to: shelter.email,
    subject: `${sanitizeSubject(rescue.name)} is interested in ${sanitizeSubject(dog.name)}`,
    html,
  })
}
