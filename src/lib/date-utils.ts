// One parser for every date the UI shows or counts down to. `dogs.euthanasia_date` is a timestamptz, so the API
// returns a full ISO string ("2026-12-20T00:00:00+00:00"); the forms and older rows can hold a date-only
// "YYYY-MM-DD". Date-only strings are parsed as LOCAL midnight (`new Date('2026-10-10')` is UTC midnight, which is
// the evening before in US time zones and flips countdowns early). Anything with a time part is a real instant.
// Returns null for empty or unparseable input so callers cannot render NaN / "Invalid Date".
export function parseLocalDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  const date = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
