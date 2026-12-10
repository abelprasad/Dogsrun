'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/toaster';
import { reportError } from '@/lib/friendly-error';
import { useRouter } from 'next/navigation';
import BreedSelect from '@/components/breed-select';
import ColorPicker from '@/components/color-picker';
import StateMultiSelect from '@/components/state-multi-select';
import Button from '@/components/ui/button';
import { AGE_BANDS, SIZE_BANDS, bandOptions } from '@/lib/matching';
import { SPECIAL_NEEDS } from '@/lib/special-needs';
import { allStatesWarning, validateCriteriaStates } from '@/lib/criteria-validation';

interface RescueCriteria {
  id?: string;
  rescue_id?: string;
  breeds?: string[];
  colors?: string[];
  age_ranges?: string[];
  size_classes?: string[];
  sex_preference?: string;
  accepts_mixes?: boolean;
  states_served?: string[];
  is_active?: boolean;
  accepts_parvo?: boolean;
  accepts_tripod?: boolean;
  accepts_blind?: boolean;
  accepts_other?: boolean;
}

interface CriteriaFormProps {
  initialCriteria?: RescueCriteria;
  /** Listed available dogs nationwide, for the "All states" warning. */
  availableDogCount?: number | null;
}

const inputClass = "w-full border border-[#13241d]/20 bg-[#fffaf2] px-4 py-3 text-sm text-[#13241d] placeholder-[#5d6a64]/50 transition-all focus:border-[#c08a3e] focus:outline-none focus:ring-1 focus:ring-[#c08a3e]"
const labelClass = "mb-2 block text-xs font-bold uppercase tracking-[0.18em] text-[#5d6a64]"

const AGE_RANGES = bandOptions(AGE_BANDS, { one: 'yr', many: 'yrs' })
const SIZE_CLASSES = bandOptions(SIZE_BANDS, { one: 'lb', many: 'lbs', openBelow: true })

function toggleItem(arr: string[], val: string): string[] {
  return arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val]
}

export default function CriteriaForm({ initialCriteria, availableDogCount = null }: CriteriaFormProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(!initialCriteria);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const [breedInput, setBreedInput] = useState('');
  // A saved row with no states is an existing "all states" choice; a new form starts with nothing chosen.
  const [allStates, setAllStates] = useState(!!initialCriteria && !(initialCriteria.states_served?.length));
  const [statesError, setStatesError] = useState<string | null>(null);
  const [form, setForm] = useState({
    breeds: initialCriteria?.breeds || [] as string[],
    colors: initialCriteria?.colors || [] as string[],
    age_ranges: initialCriteria?.age_ranges || [] as string[],
    size_classes: initialCriteria?.size_classes || [] as string[],
    sex_preference: initialCriteria?.sex_preference || 'any',
    accepts_mixes: initialCriteria?.accepts_mixes ?? true,
    states_served: initialCriteria?.states_served || [] as string[],
    accepts_parvo: initialCriteria?.accepts_parvo ?? false,
    accepts_tripod: initialCriteria?.accepts_tripod ?? false,
    accepts_blind: initialCriteria?.accepts_blind ?? false,
    accepts_other: initialCriteria?.accepts_other ?? false,
  });

  function addBreed(breed: string) {
    const trimmed = breed.trim()
    if (trimmed && !form.breeds.includes(trimmed)) {
      setForm(f => ({ ...f, breeds: [...f.breeds, trimmed] }))
    }
    setBreedInput('')
  }

  function removeBreed(breed: string) {
    setForm(f => ({ ...f, breeds: f.breeds.filter(b => b !== breed) }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const error = validateCriteriaStates({ states_served: form.states_served, all_states: allStates });
    if (error) { setStatesError(error); return; }
    setStatesError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/criteria/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, all_states: allStates }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.fieldErrors?.states_served) setStatesError(data.fieldErrors.states_served);
        else toast.error(reportError(data.error, "Couldn't save criteria — try again."));
      } else { setIsEditing(false); router.refresh(); }
    } catch (err) {
      toast.error(reportError(err, "Couldn't save criteria — try again."));
    }
    setLoading(false);
  }

  // View mode
  if (!isEditing && initialCriteria) {
    const ageLabel = initialCriteria.age_ranges?.length
      ? initialCriteria.age_ranges.map(r => AGE_RANGES.find(a => a.value === r)?.label || r).join(', ')
      : 'All ages'
    const sizeLabel = initialCriteria.size_classes?.length
      ? initialCriteria.size_classes.map(s => SIZE_CLASSES.find(c => c.value === s)?.label || s).join(', ')
      : 'All sizes'

    return (
      <div className="border border-[#13241d]/10 bg-[#fff9ef]">
        <div className="flex items-center justify-between px-8 py-4 border-b border-[#13241d]/10">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-green-500" />
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#7a877f]">Active</span>
          </div>
          <Button variant="link" onClick={() => setIsEditing(true)} className="text-xs font-black uppercase tracking-[0.18em]">
            Edit Criteria
          </Button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-[#13241d]/10 md:grid-cols-4">
          {[
            { label: 'Breeds', value: initialCriteria.breeds?.join(', ') || 'All' },
            { label: 'Colors', value: initialCriteria.colors?.join(', ') || 'All' },
            { label: 'States', value: initialCriteria.states_served?.join(', ') || 'All states' },
            { label: 'Sex', value: initialCriteria.sex_preference || 'Any' },
            { label: 'Age Ranges', value: ageLabel },
            { label: 'Sizes', value: sizeLabel },
            { label: 'Mixes', value: initialCriteria.accepts_mixes ? 'Yes' : 'No' },
            {
              label: 'Special Needs',
              value: [
                initialCriteria.accepts_parvo && 'Parvo',
                initialCriteria.accepts_tripod && 'Tripod',
                initialCriteria.accepts_blind && 'Blind',
                initialCriteria.accepts_other && 'Other',
              ].filter(Boolean).join(', ') || 'None accepted (special-needs dogs are skipped)'
            },
          ].map(({ label, value }) => (
            <div key={label} className="p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7a877f]">{label}</p>
              <p className="mt-1 text-sm font-black text-[#13241d] capitalize leading-6">{value}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Edit mode
  return (
    <form onSubmit={handleSubmit} className="border border-[#13241d]/10 bg-[#fff9ef] p-8 space-y-8">

      {/* Breeds */}
      <div>
        <label htmlFor="criteria-breeds" className={labelClass}>Breeds <span className="normal-case font-normal tracking-normal text-[#5d6a64]/70">— leave empty to match all</span></label>
        <div className="flex gap-2 mb-3">
          <BreedSelect id="criteria-breeds" value={breedInput} onChange={setBreedInput} placeholder="Search or type a breed..." className="flex-1" />
          <button
            type="button"
            onClick={() => addBreed(breedInput)}
            disabled={!breedInput.trim()}
            className="bg-[#c08a3e] px-5 text-sm font-black uppercase tracking-[0.16em] text-[#1a2e1a] transition hover:bg-[#d4a050] disabled:opacity-40"
          >
            Add
          </button>
        </div>
        {form.breeds.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {form.breeds.map(breed => (
              <span key={breed} className="flex items-center gap-1 border border-[#13241d]/15 bg-[#f5f0e8] px-3 py-1.5 text-xs font-black text-[#13241d]">
                {breed}
                <button type="button" onClick={() => removeBreed(breed)} className="ml-1 text-[#5d6a64] hover:text-red-500">x</button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Colors */}
      <ColorPicker
        id="criteria-colors"
        selected={form.colors}
        onChange={colors => setForm(f => ({ ...f, colors }))}
        label="Colors — leave empty to accept all"
      />

      {/* Age Ranges */}
      <div>
        <label id="criteria-age-ranges-label" className={labelClass}>Age ranges <span className="normal-case font-normal tracking-normal text-[#5d6a64]/70">— leave empty to accept all ages</span></label>
        <div role="group" aria-labelledby="criteria-age-ranges-label" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {AGE_RANGES.map(({ value, label, sub }) => {
            const selected = form.age_ranges.includes(value)
            return (
              <button
                key={value}
                type="button"
                onClick={() => setForm(f => ({ ...f, age_ranges: toggleItem(f.age_ranges, value) }))}
                className={`flex flex-col items-center gap-0.5 border p-4 transition-all ${
                  selected
                    ? 'border-[#c08a3e] bg-[#c08a3e]/10 text-[#13241d]'
                    : 'border-[#13241d]/10 bg-[#f5f0e8] text-[#5d6a64] hover:border-[#c08a3e]/50'
                }`}
              >
                <span className="text-sm font-black text-[#13241d]">{label}</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#5d6a64]">{sub}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Size Classes */}
      <div>
        <label id="criteria-size-classes-label" className={labelClass}>Size classes <span className="normal-case font-normal tracking-normal text-[#5d6a64]/70">— leave empty to accept all sizes</span></label>
        <div role="group" aria-labelledby="criteria-size-classes-label" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SIZE_CLASSES.map(({ value, label, sub }) => {
            const selected = form.size_classes.includes(value)
            return (
              <button
                key={value}
                type="button"
                onClick={() => setForm(f => ({ ...f, size_classes: toggleItem(f.size_classes, value) }))}
                className={`flex flex-col items-center gap-0.5 border p-4 transition-all ${
                  selected
                    ? 'border-[#c08a3e] bg-[#c08a3e]/10 text-[#13241d]'
                    : 'border-[#13241d]/10 bg-[#f5f0e8] text-[#5d6a64] hover:border-[#c08a3e]/50'
                }`}
              >
                <span className="text-sm font-black text-[#13241d]">{label}</span>
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#5d6a64]">{sub}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Location + Sex */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <StateMultiSelect
            id="criteria-states-served"
            selected={form.states_served}
            onChange={states => { setForm({ ...form, states_served: states }); setStatesError(null) }}
            label="States served"
            disabled={allStates}
          />
          <label className="mt-3 flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={allStates}
              onChange={e => {
                setAllStates(e.target.checked)
                if (e.target.checked) setForm(f => ({ ...f, states_served: [] }))
                setStatesError(null)
              }}
              className="h-4 w-4 border-[#13241d]/20 text-[#c08a3e] focus:ring-[#c08a3e]"
            />
            <span className="text-sm font-black text-[#13241d]">All states</span>
          </label>
          {allStates && (
            <p role="status" className="mt-2 border border-[#c08a3e] bg-[#c08a3e]/10 p-3 text-xs font-bold text-[#13241d]">
              {allStatesWarning(availableDogCount)}
            </p>
          )}
          {statesError && <p role="alert" className="mt-2 text-xs font-bold text-red-600">{statesError}</p>}
        </div>
        <div>
          <label htmlFor="criteria-sex-preference" className={labelClass}>Sex preference</label>
          <select id="criteria-sex-preference" value={form.sex_preference} onChange={e => setForm({ ...form, sex_preference: e.target.value })} className={inputClass}>
            <option value="any">Any</option>
            <option value="male">Male only</option>
            <option value="female">Female only</option>
          </select>
        </div>
      </div>

      {/* Accepts mixes */}
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={form.accepts_mixes}
          onChange={e => setForm({ ...form, accepts_mixes: e.target.checked })}
          className="h-4 w-4 border-[#13241d]/20 text-[#c08a3e] focus:ring-[#c08a3e]"
        />
        <span className="text-sm font-black text-[#13241d]">Accept mixed breeds</span>
      </label>

      {/* Special needs */}
      <div>
        <label id="criteria-special-needs-label" className={labelClass}>Special needs we accept <span className="normal-case font-normal tracking-normal text-[#5d6a64]/70">— tick none to skip every special-needs dog</span></label>
        <div role="group" aria-labelledby="criteria-special-needs-label" className="grid grid-cols-2 gap-3">
          {SPECIAL_NEEDS.map(({ acceptsKey: key, label }) => (
            <label key={key} className={`flex cursor-pointer items-center gap-3 border p-4 transition-all ${form[key as keyof typeof form] ? 'border-[#c08a3e] bg-[#c08a3e]/10' : 'border-[#13241d]/10 bg-[#f5f0e8] hover:border-[#c08a3e]/50'}`}>
              <input
                type="checkbox"
                checked={form[key as keyof typeof form] as boolean}
                onChange={e => setForm({ ...form, [key]: e.target.checked })}
                className="h-4 w-4 border-[#13241d]/20 text-[#c08a3e] focus:ring-[#c08a3e]"
              />
              <span className="text-sm font-black text-[#13241d]">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 border-t border-[#13241d]/10 pt-6">
        <Button type="submit" disabled={loading} className="flex-1">
          {loading ? 'Saving...' : 'Save criteria'}
        </Button>
        {initialCriteria && (
          <Button variant="secondary" type="button" onClick={() => setIsEditing(false)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}