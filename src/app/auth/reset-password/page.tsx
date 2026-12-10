'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import Button from '@/components/ui/button'
import { rescuePhoto } from '@/lib/site-content'
import AuthShell, {
  authInputClass,
  authLabelClass,
  authErrorClass,
} from '@/components/auth-shell'

const RESET_IMAGE = rescuePhoto(1600)

export default function ResetPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/update-password`,
    })
    if (error) { setError(error.message) } else { setSent(true) }
    setLoading(false)
  }

  if (sent) {
    return (
      <AuthShell
        image={RESET_IMAGE}
        imageAlt="Shelter dog resting"
        eyebrow="Reset link sent"
        headline={
          <>
            <span className="block text-cream">Check your</span>
            <span className="block text-amber">inbox.</span>
          </>
        }
        copy="Your reset link is on its way. Grab it, set a new password, and get back in the fight."
        urgentNote="Reset links expire — move fast"
      >
        <div className="border-2 border-ink bg-card p-10 text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center bg-amber">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-on-amber" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="font-semibold text-ink">Reset link sent to</p>
          <p className="mb-3 mt-1 font-bold text-amber-text break-all">{email}</p>
          <p className="mb-8 text-sm text-muted">
            Click the link in your email to set a new password.
          </p>
          <Button href="/auth/login" variant="link" className="text-xs font-bold uppercase tracking-[0.2em]">
            Back to Login
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      image={RESET_IMAGE}
      imageAlt="Shelter dog resting"
      eyebrow="Account recovery"
      headline={
        <>
          <span className="block text-cream">Locked out?</span>
          <span className="block text-amber">Don&apos;t wait.</span>
          <span className="text-outline block">Get back in.</span>
        </>
      }
      copy="Losing access shouldn't cost a dog its window. Send a reset link and be back matching in minutes."
    >
      <h2 className="text-3xl font-black uppercase tracking-tight text-ink sm:text-4xl">
        Reset password
      </h2>
      <p className="mt-2 text-sm text-muted">
        We&apos;ll send a secure reset link to your email.
      </p>

      {error && <div className={`${authErrorClass} mt-6`}>{error}</div>}

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div>
          <label htmlFor="reset-email" className={authLabelClass}>Email Address</label>
          <input
            id="reset-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@shelter.org"
            required
            className={authInputClass}
          />
        </div>
        <Button type="submit" disabled={loading || !email} className="w-full">
          {loading ? 'Sending...' : 'Send Reset Link'}
        </Button>
      </form>

      <p className="mt-10 border-t-2 border-line pt-6 text-center">
        <Link
          href="/auth/login"
          className="inline-flex min-h-11 items-center text-xs font-bold uppercase tracking-[0.2em] text-link underline underline-offset-4 transition hover:text-ink-strong"
        >
          Back to Login
        </Link>
      </p>
    </AuthShell>
  )
}
