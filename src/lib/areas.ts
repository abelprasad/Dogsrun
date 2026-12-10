import { NAV_LINKS } from './navigation'

// The three areas of the site and who may enter them. Pure: no auth or Next imports, so it is unit-tested.
export type Area = 'public' | 'dashboard' | 'admin'
export type OrgType = 'shelter' | 'rescue'

export interface AreaAccess {
  signedIn: boolean
  orgType: OrgType | null
  isAdmin: boolean
}

export interface AreaEntry { area: Area; label: string; href: string }
export interface BarLink { href: string; label: string; exact?: boolean }

export function dashboardHome(orgType: OrgType) {
  return orgType === 'rescue' ? '/dashboard/rescue' : '/dashboard'
}

/** Areas this visitor may enter, in switcher order. Signed-out visitors get only the public site (no switcher). */
export function visibleAreas({ signedIn, orgType, isAdmin }: AreaAccess): AreaEntry[] {
  const areas: AreaEntry[] = [{ area: 'public', label: 'Public site', href: '/' }]
  if (!signedIn) return areas
  if (orgType) areas.push({ area: 'dashboard', label: 'My dashboard', href: dashboardHome(orgType) })
  if (isAdmin) areas.push({ area: 'admin', label: 'Admin', href: '/admin' })
  return areas
}

export function areaFromPathname(pathname: string): Area {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin'
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) return 'dashboard'
  return 'public'
}

export function areaLinks(area: Area, orgType: OrgType | null): BarLink[] {
  if (area === 'admin') {
    return [
      { href: '/admin', label: 'Overview', exact: true },
      { href: '/admin/claims', label: 'Claims' },
      { href: '/admin/sources', label: 'Sources' },
    ]
  }
  if (area === 'dashboard') {
    return orgType === 'rescue'
      ? [
          { href: '/dashboard/rescue', label: 'Incoming Alerts' },
          { href: '/dashboard/criteria', label: 'Matching Criteria' },
        ]
      : [
          { href: '/dashboard', label: 'Dashboard', exact: true },
          { href: '/dashboard/dogs', label: 'My Dogs' },
          { href: '/dashboard/dogs/new', label: 'Add Dog' },
        ]
  }
  return NAV_LINKS.map(({ href, label }) => ({ href, label }))
}

export function isLinkActive(pathname: string, { href, exact }: BarLink) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
}
