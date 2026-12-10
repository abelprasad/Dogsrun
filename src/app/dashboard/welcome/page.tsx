import { redirect } from 'next/navigation'
import { requireAuthContext, dashboardPathFor } from '@/lib/auth-context'
import WelcomeChecklist from './welcome-checklist'
import PageHeader from '@/components/ui/page-header'

export default async function WelcomePage() {
  const { supabase, org, isAdmin } = await requireAuthContext()

  if (!org) redirect(dashboardPathFor(org, isAdmin))

  let hasDogs = false
  if (org.type === 'shelter') {
    const { count } = await supabase
      .from('dogs')
      .select('id', { count: 'exact', head: true })
      .eq('shelter_id', org.id)
    hasDogs = (count ?? 0) > 0
  }

  let hasCriteria = false
  if (org.type === 'rescue') {
    const { count } = await supabase
      .from('rescue_criteria')
      .select('id', { count: 'exact', head: true })
      .eq('rescue_id', org.id)
    hasCriteria = (count ?? 0) > 0
  }

  const dashboardHref = dashboardPathFor(org, isAdmin)

  if ((org.type === 'shelter' && hasDogs) || (org.type === 'rescue' && hasCriteria)) {
    redirect(dashboardHref)
  }

  return (
    <div className="min-h-screen">
      <PageHeader eyebrow="Getting started" title="Welcome to DOGSRUN" sub="Follow the steps below to get your organization set up." />

      <main className="max-w-7xl mx-auto py-12 px-8">
        <WelcomeChecklist
          orgType={org.type}
          orgId={org.id}
          approvalStatus={org.approval_status}
          hasDogs={hasDogs}
          hasCriteria={hasCriteria}
          dashboardHref={dashboardHref}
        />
      </main>
    </div>
  )
}
