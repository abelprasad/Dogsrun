'use client'

import { US_STATES } from '@/lib/us-states'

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
      className={`w-full border ${invalid ? 'border-red-600' : 'border-[#13241d]/20'} bg-[#fffaf2] px-4 py-2.5 focus:outline-none focus:border-[#c08a3e] focus:ring-1 focus:ring-[#c08a3e] text-[#13241d] transition-all text-sm`}
    >
      <option value="">State</option>
      {US_STATES.map(s => (
        <option key={s} value={s}>{s}</option>
      ))}
    </select>
  )
}
