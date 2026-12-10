import Link from 'next/link'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import { requireAuthContext } from '@/lib/auth-context'
import ApprovalWall from '@/components/approval-wall'
import AlertActions from './alert-actions'
import { daysUntilEuthanasia, daysLeftLabel, isDogUrgent } from '@/lib/urgency'
import { ALERT_STATUS } from '@/lib/alert-status'
import { formatAge } from '@/lib/format-age'

interface Alert {
  id: string
  dog_id: string
  rescue_id: string
  status: string
  sent_at: string
  dogs: {
    id: string
    name: string
    breed: string
    age_years: number | null
    sex: string | null
    photo_url: string | null
    status: string | null
    euthanasia_date: string | null
    organizations: { name: string | null; city: string | null; state: string | null } | null
  } | null
}

function shelterLine(dog: Alert['dogs']) {
  const s = dog?.organizations
  if (!s) return null
  const loc = [s.city, s.state].filter(Boolean).join(', ')
  return [s.name, loc].filter(Boolean).join(' · ')
}

export default async function RescuePortalPage() {
  const { supabase, org } = await requireAuthContext()

  if (!org || org.type !== 'rescue') redirect('/dashboard')
  if (org.approval_status !== 'approved') return <ApprovalWall org={org} />

  const { data: alertsData } = await supabase
    .from('alerts')
    .select('*, dogs(*, organizations(name, city, state))')
    .eq('rescue_id', org.id)
    .order('sent_at', { ascending: false, nullsFirst: false })

  const alerts = ((alertsData || []) as unknown as Alert[])
    .map((a) => ({
      ...a,
      _urgent: isDogUrgent(a.dogs?.status, a.dogs?.euthanasia_date),
      _daysLeft: daysUntilEuthanasia(a.dogs?.euthanasia_date),
    }))
    .sort((a, b) => {
      // Needs-action first, urgent dogs first, newest first
      const aOpen = a.status === ALERT_STATUS.SENT ? 0 : 1
      const bOpen = b.status === ALERT_STATUS.SENT ? 0 : 1
      if (aOpen !== bOpen) return aOpen - bOpen
      if (Number(b._urgent) !== Number(a._urgent)) return Number(b._urgent) - Number(a._urgent)
      return new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime()
    })

  const open = alerts.filter((a) => a.status === ALERT_STATUS.SENT)
  const handled = alerts.filter((a) => a.status !== ALERT_STATUS.SENT)
  const hero = open[0] || null
  const rest = open.slice(1)
  const openUrgentCount = open.filter((a) => a._urgent).length

  return (
    <div className="min-h-screen">
      <header className="border-b-2 border-green bg-band px-5 pb-10 pt-12 sm:px-10 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <p className="flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-green">
            <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-green" />
            Rescue portal · {org.name}
          </p>
          <h1 className="mt-6 max-w-4xl text-[clamp(2.5rem,6vw,5rem)] font-black uppercase leading-[0.88] tracking-tight text-ink-strong">
            Dogs that need <span className="text-amber-text">you.</span>
          </h1>
          {open.length > 0 ? (
            <p className="mt-4 flex items-center gap-3 text-sm font-black uppercase tracking-[0.2em] text-rust">
              <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
              {open.length} awaiting your answer{openUrgentCount > 0 ? ` · ${openUrgentCount} urgent` : ''}
            </p>
          ) : (
            <p className="mt-4 text-sm font-bold uppercase tracking-[0.2em] text-muted">
              All caught up — new matches land here the moment shelters list them.
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-10 sm:px-10 lg:px-16">
        {/* ── HERO: newest match gets the spotlight ── */}
        {hero && hero.dogs && (
          <section className="tag-shadow mb-16 grid overflow-hidden border-2 border-ink bg-card lg:grid-cols-2">
            <div className="relative min-h-[46svh] border-b-2 border-ink lg:border-b-0 lg:border-r-2">
              {hero.dogs.photo_url ? (
                <Image src={hero.dogs.photo_url} alt={hero.dogs.name} fill className="object-cover object-center" unoptimized priority />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-ink text-[10rem] font-black text-amber">
                  {hero.dogs.name?.[0] || 'D'}
                </div>
              )}
            </div>
            <div className="flex flex-col justify-center p-6 sm:p-10">
              <div className="mb-5 flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-2 bg-amber px-4 py-2 text-xs font-black uppercase tracking-[0.2em] text-on-amber">
                  <span className="animate-pulse-dot h-2 w-2 rounded-full bg-on-amber" />
                  New match
                </span>
                {hero._urgent && (
                  <span className="flex items-center gap-2 bg-rust px-4 py-2 text-xs font-black uppercase tracking-[0.2em] text-white">
                    <span className="animate-pulse-dot h-2 w-2 rounded-full bg-white" />
                    {daysLeftLabel(hero._daysLeft) || 'Urgent'}
                  </span>
                )}
              </div>
              <h2 className="text-[clamp(2.5rem,6vw,5rem)] font-black uppercase leading-[0.88] tracking-tight text-ink-strong">
                {hero.dogs.name}
              </h2>
              <p className="mt-3 text-sm font-bold uppercase tracking-[0.22em] text-amber-text">
                {hero.dogs.breed} · {formatAge(hero.dogs.age_years)}{hero.dogs.sex ? ` · ${hero.dogs.sex}` : ''}
              </p>
              {shelterLine(hero.dogs) && (
                <p className="mt-1 text-xs uppercase tracking-[0.2em] text-muted">{shelterLine(hero.dogs)}</p>
              )}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <AlertActions alertId={hero.id} currentStatus={hero.status} large />
                <Link
                  href={`/dogs/${hero.dog_id}`}
                  className="inline-flex items-center justify-center border-2 border-ink px-8 py-3.5 text-sm font-black uppercase tracking-[0.18em] text-ink transition hover:bg-ink hover:text-amber"
                >
                  View full profile
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* ── NEEDS YOUR ANSWER ── */}
        {rest.length > 0 && (
          <section className="mb-20">
            <p className="mb-6 border-b-2 border-line pb-4 text-xs font-black uppercase tracking-[0.28em] text-rust">
              Needs your answer
            </p>
            <div className="space-y-8">
              {rest.map((alert) => {
                const dog = alert.dogs
                return (
                  <div
                    key={alert.id}
                    className={`tag-shadow grid overflow-hidden border-2 bg-card sm:grid-cols-[240px_1fr] ${
                      alert._urgent ? 'border-rust' : 'border-ink'
                    }`}
                  >
                    <Link href={`/dogs/${alert.dog_id}`} className="relative block min-h-[200px] overflow-hidden sm:min-h-[240px]">
                      {dog?.photo_url ? (
                        <Image src={dog.photo_url} alt={dog?.name || 'Dog photo'} fill className="object-cover" unoptimized />
                      ) : (
                        <div className="flex h-full min-h-[200px] w-full items-center justify-center bg-ink text-6xl font-black text-amber">
                          {dog?.name?.[0] || 'D'}
                        </div>
                      )}
                    </Link>
                    <div className="flex flex-col justify-between p-6 sm:p-8">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          {alert._urgent && (
                            <span className="flex items-center gap-2 bg-rust px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-white">
                              <span className="animate-pulse-dot h-2 w-2 rounded-full bg-white" />
                              {daysLeftLabel(alert._daysLeft) || 'Urgent'}
                            </span>
                          )}
                          <span className="text-[10px] font-black uppercase tracking-[0.22em] text-muted">
                            Received {alert.sent_at ? new Date(alert.sent_at).toLocaleDateString() : 'recently'}
                          </span>
                        </div>
                        <h3 className="mt-4 text-4xl font-black uppercase tracking-tight text-ink-strong">
                          <Link href={`/dogs/${alert.dog_id}`} className="transition hover:text-green">
                            {dog?.name || 'Unnamed Dog'}
                          </Link>
                        </h3>
                        <p className="mt-2 text-sm font-bold uppercase tracking-[0.2em] text-amber-text">
                          {dog?.breed || 'Unknown breed'} · {formatAge(dog?.age_years)}
                        </p>
                        {shelterLine(dog) && (
                          <p className="mt-1 text-xs uppercase tracking-[0.2em] text-muted">{shelterLine(dog)}</p>
                        )}
                      </div>
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <AlertActions alertId={alert.id} currentStatus={alert.status} />
                        <Link
                          href={`/dogs/${alert.dog_id}`}
                          className="inline-flex min-h-11 items-center text-xs font-black uppercase tracking-[0.2em] text-link underline underline-offset-4 transition hover:text-ink-strong"
                        >
                          View profile →
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* ── HANDLED: quiet, informational ── */}
        {handled.length > 0 && (
          <section>
            <p className="mb-6 border-b-2 border-line pb-4 text-xs font-black uppercase tracking-[0.28em] text-muted">
              Already handled
            </p>
            <div className="divide-y divide-line/40 border-b-2 border-line">
              {handled.map((alert) => {
                const dog = alert.dogs
                return (
                  <div key={alert.id} className="flex items-center gap-5 py-4">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden bg-ink">
                      {dog?.photo_url ? (
                        <Image src={dog.photo_url} alt={dog?.name || 'Dog photo'} fill className="object-cover" unoptimized />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xl font-black text-amber">
                          {dog?.name?.[0] || 'D'}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/dogs/${alert.dog_id}`} className="block truncate text-lg font-black text-ink-strong hover:text-green">
                        {dog?.name || 'Unnamed Dog'}
                      </Link>
                      <p className="truncate text-xs uppercase tracking-[0.18em] text-muted">
                        {dog?.breed || 'Unknown breed'}
                      </p>
                    </div>
                    <span className={`shrink-0 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] ${
                      alert.status === ALERT_STATUS.RESPONDED ? 'bg-card-alt text-green border border-green' : 'bg-card-alt text-muted border border-line'
                    }`}>
                      {alert.status === ALERT_STATUS.RESPONDED ? 'Interested' : 'Passed'}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {alerts.length === 0 && (
          <div className="tag-shadow border-2 border-dashed border-ink bg-card px-6 py-20 text-center">
            <p className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-text">No matches yet</p>
            <h3 className="mt-4 text-4xl font-black uppercase tracking-tight">The next dog is coming.</h3>
            <p className="mx-auto mt-4 max-w-sm text-sm leading-7 text-muted">
              Make sure your matching criteria are set so urgent cases reach you first.
            </p>
            <Link
              href="/dashboard/criteria"
              className="mt-8 inline-flex bg-amber px-8 py-4 text-sm font-black uppercase tracking-[0.18em] text-on-amber transition hover:brightness-95"
            >
              Set matching criteria
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
