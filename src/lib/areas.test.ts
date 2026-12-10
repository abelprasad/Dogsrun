import { describe, expect, it } from 'vitest'
import { areaFromPathname, areaLinks, isLinkActive, visibleAreas } from './areas'

const keys = (a: Parameters<typeof visibleAreas>[0]) => visibleAreas(a).map((e) => e.area)

describe('visibleAreas', () => {
  it('signed out: public site only', () => {
    expect(keys({ signedIn: false, orgType: null, isAdmin: false })).toEqual(['public'])
  })
  it('signed out never gets dashboard or admin, even with stale flags', () => {
    expect(keys({ signedIn: false, orgType: 'shelter', isAdmin: true })).toEqual(['public'])
  })
  it('shelter and rescue: public + dashboard, never admin', () => {
    expect(keys({ signedIn: true, orgType: 'shelter', isAdmin: false })).toEqual(['public', 'dashboard'])
    expect(keys({ signedIn: true, orgType: 'rescue', isAdmin: false })).toEqual(['public', 'dashboard'])
  })
  it('signed in without an org or admin row: public only', () => {
    expect(keys({ signedIn: true, orgType: null, isAdmin: false })).toEqual(['public'])
  })
  it('admin without an org: public + admin, no dashboard', () => {
    expect(keys({ signedIn: true, orgType: null, isAdmin: true })).toEqual(['public', 'admin'])
  })
  it('admin with an org: all three', () => {
    expect(keys({ signedIn: true, orgType: 'rescue', isAdmin: true })).toEqual(['public', 'dashboard', 'admin'])
  })
  it('dashboard link depends on org type; the public link is always home', () => {
    const href = (orgType: 'shelter' | 'rescue', area: string) =>
      visibleAreas({ signedIn: true, orgType, isAdmin: false }).find((e) => e.area === area)?.href
    expect(href('shelter', 'dashboard')).toBe('/dashboard')
    expect(href('rescue', 'dashboard')).toBe('/dashboard/rescue')
    expect(href('rescue', 'public')).toBe('/')
  })
})

describe('areaFromPathname', () => {
  it('maps path prefixes to areas', () => {
    expect(areaFromPathname('/admin')).toBe('admin')
    expect(areaFromPathname('/admin/claims')).toBe('admin')
    expect(areaFromPathname('/dashboard/dogs/new')).toBe('dashboard')
    expect(areaFromPathname('/')).toBe('public')
    expect(areaFromPathname('/dogs')).toBe('public')
    expect(areaFromPathname('/administrators')).toBe('public')
  })
})

describe('links', () => {
  it('shelter and rescue dashboards get their own links', () => {
    expect(areaLinks('dashboard', 'rescue').map((l) => l.label)).toEqual(['Incoming Alerts', 'Matching Criteria'])
    expect(areaLinks('dashboard', 'shelter').map((l) => l.label)).toContain('My Dogs')
  })
  it('exact links do not stay active on child routes', () => {
    const overview = { href: '/admin', label: 'Overview', exact: true }
    expect(isLinkActive('/admin', overview)).toBe(true)
    expect(isLinkActive('/admin/claims', overview)).toBe(false)
    expect(isLinkActive('/admin/claims', { href: '/admin/claims', label: 'Claims' })).toBe(true)
  })
})
