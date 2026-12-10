import Image from 'next/image'
import { redirect } from 'next/navigation'
import { requireAuthContext, dashboardPathFor } from '@/lib/auth-context'
import StatusBadge from '@/components/status-badge'
import ApprovalWall from '@/components/approval-wall'
import { supabaseAdmin } from '@/lib/supabase-server'
import PageHeader from '@/components/ui/page-header'
import Button from '@/components/ui/button'
import { ALERT_STATUS } from '@/lib/alert-status'
import { formatAge } from '@/lib/format-age'

export default async function DashboardPage() {
  const { org, isAdmin } = await requireAuthContext()

  if (!org) redirect(dashboardPathFor(org, isAdmin))
  if (org.type === 'rescue') redirect('/dashboard/rescue')
  if (org.approval_status !== 'approved') return <ApprovalWall org={org} />


  // Single query counted in JS (was 4 separate count queries).
  // L-9: NULL status counts as 'available' to match the page's rendering logic.
  const { data: statusRows } = await supabaseAdmin
    .from('dogs')
    .select('status')
    .eq('shelter_id', org.id)

  const total = statusRows?.length ?? 0
  const available = statusRows?.filter((d) => d.status === 'available' || d.status === null).length ?? 0
  const urgent = statusRows?.filter((d) => d.status === 'urgent').length ?? 0
  const placed = statusRows?.filter((d) => d.status === 'placed' || d.status === 'adopted').length ?? 0
  const { data: recentDogs } = await supabaseAdmin
    .from('dogs')
    .select('*, alerts(status)')
    .eq('shelter_id', org.id)
    .order('created_at', { ascending: false })
    .limit(6)

  return (
    <div className="min-h-screen bg-cream text-ink">
      <PageHeader
        title={org.name}
        sub="Manage your dogs and track rescue interest."
        variant="overview"
      />

      <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
        {/* Stat cards */}
        <div className="mb-10 grid grid-cols-2 gap-px bg-line/40 md:grid-cols-4">
          {[
            { label: 'Total Dogs', value: total ?? 0, color: 'bg-card', textColor: 'text-ink', labelColor: 'text-hint' },
            { label: 'Available', value: available ?? 0, color: 'bg-card', textColor: 'text-ink', labelColor: 'text-hint' },
            { label: 'Urgent', value: urgent ?? 0, color: 'bg-card-alt', textColor: 'text-rust', labelColor: 'text-rust' },
            { label: 'Placed / Adopted', value: placed ?? 0, color: 'bg-card-alt', textColor: 'text-green', labelColor: 'text-green' },
          ].map(({ label, value, color, textColor, labelColor }) => (
            <div key={label} className={`${color} p-6`}>
              <p className={`text-[10px] font-bold uppercase tracking-[0.22em] mb-2 ${labelColor}`}>{label}</p>
              <p className={`text-3xl font-black ${textColor}`}>{value}</p>
            </div>
          ))}
        </div>

        {/* Recent dogs */}
        <div className="mb-6 flex items-center justify-between border-y border-line/40 py-4">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-muted">Recent Dogs</p>
          <Button variant="link" href="/dashboard/dogs" className="text-xs font-bold uppercase tracking-[0.18em]">
            Manage all dogs →
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {recentDogs && recentDogs.length > 0 ? (
            recentDogs.map((dog) => (
              <div key={dog.id} className="flex flex-col overflow-hidden bg-card border-2 border-ink">
                <div className="relative h-36 bg-card-alt overflow-hidden">
                  {dog.photo_url ? (
                    <Image src={dog.photo_url} alt={dog.name} fill className="object-cover" unoptimized />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl font-black text-amber-text">
                      {dog.name?.[0]}
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between mb-1">
                    <h2 className="text-base font-black text-ink">{dog.name}</h2>
                    <StatusBadge status={dog.status || 'available'} euthanasiaDate={dog.euthanasia_date} />
                  </div>
                  <p className="text-xs text-muted mb-2">{dog.breed || 'Unknown breed'} · {formatAge(dog.age_years, 'short')}</p>
                  {(() => {
                    const interested = (dog.alerts || []).filter((a: { status: string }) => a.status === ALERT_STATUS.RESPONDED).length
                    return interested > 0 ? (
                      <p className="text-xs font-black text-green">{interested} rescue{interested !== 1 ? 's' : ''} interested</p>
                    ) : null
                  })()}
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full border border-dashed border-line bg-card px-6 py-20 text-center">
              <p className="text-muted mb-4">No dogs listed yet.</p>
              <Button variant="link" href="/dashboard/dogs/new" className="text-sm font-black uppercase tracking-widest">
                Add your first dog
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
