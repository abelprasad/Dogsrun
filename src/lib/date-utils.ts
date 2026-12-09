// One parser for every date the UI shows or counts down to. `dogs.euthanasia_date` is a timestamptz, so the API
// returns a full ISO string ("2026-12-20T00:00:00+00:00"); the forms and older rows can hold a date-only
// "YYYY-MM-DD". A calendar date the shelter typed is stored as midnight UTC, which is the evening before in US
// time zones, so both a date-only string and exactly-midnight-UTC are read as that calendar day in LOCAL time
// (`new Date('2026-10-10')` is UTC midnight and flips countdowns and labels a day early). Any other timestamp is a
// real instant. Returns null for empty or unparseable input so callers cannot render NaN / "Invalid Date".
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]00(?::?00)?)?)?$/

export function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const calendar = CALENDAR_DATE.exec(value.trim())
  const date = calendar ? new Date(Number(calendar[1]), Number(calendar[2]) - 1, Number(calendar[3])) : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
