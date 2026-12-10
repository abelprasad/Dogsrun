import { redirect } from 'next/navigation'
import { requireAuthContext, dashboardPathFor } from '@/lib/auth-context'
import TopBar from '@/components/top-bar'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, org, isAdmin } = await requireAuthContext()

  if (!isAdmin) redirect(dashboardPathFor(org, false))

  return (
    <div className="theme-admin">
      <TopBar signedIn orgType={org?.type ?? null} isAdmin identity={org?.name ?? user.email ?? null} />
      {children}
    </div>
  )
}
