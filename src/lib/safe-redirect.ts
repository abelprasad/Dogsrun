/**
 * Resolves a `next` query value to a URL on the same origin as `base`, or `fallback`.
 * Parses first and compares origins: a prefix check lets `/\evil.com` and `/<tab>/evil.com` through.
 * Returns a URL (not a path) because a parsed path can itself start with `//`.
 */
export function sameOriginUrl(raw: string | null, base: string, fallback: string): URL {
  if (raw?.startsWith('/')) {
    try {
      const url = new URL(raw, base)
      if (url.origin === new URL(base).origin) return url
    } catch {
      // unparseable: use the fallback
    }
  }
  return new URL(fallback, base)
}
