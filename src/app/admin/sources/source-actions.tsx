'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function SourceActions({ sourceId, status }: { sourceId: string; status: 'approved' | 'paused' }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const action = status === 'approved' ? 'pause' : 'resume'

  async function run() {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/admin/sources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_id: sourceId, action }),
    })
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? `Failed (${res.status})`)
    else router.refresh()
    setBusy(false)
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button type="button" disabled={busy} onClick={run}
        className={`px-4 py-2 text-xs font-black uppercase tracking-[0.18em] disabled:opacity-50 ${
          action === 'pause' ? 'border border-white/25 text-[#f8f1e8]/80' : 'bg-[#c08a3e] text-[#140a08]'}`}>
        {busy ? (action === 'pause' ? 'Pausing…' : 'Resuming…') : action === 'pause' ? 'Pause' : 'Resume'}
      </button>
      {error && <p role="alert" className="max-w-xs text-right text-xs text-[#c98a7a]">{error}</p>}
    </div>
  )
}
