import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireAuthContext } from '@/lib/auth-context'
import CriteriaForm from './criteria-form'
import PageHeader from '@/components/ui/page-header'
import { ADMIN_EMAIL } from '@/lib/constants'
import { supabaseAdmin } from '@/lib/supabase-server'
import { PUBLIC_VISIBLE_STATUSES } from '@/lib/dog-status'

export default async function CriteriaPage() {
  const { supabase, org } = await requireAuthContext()

  if (!org || org.type !== 'rescue') redirect('/dashboard')

  const { data: criteria } = await supabase
    .from('rescue_criteria')
    .select('*')
    .eq('rescue_id', org.id)
    .maybeSingle()

  // Same dog set the digest matches against; only needed for the "All states" warning.
  const { count } = await supabaseAdmin.from('public_dogs').select('id', { count: 'exact', head: true }).in('status', PUBLIC_VISIBLE_STATUSES)

  return (
    <div className="min-h-screen bg-cream">
      {/* Header */}
      <PageHeader
        eyebrow="Rescue Portal"
        title="Matching Criteria"
        sub="Define which dogs your rescue organization can support."
      />

      <main className="max-w-4xl mx-auto py-10 px-8">
        <CriteriaForm initialCriteria={criteria} availableDogCount={count} />
        {!criteria && (
          <p className="mt-8 text-center text-xs text-muted uppercase tracking-[0.24em] font-bold">
            Need help? Contact <Link href={`mailto:${ADMIN_EMAIL}`} className="text-ink hover:text-amber-text transition-colors">{ADMIN_EMAIL}</Link>
          </p>
        )}
      </main>
    </div>
  )
}
