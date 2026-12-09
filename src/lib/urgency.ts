// Shared urgency helpers. Dog statuses live in lib/dog-status.

export function daysUntilEuthanasia(euthanasiaDate: string | null | undefined): number | null {
  if (!euthanasiaDate) return null;
  return Math.ceil((new Date(euthanasiaDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function daysLeftLabel(days: number | null): string | null {
  if (days === null) return null;
  if (days <= 0) return 'Past due';
  return days === 1 ? '1 day left' : `${days} days left`;
}

/** True when a dog needs dramatic urgent treatment on cards and pages. */
export function isDogUrgent(status: string | null | undefined, euthanasiaDate: string | null | undefined): boolean {
  return status === 'urgent' || Boolean(euthanasiaDate);
}

/** "less than an hour ago" / "5 hours ago" / "3 days ago" for a last-checked timestamp; null when unknown. */
export function lastCheckedLabel(iso: string | null | undefined): string | null {
  if (!iso) return null
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)
  if (hours < 1) return 'less than an hour ago'
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  return `${Math.floor(hours / 24)} days ago`
}
