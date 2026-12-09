import { describe, expect, it } from 'vitest'
import { validateDogForm } from './dog-form'

const ok = { name: 'Buddy', breed: 'Beagle', state: 'PA', age_years: '', weight_lbs: '' }

describe('validateDogForm', () => {
  it('accepts name, breed and state', () => {
    expect(validateDogForm(ok)).toBeNull()
  })

  it('rejects an empty form on all three mandatory fields', () => {
    expect(Object.keys(validateDogForm({ ...ok, name: '', breed: '', state: '' })!)).toEqual(['name', 'breed', 'state'])
  })

  it('treats a whitespace-only name as empty', () => {
    expect(validateDogForm({ ...ok, name: '   \t' })).toHaveProperty('name')
  })

  it('still rejects negative age and weight', () => {
    expect(validateDogForm({ ...ok, age_years: '-1', weight_lbs: '-5' })).toEqual({
      age_years: 'Age cannot be negative',
      weight_lbs: 'Weight cannot be negative',
    })
  })
})
