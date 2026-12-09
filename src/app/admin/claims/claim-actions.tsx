'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ClaimActions({ claimId }: { claimId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function decide(action: 'approve' | 'reject') {
    setBusy(action)
    setError(null)
    const res = await fetch('/api/admin/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ claim_id: claimId, action }),
    })
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? `Failed (${res.status})`)
    else router.refresh()
    setBusy(null)
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <button type="button" disabled={busy !== null} onClick={() => decide('approve')}
          className="bg-[#c08a3e] px-4 py-2 text-xs font-black uppercase tracking-[0.18em] text-[#140a08] disabled:opacity-50">
          {busy === 'approve' ? 'Approving…' : 'Approve'}
        </button>
        <button type="button" disabled={busy !== null} onClick={() => decide('reject')}
          className="border border-white/25 px-4 py-2 text-xs font-black uppercase tracking-[0.18em] text-[#f8f1e8]/80 disabled:opacity-50">
          {busy === 'reject' ? 'Rejecting…' : 'Reject'}
        </button>
      </div>
      {error && <p role="alert" className="max-w-xs text-right text-xs text-[#c98a7a]">{error}</p>}
    </div>
  )
}
