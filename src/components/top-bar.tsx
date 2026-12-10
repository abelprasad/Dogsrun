'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import SignOutButton from '@/components/sign-out-button'
import { areaFromPathname, areaLinks, isLinkActive, visibleAreas, type OrgType } from '@/lib/areas'

interface TopBarProps {
  signedIn: boolean
  orgType: OrgType | null
  isAdmin: boolean
  /** Org name, or the account email when there is no org. */
  identity: string | null
}

// Colours come from the --topbar-* tokens in globals.css (one set per [data-area]); no per-page colours here.
const ITEM = 'py-2.5 text-sm font-bold uppercase tracking-wider transition-colors'
const BUTTON = 'btn-shadow border-2 border-(--topbar-line) bg-(--topbar-accent) px-3 py-2 text-sm font-black uppercase tracking-wider text-on-amber transition hover:brightness-95 sm:px-4'

export default function TopBar({ signedIn, orgType, isAdmin, identity }: TopBarProps) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const area = areaFromPathname(pathname)
  const areas = visibleAreas({ signedIn, orgType, isAdmin })
  const multi = areas.length > 1
  const links = areaLinks(area, orgType)
  const needsRegistration = signedIn && !orgType && !isAdmin
  // Room for the switcher is tighter, so the inline bar starts at xl when it is shown.
  const inline = multi ? 'hidden xl:flex' : 'hidden md:flex'
  const burger = multi ? 'xl:hidden' : 'md:hidden'
  const close = () => setOpen(false)

  const switcher = (stacked: boolean) => (
    <div role="group" aria-label="Switch area" className={stacked ? 'flex flex-col gap-1' : 'flex items-center gap-1'}>
      {areas.map((a) => (
        <Link
          key={a.area}
          href={a.href}
          onClick={close}
          aria-current={a.area === area ? 'true' : undefined}
          className={`border-2 px-3 py-1.5 text-xs font-black uppercase tracking-wider transition-colors ${
            a.area === area
              ? 'border-(--topbar-accent) bg-(--topbar-accent) text-on-amber'
              : 'border-(--topbar-line) text-(--topbar-fg) hover:border-(--topbar-accent) hover:text-(--topbar-accent)'
          }`}
        >
          {a.label}
        </Link>
      ))}
    </div>
  )

  const linkClass = (active: boolean) =>
    `${ITEM} ${active ? 'text-(--topbar-accent) underline decoration-2 underline-offset-8' : 'text-(--topbar-fg) hover:text-(--topbar-accent)'}`

  return (
    <nav data-area={area} aria-label="Main" className="topbar sticky top-0 z-50 border-b-2 border-(--topbar-line) bg-(--topbar-bg)">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-4 xl:gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <Image src="/logo.png" alt="DOGSRUN logo" width={36} height={36} unoptimized />
            <div>
              <span className="block text-sm font-semibold tracking-wider text-cream">DOGSRUN</span>
              <span className="hidden whitespace-nowrap text-[10px] font-bold uppercase tracking-widest text-amber sm:block">Loyalty Repaid</span>
            </div>
          </Link>
          {multi && <div className={inline}>{switcher(false)}</div>}
          <div className={`${inline} items-center gap-5`}>
            {links.map((link) => (
              <Link key={link.href} href={link.href} aria-current={isLinkActive(pathname, link) ? 'page' : undefined} className={linkClass(isLinkActive(pathname, link))}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3 sm:gap-5">
          {!signedIn && (
            <>
              <Link href="/auth/login" className={`${ITEM} text-(--topbar-fg) hover:text-(--topbar-accent)`}>Login</Link>
              <Link href="/register" className={BUTTON}>Register</Link>
            </>
          )}
          {needsRegistration && <Link href="/register" className={BUTTON}>Register</Link>}
          {signedIn && (
            <div className={`${inline} items-center gap-4`}>
              {identity && <span className="max-w-48 truncate text-xs font-bold uppercase tracking-wider text-(--topbar-fg)">{identity}</span>}
              <SignOutButton className="py-2.5 text-xs font-bold uppercase tracking-widest text-(--topbar-fg) transition-colors hover:text-(--topbar-accent)" />
            </div>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="topbar-menu"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            className={`${burger} flex h-11 w-11 items-center justify-center text-(--topbar-fg) transition-colors hover:text-(--topbar-accent)`}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? (
                <>
                  <line x1="4" y1="4" x2="16" y2="16" />
                  <line x1="16" y1="4" x2="4" y2="16" />
                </>
              ) : (
                <>
                  <line x1="3" y1="6" x2="17" y2="6" />
                  <line x1="3" y1="10" x2="17" y2="10" />
                  <line x1="3" y1="14" x2="17" y2="14" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div id="topbar-menu" className={`${burger} flex max-h-[calc(100dvh-4rem)] flex-col gap-4 overflow-y-auto border-t border-(--topbar-line) px-4 py-4 sm:px-8`}>
          {multi && switcher(true)}
          <div className="flex flex-col">
            {links.map((link) => (
              <Link key={link.href} href={link.href} onClick={close} aria-current={isLinkActive(pathname, link) ? 'page' : undefined} className={`${linkClass(isLinkActive(pathname, link))} py-3`}>
                {link.label}
              </Link>
            ))}
          </div>
          {signedIn && (
            <div className="flex items-center justify-between gap-4 border-t border-(--topbar-line) pt-3">
              {identity && <span className="min-w-0 truncate text-xs font-bold uppercase tracking-wider text-(--topbar-fg)">{identity}</span>}
              <SignOutButton className="shrink-0 py-2.5 text-xs font-bold uppercase tracking-widest text-(--topbar-fg) transition-colors hover:text-(--topbar-accent)" />
            </div>
          )}
        </div>
      )}
    </nav>
  )
}
