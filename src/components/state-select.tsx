'use client'

import { US_STATES } from '@/lib/us-states'
import { inputClass } from '@/components/ui/field'

interface StateSelectProps {
  value: string
  onChange: (value: string) => void
  id?: string
  required?: boolean
  invalid?: boolean
  describedBy?: string
}

export default function StateSelect({ value, onChange, id, required, invalid, describedBy }: StateSelectProps) {
  return (
    <select
      id={id}
      required={required}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value}
      onChange={e => onChange(e.target.value)}
      className={invalid ? inputClass.replace('border-input-line', 'border-rust') : inputClass}
    >
      <option value="">State</option>
      {US_STATES.map(s => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  )
}
