import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// The navbar reads the login session (next/headers); stub it so the layout renders outside a request.
vi.mock('@/components/navbar', () => ({ default: () => null }))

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

  it('404 links home and to /dogs, inside the public footer', () => {
    const html = render(NotFound)
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/dogs"')
    expect(html).toContain('href="/privacy"')
  })

  it('public footer links privacy and terms', () => {
    const html = renderToStaticMarkup(createElement(PublicLayout, null, null))
    expect(html).toContain('href="/privacy"')
    expect(html).toContain('href="/terms"')
  })
})
