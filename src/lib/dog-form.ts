// Shared by the new-dog and edit-dog forms: field shape, validation and the
// empty-string -> null normalization of optional fields.

export interface DogFormValues {
  name: string
  breed: string
  mix: boolean
  age_years: string
  weight_lbs: string
  sex: string
  color: string[]
  state: string
  description: string
  parvo: boolean
  tripod: boolean
  blind: boolean
  other_issues: boolean
  other_issues_notes: string
  intake_date: string
  euthanasia_date: string
}

export interface DogFormErrors {
  name?: string
  breed?: string
  state?: string
  age_years?: string
  weight_lbs?: string
}

/** Messages for the three mandatory fields (name, breed, state); shared by both forms and the server routes. */
export const REQUIRED_DOG_FIELD_ERRORS = {
  name: 'Enter the dog\u2019s name',
  breed: 'Choose or type a breed',
  state: 'Choose the state the dog is in',
} as const

/** Validation errors by field, or null when the form is valid. Used in the browser AND on the server. */
export function validateDogForm(
  form: Pick<DogFormValues, 'name' | 'breed' | 'state' | 'age_years' | 'weight_lbs'>,
): DogFormErrors | null {
  const errors: DogFormErrors = {}
  if (!form.name?.trim()) errors.name = REQUIRED_DOG_FIELD_ERRORS.name
  if (!form.breed?.trim()) errors.breed = REQUIRED_DOG_FIELD_ERRORS.breed
  if (!form.state?.trim()) errors.state = REQUIRED_DOG_FIELD_ERRORS.state
  if (form.age_years !== '' && parseFloat(form.age_years) < 0) errors.age_years = 'Age cannot be negative'
  if (form.weight_lbs !== '' && parseFloat(form.weight_lbs) < 0) errors.weight_lbs = 'Weight cannot be negative'
  return Object.keys(errors).length > 0 ? errors : null
}

/** Optional fields as the API/DB expect them: empty values become null. */
export function normalizedOptionalFields(form: DogFormValues) {
  return {
    color: form.color.length > 0 ? form.color : null,
    state: form.state.trim() || null,
    intake_date: form.intake_date || null,
    euthanasia_date: form.euthanasia_date || null,
  }
}
