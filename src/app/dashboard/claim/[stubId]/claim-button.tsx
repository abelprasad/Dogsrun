'use client'

import { useState } from 'react'

const MESSAGES: Record<string, string> = {
  pending: 'Request sent. An admin will review it.',
  disputed: 'Request sent. Another shelter also asked for this listing, so an admin will decide between you.',
  approved: 'This claim is approved. The dogs are in your account.',
}

export default function ClaimButton({ stubId, initialStatus }: { stubId: string; initialStatus: string | null }) {
  const [status, setStatus] = useState<string | null>(initialStatus)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function request() {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unclaimed_shelter_id: stubId }),
    })
    const body = await res.json().catch(() => ({}))
    if (res.ok) setStatus(body.status)
    else setError(body.error ?? `Failed (${res.status})`)
    setBusy(false)
  }

  if (status) return <p role="status" className="text-sm font-semibold text-[#13241d]">{MESSAGES[status] ?? status}</p>

  return (
    <div>
      <button type="button" onClick={request} disabled={busy}
        className="bg-[#c08a3e] px-6 py-3 text-sm font-bold uppercase tracking-widest text-[#13241d] disabled:opacity-50">
        {busy ? 'Sending…' : 'Request this claim'}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  )
}
