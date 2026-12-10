import { requireAuthContext } from '@/lib/auth-context'
import { redirect, notFound } from 'next/navigation'
import EditDogForm from './edit-form'
import ResendAlertsButton from './resend-alerts-button'
import EuthanasiaCountdown from '@/components/euthanasia-countdown'
import StatusBadge from '@/components/status-badge'
import { fetchDog, fetchDogAlertsWithRescue } from '@/lib/data/dog-profile'
import { ALERT_STATUS, alertStatusLabel } from '@/lib/alert-status'
import { formatAge } from '@/lib/format-age'
import PageHeader from '@/components/ui/page-header'

export default async function EditDogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { org } = await requireAuthContext()


  const { data: dog } = await fetchDog(id)

  if (!dog) notFound()
  if (!org || org.type !== 'shelter' || org.id !== dog.shelter_id) redirect('/dashboard')

  const { data: alerts } = await fetchDogAlertsWithRescue(id)

  return (
    <div className="min-h-screen">
      <PageHeader
        title={dog.name}
        sub={`${dog.breed}${dog.mix ? ' mix' : ''} · ${formatAge(dog.age_years)}${dog.sex ? ` · ${dog.sex}` : ''}`}
        actions={<StatusBadge status={dog.status || 'available'} euthanasiaDate={dog.euthanasia_date} />}
      />

      <main className="max-w-7xl mx-auto py-8 px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2">
            <EditDogForm dog={dog} />
          </div>
          <div className="space-y-6">
            {dog.euthanasia_date && <EuthanasiaCountdown euthanasiaDate={dog.euthanasia_date} />}
            <div className="bg-card border-2 border-ink overflow-hidden">
              <div className="px-5 py-4 border-b border-line/40 flex items-center justify-between">
                <h3 className="text-sm font-[900] text-ink uppercase tracking-widest">Rescue Alerts</h3>
                <span className="text-[10px] font-bold bg-ink text-amber px-2 py-1 border border-line/40">
                  {alerts?.length || 0} sent
                </span>
              </div>
              <ResendAlertsButton dogId={dog.id} />
              <div className="divide-y divide-line/40">
                {alerts && alerts.length > 0 ? (
                  alerts.map((alert: { id: string; status: string; sent_at: string | null; organizations: { name: string; city: string; state: string } | null }) => (
                    <div key={alert.id} className="px-5 py-4">
                      <div className="flex items-center justify-between mb-1">
                        <p className="font-bold text-ink text-sm">{alert.organizations?.name}</p>
                        <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                          alert.status === ALERT_STATUS.RESPONDED ? 'bg-card-alt text-green' :
                          alert.status === ALERT_STATUS.DECLINED ? 'bg-card-alt text-muted' :
                          'bg-ink text-amber'
                        }`}>
                          {alertStatusLabel(alert.status)}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {alert.organizations?.city}, {alert.organizations?.state} · {alert.sent_at ? new Date(alert.sent_at).toLocaleDateString() : ''}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="px-5 py-8 text-center text-sm text-muted italic">No alerts sent yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
