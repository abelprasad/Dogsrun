/**
 * The hosted-database guard shared by every script that writes to (or reads for a sync check) the database.
 * A non-local database is refused unless DOGSRUN_ALLOW_HOSTED_SYNC=yes-abel-approved (a production decision).
 */
export const HOSTED_APPROVAL = 'yes-abel-approved'

export function isLocalUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    return (u.protocol === 'http:' || u.protocol === 'https:') && ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(u.hostname) && !u.username && !u.password
  } catch {
    return false
  }
}

/** null when the database may be used, else the refusal message. */
export function hostedRefusal(url: string, env: Record<string, string | undefined>): string | null {
  if (isLocalUrl(url) || env.DOGSRUN_ALLOW_HOSTED_SYNC === HOSTED_APPROVAL) return null
  return "REFUSED: the database is not local. A hosted sync needs Abel's explicit yes (set DOGSRUN_ALLOW_HOSTED_SYNC)."
}
