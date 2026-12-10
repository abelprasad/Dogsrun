import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// The layout reads the login session (next/headers) and renders the top bar; stub both so it renders outside a request.
vi.mock('@/components/top-bar', () => ({ default: () => null }))
vi.mock('@/lib/auth-context', () => ({ getAuthContext: async () => ({ user: null, org: null, isAdmin: false }) }))

import PrivacyPage from './(public)/privacy/page'
import TermsPage from './(public)/terms/page'
import NotFound from './not-found'
import PublicLayout from './(public)/layout'
import { ADMIN_EMAIL } from '@/lib/constants'

const render = (c: () => React.ReactNode) => renderToStaticMarkup(createElement(c as never))

describe('legal and 404 routes render', () => {
  it('privacy page has its heading and the real contact email', () => {
    const html = render(PrivacyPage)
    expect(html).toContain('Privacy Policy')
    expect(html).toContain(`mailto:${ADMIN_EMAIL}`)
  })

  it('terms page has its heading', () => {
    expect(render(TermsPage)).toContain('Terms of Use')
  })

  it('404 links home and to /dogs, inside the public footer', async () => {
    // NotFound wraps its content in the (async) PublicLayout; resolve the layout by hand, as Next does on the server.
    const notFound = NotFound() as React.ReactElement<{ children: React.ReactNode }>
    const html = renderToStaticMarkup(await PublicLayout({ children: notFound.props.children }))
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/dogs"')
    expect(html).toContain('href="/privacy"')
  })

  it('public footer links privacy and terms', async () => {
    const html = renderToStaticMarkup(await PublicLayout({ children: null }))
    expect(html).toContain('href="/privacy"')
    expect(html).toContain('href="/terms"')
  })
})
