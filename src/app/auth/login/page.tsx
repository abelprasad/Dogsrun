'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import Button from '@/components/ui/button'
import { heroPhoto } from '@/lib/site-content'
import AuthShell, {
  authInputClass,
  authLabelClass,
  authErrorClass,
} from '@/components/auth-shell'

const LOGIN_IMAGE = heroPhoto(1600)

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'password' | 'magic'>('password')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()

    if (mode === 'password') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) {
        setError(error.message)
        setLoading(false)
        return
      }

      const { data: { user: signedInUser } } = await supabase.auth.getUser()
      const [{ data: admin }, { data: org }] = await Promise.all([
        supabase
          .from('admins')
          .select('id')
          .eq('email', signedInUser?.email)
          .maybeSingle(),
        supabase
          .from('organizations')
          .select('type')
          .eq('id', signedInUser?.id)
          .maybeSingle(),
      ])

      router.push(admin && !org ? '/admin' : org ? '/dashboard/welcome' : '/dashboard')
    } else {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      })
      if (error) {
        setError(error.message)
      } else {
        setSent(true)
      }
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <AuthShell
        image={LOGIN_IMAGE}
        imageAlt="Rescue dog looking up"
        eyebrow="Magic link sent"
        headline={
          <>
            <span className="block text-cream">Check your</span>
            <span className="block text-amber">inbox.</span>
          </>
        }
        copy="One click and you are back in the fight. The link expires soon, so don't let it sit."
        urgentNote="Links expire — move fast"
      >
        <div className="border-2 border-ink bg-card p-10 text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center bg-amber">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-on-amber" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="font-semibold text-ink">Magic link sent to</p>
          <p className="mb-3 mt-1 font-bold text-amber-text break-all">{email}</p>
          <p className="text-sm text-muted">Click the link in your email to sign in.</p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      image={LOGIN_IMAGE}
      imageAlt="Rescue dog looking up"
      eyebrow="Live shelter-to-rescue matching"
      headline={
        <>
          <span className="block text-cream">Back to</span>
          <span className="block text-amber">the rescue.</span>
          <span className="text-outline block">No time to waste.</span>
        </>
      }
      copy="Sign in to keep matching urgent dogs with the rescues that can save them. While you're away, the clock keeps ticking."
    >
      <h2 className="text-3xl font-black uppercase tracking-tight text-ink sm:text-4xl">
        Welcome back
      </h2>
      <p className="mt-2 text-sm text-muted">
        Sign in to your shelter or rescue account.
      </p>

      {error && <div role="alert" className={`${authErrorClass} mt-6`}>{error}</div>}

      <form onSubmit={handleLogin} className="mt-8 space-y-5">
        <div>
          <label htmlFor="login-email" className={authLabelClass}>Email Address</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@shelter.org"
            required
            className={authInputClass}
          />
        </div>

        {mode === 'password' && (
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className={`${authLabelClass} !mb-0`}>Password</label>
              <Button
                href="/auth/reset-password"
                variant="link"
                className="text-xs font-bold uppercase tracking-wider"
              >
                Forgot?
              </Button>
            </div>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className={authInputClass}
            />
          </div>
        )}

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? 'Signing in...' : mode === 'password' ? 'Sign In' : 'Send Magic Link'}
        </Button>
      </form>

      <div className="mt-6 text-center">
        <button
          onClick={() => { setMode(mode === 'password' ? 'magic' : 'password'); setError(null) }}
          className="inline-flex min-h-11 items-center text-xs font-bold uppercase tracking-[0.2em] text-link underline underline-offset-4 transition hover:text-ink-strong"
        >
          {mode === 'password' ? 'Use magic link instead' : 'Use password instead'}
        </button>
      </div>

      <p className="mt-10 border-t-2 border-line pt-6 text-center text-sm text-muted">
        New to DOGSRUN?{' '}
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center text-xs font-bold uppercase tracking-[0.2em] text-link underline underline-offset-4 transition hover:text-ink-strong"
        >
          Join the mission
        </Link>
      </p>
    </AuthShell>
  )
}
