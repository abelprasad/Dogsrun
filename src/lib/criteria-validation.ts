// Shared by the criteria form (browser) and /api/criteria/save (server).
// An empty states list used to save silently and mean "every dog in the country". Now it takes a
// deliberate choice: at least one state, or `all_states: true`. "All states" is still stored as an
// empty `states_served` (the matching code and digest already read it that way), so no schema change.

import { US_STATES } from './us-states'

export const STATES_REQUIRED_ERROR = 'Choose at least one state, or tick “All states” to get alerts for every state.'

export interface CriteriaStatesInput {
  states_served?: unknown
  all_states?: unknown
}

/** Error message, or null when the states choice is valid. */
export function validateCriteriaStates({ states_served, all_states }: CriteriaStatesInput): string | null {
  if (!Array.isArray(states_served) || states_served.some(s => typeof s !== 'string')) {
    return 'Invalid states value'
  }
  if (states_served.length === 0) return all_states === true ? null : STATES_REQUIRED_ERROR
  if (all_states === true) return 'Pick specific states or “All states”, not both.'
  if (states_served.some(s => !US_STATES.includes(s))) return 'Invalid state code'
  return null
}

/** Warning shown next to the "All states" box. `count` is the number of listed available dogs, or null if unknown. */
export function allStatesWarning(count: number | null): string {
  const n = count === null ? 'every dog' : `about ${count.toLocaleString('en-US')} dogs`
  return `You could get alerts for ${n} listed on DOGSRUN, in every state, plus new ones as they are added. Choose specific states to narrow this.`
}
