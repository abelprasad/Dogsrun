import { describe, expect, it } from 'vitest'
import { STATES_REQUIRED_ERROR, allStatesWarning, validateCriteriaStates } from './criteria-validation'

describe('validateCriteriaStates', () => {
  it('rejects an empty states list (the old silent "every dog nationwide" save)', () => {
    expect(validateCriteriaStates({ states_served: [] })).toBe(STATES_REQUIRED_ERROR)
    expect(validateCriteriaStates({ states_served: [], all_states: false })).toBe(STATES_REQUIRED_ERROR)
  })

  it('accepts an empty list only as a deliberate all_states choice', () => {
    expect(validateCriteriaStates({ states_served: [], all_states: true })).toBeNull()
  })

  it('accepts one or more real states', () => {
    expect(validateCriteriaStates({ states_served: ['PA'] })).toBeNull()
    expect(validateCriteriaStates({ states_served: ['PA', 'NJ', 'DC'] })).toBeNull()
  })

  it('rejects states plus all_states, bad codes and wrong types', () => {
    expect(validateCriteriaStates({ states_served: ['PA'], all_states: true })).not.toBeNull()
    expect(validateCriteriaStates({ states_served: ['ZZ'] })).toBe('Invalid state code')
    expect(validateCriteriaStates({ states_served: undefined })).toBe('Invalid states value')
    expect(validateCriteriaStates({ states_served: null, all_states: true })).toBe('Invalid states value')
    expect(validateCriteriaStates({ states_served: [1] })).toBe('Invalid states value')
    expect(validateCriteriaStates({ states_served: [], all_states: 'true' })).toBe(STATES_REQUIRED_ERROR)
  })
})

describe('allStatesWarning', () => {
  it('says roughly how many alerts that means', () => {
    expect(allStatesWarning(1500)).toContain('about 1,500 dogs')
    expect(allStatesWarning(null)).toContain('every dog')
  })
})
