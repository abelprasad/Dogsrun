'use client';

import { US_STATE_NAMES } from '@/lib/us-states';

export type UrgencyFilter = 'all' | 'urgent' | 'available';

interface BrowseFiltersProps {
  tab: string;
  currentState: string;
  currentUrgency: UrgencyFilter;
  currentQuery: string;
  /** State codes to offer (the ones that actually have listings). */
  states: string[];
  /** Owner filters that arrive through links ("View dogs"); kept when the form is submitted. */
  shelterId?: string | null;
  unclaimedShelterId?: string | null;
}

const PLACEHOLDER: Record<string, string> = {
  dogs: 'Search by name or breed',
  shelters: 'Search by shelter name or city',
  rescues: 'Search by rescue name or city',
};

const control =
  'h-12 w-full border-2 border-input-line bg-card px-3 text-base text-ink placeholder:text-hint';
const label = 'mb-1 block text-xs font-black uppercase tracking-[0.1em] text-muted';

// A plain GET form: it works without JavaScript. The client part only submits when a dropdown changes.
export default function BrowseFilters({
  tab, currentState, currentUrgency, currentQuery, states, shelterId, unclaimedShelterId,
}: BrowseFiltersProps) {
  const codes = Array.from(new Set([...states, ...(currentState ? [currentState] : [])]))
    .sort((a, b) => (US_STATE_NAMES[a] ?? a).localeCompare(US_STATE_NAMES[b] ?? b));

  return (
    <form
      action="/dogs"
      method="get"
      role="search"
      className={`grid grid-cols-1 items-end gap-3 ${
        tab === 'dogs' ? 'md:grid-cols-[1fr_14rem_12rem_auto]' : 'md:grid-cols-[1fr_14rem_auto]'
      }`}
    >
      <input type="hidden" name="tab" value={tab} />
      {shelterId && <input type="hidden" name="shelter_id" value={shelterId} />}
      {unclaimedShelterId && <input type="hidden" name="unclaimed_shelter_id" value={unclaimedShelterId} />}

      <div>
        <label htmlFor="browse-q" className={label}>Search</label>
        <input
          id="browse-q"
          type="search"
          name="q"
          defaultValue={currentQuery}
          placeholder={PLACEHOLDER[tab] ?? PLACEHOLDER.dogs}
          className={control}
        />
      </div>

      <div>
        <label htmlFor="browse-state" className={label}>State</label>
        <select
          id="browse-state"
          name="state"
          defaultValue={currentState}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className={control}
        >
          <option value="">All states</option>
          {codes.map((code) => (
            <option key={code} value={code}>{US_STATE_NAMES[code] ?? code}</option>
          ))}
        </select>
      </div>

      {tab === 'dogs' && (
        <div>
          <label htmlFor="browse-status" className={label}>Status</label>
          <select
            id="browse-status"
            name="urgency"
            defaultValue={currentUrgency === 'all' ? '' : currentUrgency}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className={control}
          >
            <option value="">All</option>
            <option value="urgent">Urgent</option>
            <option value="available">Available</option>
          </select>
        </div>
      )}

      <button
        type="submit"
        className="btn-shadow h-12 border-2 border-ink bg-green px-8 text-sm font-black uppercase tracking-[0.12em] text-white transition hover:brightness-110"
      >
        Search
      </button>
    </form>
  );
}
