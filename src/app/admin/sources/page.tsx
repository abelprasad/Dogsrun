import { supabaseAdmin } from '@/lib/supabase-server'
import SourceActions from './source-actions'

export const dynamic = 'force-dynamic'

interface Source {
  id: string
  name: string
  city: string | null
  state: string | null
  source: string
  source_status: 'pending_approval' | 'approved' | 'paused' | 'opted_out'
  claimed_at: string | null
  last_ok_at: string | null
  last_run_at: string | null
  last_reported_total: number | null
  consecutive_failures: number
}

interface Run {
  id: string
  source: string
  started_at: string
  status: string
  dogs_seen: number
  dogs_new: number
  dogs_updated: number
  dogs_removed: number
  error: string | null
}

const STATUS_TONE: Record<string, string> = {
  pending_approval: 'bg-[#c08a3e] text-[#140a08]',
  approved: 'bg-[#2f6b4a] text-white',
  paused: 'bg-[#a8583f] text-white',
  opted_out: 'bg-white/10 text-[#f8f1e8]/60',
}

const RUN_TONE: Record<string, string> = {
  ok: 'text-[#7ddba3]',
  failed: 'text-[#c98a7a]',
  blocked: 'text-[#c98a7a]',
  running: 'text-[#c08a3e]',
}

const when = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'never')

// ponytail: 2 queries per source, fine for dozens of sources; move to one grouped query/view past a few hundred.
export default async function AdminSourcesPage() {
  const { data } = await supabaseAdmin
    .from('unclaimed_shelters')
    .select('id, name, city, state, source, source_status, claimed_at, last_ok_at, last_run_at, last_reported_total, consecutive_failures')
    .order('name')
    .limit(500)
  const sources = (data ?? []) as Source[]

  const liveCounts = new Map<string, number>()
  const runs = new Map<string, Run[]>()
  await Promise.all(sources.map(async s => {
    const [{ count }, { data: r }] = await Promise.all([
      supabaseAdmin.from('dogs').select('id', { count: 'exact', head: true })
        .eq('unclaimed_shelter_id', s.id).is('hidden_at', null),
      supabaseAdmin.from('sync_runs')
        .select('id, source, started_at, status, dogs_seen, dogs_new, dogs_updated, dogs_removed, error')
        .eq('source', s.source).order('started_at', { ascending: false }).limit(5),
    ])
    liveCounts.set(s.id, count ?? 0)
    runs.set(s.id, (r ?? []) as Run[])
  }))

  return (
    <div className="min-h-screen bg-[#0b140e] text-[#f8f1e8]">
      <header className="border-b border-white/10 px-5 pb-8 pt-10 sm:px-10 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-[11px] font-black uppercase tracking-[0.3em] text-[#c08a3e]">DOGSRUN · admin</p>
          <h1 className="mt-4 text-4xl font-black uppercase tracking-tight">Scrape <span className="text-[#c08a3e]">sources.</span></h1>
          <p className="mt-3 text-sm text-[#f8f1e8]/55">
            One row per scraped shelter. Pausing stops syncing and takes the shelter&apos;s dogs off the public site; resuming
            puts them back. Pending sources are approved elsewhere. Opted-out and claimed listings cannot be changed here.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-3 px-5 py-10 sm:px-10 lg:px-16">
        {sources.length === 0 && <p className="border border-white/10 p-6 text-sm text-[#f8f1e8]/50">No sources yet.</p>}
        {sources.map(s => {
          const live = liveCounts.get(s.id) ?? 0
          const mismatch = s.last_reported_total !== null && s.last_reported_total !== live
          const controllable = !s.claimed_at && (s.source_status === 'approved' || s.source_status === 'paused')
          return (
            <div key={s.id} className="border border-white/10 bg-[#122016] p-5" data-source={s.source}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-lg font-black">{s.name}
                    <span className="ml-3 text-xs font-bold text-[#f8f1e8]/45">{[s.city, s.state].filter(Boolean).join(', ')}</span>
                  </p>
                  <p className="mt-1 text-xs text-[#f8f1e8]/50">
                    <code>{s.source}</code> · {s.claimed_at ? 'claimed' : 'unclaimed'} · last ok {when(s.last_ok_at)} · last run {when(s.last_run_at)}
                  </p>
                  <p className="mt-1 text-xs text-[#f8f1e8]/50">
                    Live dogs: <strong>{live}</strong> · source reports:{' '}
                    <strong className={mismatch ? 'text-[#c98a7a]' : ''}>{s.last_reported_total ?? 'n/a'}</strong>
                    {' · '}Consecutive failures:{' '}
                    <strong className={s.consecutive_failures > 0 ? 'text-[#c98a7a]' : ''}>{s.consecutive_failures}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-3 py-1 text-[10px] font-black uppercase tracking-[0.2em] ${STATUS_TONE[s.source_status] ?? ''}`}>
                    {s.source_status.replace('_', ' ')}
                  </span>
                  {controllable && <SourceActions sourceId={s.id} status={s.source_status as 'approved' | 'paused'} />}
                </div>
              </div>

              <div className="mt-4 divide-y divide-white/10 border border-white/10 text-xs">
                {(runs.get(s.id) ?? []).map(r => (
                  <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[#f8f1e8]/60">
                    <span className="w-36">{when(r.started_at)}</span>
                    <strong className={`w-16 uppercase ${RUN_TONE[r.status] ?? ''}`}>{r.status}</strong>
                    <span>seen {r.dogs_seen} · new {r.dogs_new} · updated {r.dogs_updated} · removed {r.dogs_removed}</span>
                    {r.error && <span className="text-[#c98a7a]">{r.error}</span>}
                  </div>
                ))}
                {(runs.get(s.id) ?? []).length === 0 && <p className="px-3 py-2 text-[#f8f1e8]/40">No runs recorded.</p>}
              </div>
            </div>
          )
        })}
      </main>
    </div>
  )
}
