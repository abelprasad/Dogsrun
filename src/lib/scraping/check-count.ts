/**
 * "Scrape count equals site count" self-check. Pure: the caller passes the
 * number of dogs it scraped and the number the source says it has (from
 * ShelterAdapter.reportedTotal(), null when the source exposes none).
 */
export type CountCheck =
  | { ok: true; scraped: number; reported: number | null }
  | { ok: false; scraped: number; reported: number; difference: number; message: string }

export function checkCount(scraped: number, reported: number | null): CountCheck {
  // Nothing to compare against is not a failure.
  if (reported === null) return { ok: true, scraped, reported }
  if (scraped === reported) return { ok: true, scraped, reported }
  const difference = scraped - reported
  const word = difference < 0 ? 'fewer' : 'more'
  return {
    ok: false,
    scraped,
    reported,
    difference,
    message: `scraped ${scraped} dogs but the source reports ${reported} (${Math.abs(difference)} ${word} than reported)`,
  }
}
