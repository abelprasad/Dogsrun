'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase';
import { useToast } from '@/components/toaster';
import { reportError } from '@/lib/friendly-error';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import BreedSelect from '@/components/breed-select';
import ColorPicker from '@/components/color-picker';
import StateSelect from '@/components/state-select';
import { uploadDogPhoto } from '@/lib/upload-photo';
import { normalizedOptionalFields, validateDogForm, type DogFormErrors, type DogFormValues } from '@/lib/dog-form';
import { SPECIAL_NEEDS } from '@/lib/special-needs';
import { inputClass as inputCls, labelClass as labelCls } from '@/components/ui/field'

interface Dog {
  id: string;
  name: string;
  breed: string;
  mix: boolean;
  age_years: number | null;
  weight_lbs: number | null;
  sex: string;
  color: string[] | null;
  state: string | null;
  description: string;
  photo_url: string | null;
  status: string;
  parvo: boolean;
  tripod: boolean;
  blind: boolean;
  other_issues: boolean;
  other_issues_notes: string;
  intake_date: string | null;
  euthanasia_date: string | null;
  needs_rescue?: boolean | null;
  needs_rescue_note?: string | null;
  needs_rescue_by?: string | null;
}

const FIELD_IDS = { name: 'edit-dog-name', breed: 'edit-primary-breed', state: 'edit-state', age_years: 'edit-age-years', weight_lbs: 'edit-weight-lbs' } as const;

function RequiredMark() {
  return <span className="text-rust" aria-hidden="true">*</span>;
}

interface EditDogFormProps {
  dog: Dog;
}

export default function EditDogForm({ dog }: EditDogFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<DogFormErrors>({});
  const toast = useToast();
  // "Needs rescue" flag (plan decision 7): the only thing that triggers an instant alert for a synced dog.
  const [rescue, setRescue] = useState({
    needs_rescue: dog.needs_rescue ?? false,
    needs_rescue_note: dog.needs_rescue_note ?? '',
    needs_rescue_by: dog.needs_rescue_by ? dog.needs_rescue_by.split('T')[0] : '',
  });
  const [form, setForm] = useState<DogFormValues>({
    name: dog.name || '',
    breed: dog.breed || '',
    mix: dog.mix || false,
    age_years: dog.age_years?.toString() || '',
    weight_lbs: dog.weight_lbs?.toString() || '',
    sex: dog.sex || 'unknown',
    color: dog.color || [],
    state: dog.state || '',
    description: dog.description || '',
    parvo: dog.parvo || false,
    tripod: dog.tripod || false,
    blind: dog.blind || false,
    other_issues: dog.other_issues || false,
    other_issues_notes: dog.other_issues_notes || '',
    intake_date: dog.intake_date ? dog.intake_date.split('T')[0] : '',
    euthanasia_date: dog.euthanasia_date ? dog.euthanasia_date.split('T')[0] : '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationErrors = validateDogForm(form);
    if (validationErrors) {
      setFieldErrors(validationErrors);
      const first = (['name', 'breed', 'state', 'age_years', 'weight_lbs'] as const).find(k => validationErrors[k]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    setFieldErrors({});

    setLoading(true);

    const supabase = createClient();
    let photo_url = dog.photo_url;

    if (photo) {
      const { url, error: uploadError } = await uploadDogPhoto(supabase, photo);
      if (uploadError) {
        toast.error(reportError(uploadError, "Couldn't upload photo — try again."));
        setLoading(false);
        return;
      }
      photo_url = url;
    }

    const response = await fetch('/api/dogs/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dog_id: dog.id,
        ...form,
        ...normalizedOptionalFields(form),
        needs_rescue: rescue.needs_rescue,
        needs_rescue_note: rescue.needs_rescue ? rescue.needs_rescue_note || null : null,
        needs_rescue_by: rescue.needs_rescue ? rescue.needs_rescue_by || null : null,
        photo_url,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (data.fieldErrors) setFieldErrors(data.fieldErrors);
      toast.error(reportError(data.error ?? `update ${response.status}`, "Couldn't update dog — try again."));
    } else {
      // Newly flagged: send the instant alert now (the alerts route dedupes per rescue and enforces the rules).
      if (rescue.needs_rescue && !dog.needs_rescue) {
        const alertRes = await fetch('/api/alerts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dog_id: dog.id }),
        }).catch((alertError) => {
          console.error('Rescue alert request failed:', alertError);
          return null;
        });
        if (!alertRes?.ok) {
          toast.error('Dog saved, but rescue alerts failed to send — please retry from the dog page.');
        }
      }
      router.push('/dashboard/dogs');
      router.refresh();
    }
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-card border-2 border-ink p-8 space-y-8 shadow-none">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="edit-dog-name" className={labelCls}>Dog Name <RequiredMark /></label>
          <input id="edit-dog-name" type="text" placeholder="Buddy" value={form.name} required
            aria-invalid={fieldErrors.name ? true : undefined} aria-describedby={fieldErrors.name ? 'edit-dog-name-error' : undefined}
            onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setFieldErrors(f => ({ ...f, name: undefined })) }} className={inputCls} />
          {fieldErrors.name && <p id="edit-dog-name-error" role="alert" className="mt-1.5 text-xs font-bold text-rust">{fieldErrors.name}</p>}
        </div>
        <div>
          <label htmlFor="edit-primary-breed" className={labelCls}>Primary Breed <RequiredMark /></label>
          <BreedSelect id="edit-primary-breed" value={form.breed} onChange={val => { setForm(f => ({ ...f, breed: val })); setFieldErrors(f => ({ ...f, breed: undefined })) }} placeholder="Search or type breed..."
            required invalid={!!fieldErrors.breed} describedBy={fieldErrors.breed ? 'edit-primary-breed-error' : undefined} />
          {fieldErrors.breed && <p id="edit-primary-breed-error" role="alert" className="mt-1.5 text-xs font-bold text-rust">{fieldErrors.breed}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="edit-age-years" className={labelCls}>Age (years)</label>
          <input id="edit-age-years" type="number" placeholder="2" value={form.age_years} min="0" step="0.1"
            onChange={e => { setForm(f => ({ ...f, age_years: e.target.value })); setFieldErrors(f => ({ ...f, age_years: undefined })) }} className={inputCls} />
          {fieldErrors.age_years && <p className="mt-1.5 text-xs font-bold text-rust">{fieldErrors.age_years}</p>}
          <p className="mt-1.5 text-[10px] text-muted font-semibold">
            Use decimals for puppies — e.g. 0.5 for 6 months, 1.5 for 18 months
          </p>
        </div>
        <div>
          <label htmlFor="edit-weight-lbs" className={labelCls}>Weight (lbs)</label>
          <input id="edit-weight-lbs" type="number" placeholder="45" value={form.weight_lbs} min="0" step="1"
            onChange={e => { setForm(f => ({ ...f, weight_lbs: e.target.value })); setFieldErrors(f => ({ ...f, weight_lbs: undefined })) }} className={inputCls} />
          {fieldErrors.weight_lbs && <p className="mt-1.5 text-xs font-bold text-rust">{fieldErrors.weight_lbs}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="edit-sex" className={labelCls}>Sex</label>
          <select id="edit-sex" value={form.sex} onChange={e => setForm(f => ({ ...f, sex: e.target.value }))} className={inputCls}>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
        <div>
          <label htmlFor="edit-state" className={labelCls}>State <RequiredMark /></label>
          <StateSelect id="edit-state" value={form.state} onChange={val => { setForm(f => ({ ...f, state: val })); setFieldErrors(f => ({ ...f, state: undefined })) }}
            required invalid={!!fieldErrors.state} describedBy={fieldErrors.state ? 'edit-state-error' : undefined} />
          {fieldErrors.state && <p id="edit-state-error" role="alert" className="mt-1.5 text-xs font-bold text-rust">{fieldErrors.state}</p>}
        </div>
      </div>

      {/* Intake & Euthanasia dates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="edit-date-brought-to-shelter" className={labelCls}>Date Brought to Shelter</label>
          <input
            id="edit-date-brought-to-shelter"
            type="date"
            value={form.intake_date}
            onChange={e => setForm(f => ({ ...f, intake_date: e.target.value }))}
            className={inputCls}
          />
        </div>
        <div>
          <div className="space-y-1 mb-2">
            <label htmlFor="edit-euthanasia-date" className={`${labelCls} !mb-0`}>Euthanasia Date</label>
            <p className="text-xs text-muted">Sets the dog as at-risk and shows a countdown to rescues.</p>
          </div>
          <input
            id="edit-euthanasia-date"
            type="date"
            value={form.euthanasia_date}
            onChange={e => setForm(f => ({ ...f, euthanasia_date: e.target.value }))}
            className={form.euthanasia_date ? inputCls.replace('border-input-line', 'border-rust') : inputCls}
          />
          {form.euthanasia_date && (
            <button type="button" onClick={() => setForm(f => ({ ...f, euthanasia_date: '' }))}
              className="mt-1.5 text-xs font-semibold text-rust hover:text-rust transition-colors">
              Clear date
            </button>
          )}
        </div>
      </div>

      <ColorPicker id="edit-colors" selected={form.color} onChange={colors => setForm(f => ({ ...f, color: colors }))} label="Color(s)" />

      <div className="flex items-center gap-3 p-4 bg-cream">
        <input type="checkbox" id="mix" checked={form.mix}
          onChange={e => setForm(f => ({ ...f, mix: e.target.checked }))}
          className="w-4 h-4 border-line text-amber-text " />
        <label htmlFor="mix" className="text-xs uppercase tracking-[0.24em] font-bold text-ink cursor-pointer">This is a mixed breed dog</label>
      </div>

      <div>
        <label htmlFor="edit-description-medical-notes" className={labelCls}>Description & Medical Notes</label>
        <textarea id="edit-description-medical-notes" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="Any relevant info about behavior, medical needs, or urgency..."
          rows={4} className={inputCls + ' resize-none'} />
      </div>

      <div className="space-y-4">
        <h3 className={labelCls}>Special Needs</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SPECIAL_NEEDS.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-3 p-3 border border-line/40 bg-cream cursor-pointer hover:bg-card-alt transition-colors">
              <input type="checkbox" checked={form[key as keyof DogFormValues] as boolean}
                onChange={e => setForm(f => ({
                  ...f,
                  [key]: e.target.checked,
                  ...(key === 'other_issues' && !e.target.checked ? { other_issues_notes: '' } : {}),
                }))}
                className="w-4 h-4 border-line text-amber-text " />
              <span className="text-xs uppercase tracking-[0.24em] font-bold text-ink">{label}</span>
            </label>
          ))}
        </div>
        {form.other_issues && (
          <input type="text" placeholder="Describe the issue(s)..." value={form.other_issues_notes}
            onChange={e => setForm(f => ({ ...f, other_issues_notes: e.target.value }))} className={inputCls} />
        )}
      </div>

      <div className="space-y-4">
        <h3 className={labelCls}>Needs a rescue</h3>
        <label className="flex items-center gap-3 p-3 border border-line/40 bg-cream cursor-pointer hover:bg-card-alt transition-colors">
          <input type="checkbox" checked={rescue.needs_rescue}
            onChange={e => setRescue(r => ({ ...r, needs_rescue: e.target.checked }))}
            className="w-4 h-4 border-line text-amber-text " />
          <span className="text-xs uppercase tracking-[0.24em] font-bold text-ink">This dog needs a rescue (matching rescues get an instant alert)</span>
        </label>
        {rescue.needs_rescue && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input type="text" maxLength={500} placeholder="Why, in a sentence (optional)" value={rescue.needs_rescue_note}
              onChange={e => setRescue(r => ({ ...r, needs_rescue_note: e.target.value }))} className={inputCls} />
            <input type="date" aria-label="Needs a rescue by" value={rescue.needs_rescue_by}
              onChange={e => setRescue(r => ({ ...r, needs_rescue_by: e.target.value }))} className={inputCls} />
          </div>
        )}
      </div>

      <div className="space-y-4">
        <label htmlFor="edit-dog-photo" className={labelCls}>Dog Photo</label>
        {dog.photo_url && (
          <div className="relative w-32 h-32 overflow-hidden border-2 border-ink mb-4">
            <Image src={dog.photo_url} alt={dog.name} fill className="object-cover" unoptimized />
          </div>
        )}
        <div className="relative group">
          <input id="edit-dog-photo" type="file" accept="image/*" onChange={e => setPhoto(e.target.files?.[0] || null)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
          <div className="border-2 border-dashed border-line bg-cream p-8 text-center group-hover:bg-card-alt group-focus-within:outline-3 group-focus-within:outline-offset-2 group-focus-within:outline-focus transition-colors">
            {photo ? (
              <p className="text-ink font-bold text-sm">{photo.name}</p>
            ) : (
              <>
                <p className="text-ink font-bold text-sm">Click to upload new photo</p>
                <p className="text-xs text-muted mt-1 uppercase tracking-widest">PNG, JPG, or WEBP (Max 5MB)</p>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <button type="submit" disabled={loading}
          className="w-full bg-ink text-amber py-4 font-black text-xs uppercase tracking-[0.24em] hover:bg-ink-strong disabled:opacity-50 transition-colors">
          {loading ? 'Saving Changes...' : 'Save Changes'}
        </button>
        <Link href="/dashboard/dogs"
          className="flex min-h-11 items-center justify-center text-xs uppercase tracking-[0.24em] font-bold text-link underline underline-offset-4 hover:text-ink-strong transition-colors">
          Cancel
        </Link>
      </div>
    </form>
  );
}