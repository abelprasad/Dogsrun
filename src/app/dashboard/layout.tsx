import { redirect } from 'next/navigation'
import { requireAuthContext, dashboardPathFor } from '@/lib/auth-context'
import TopBar from '@/components/top-bar'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { org, isAdmin } = await requireAuthContext()

  if (!org) redirect(dashboardPathFor(org, isAdmin))

  return (
    <div className="theme-cream flex flex-1 flex-col bg-cream text-ink">
      <TopBar signedIn orgType={org.type} isAdmin={isAdmin} identity={org.name} />
      {children}
    </div>
  )
}
