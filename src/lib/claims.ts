// Claim flow helpers (plan decision 6). Pure functions, no I/O.

export const OPEN_CLAIM_STATUSES = ['pending', 'disputed'] as const

/** "https://www.PhillyACCT.org/dogs" -> "phillyacct.org"; null when it is not a usable URL. */
export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const host = new URL(url.includes('://') ? url : `https://${url}`).hostname.toLowerCase()
    return host.replace(/^www\./, '') || null
  } catch {
    return null
  }
}

/**
 * Does the claimant's email domain match the shelter's website (same host or a subdomain of it)?
 * null = cannot tell (no website on record, or no usable email). A free-mail address never matches.
 */
export function claimDomainMatch(email: string | null | undefined, websiteUrl: string | null | undefined): boolean | null {
  const host = hostOf(websiteUrl)
  const domain = email?.split('@')[1]?.trim().toLowerCase()
  if (!host || !domain) return null
  return domain === host || domain.endsWith(`.${host}`)
}
