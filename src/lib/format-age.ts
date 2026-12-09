export function formatAge(years: number | null | undefined, style: 'long' | 'short' = 'long'): string {
  if (years === null || years === undefined || !Number.isFinite(years) || years < 0) return '—'

  const months = Math.round(years * 12)
  if (months === 0) return 'Under 1 month'

  if (months < 12) {
    if (style === 'short') return `${months} mo`
    return `${months} ${months === 1 ? 'month' : 'months'}`
  }

  const wholeYears = Math.floor(months / 12)
  const remainingMonths = months % 12

  if (style === 'short') {
    return `${wholeYears}y${remainingMonths ? ` ${remainingMonths}m` : ''}`
  }

  const yearLabel = `${wholeYears} ${wholeYears === 1 ? 'year' : 'years'}`
  if (remainingMonths === 0) return yearLabel
  return `${yearLabel} ${remainingMonths} ${remainingMonths === 1 ? 'month' : 'months'}`
}
