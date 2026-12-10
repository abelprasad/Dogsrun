import { requireAuthContext } from '@/lib/auth-context'
import Image from 'next/image'
import { notFound, redirect } from 'next/navigation'
import StatusBadge from '@/components/status-badge'
import type { DogStatus } from '@/lib/dog-status'
import EuthanasiaCountdown from '@/components/euthanasia-countdown'
import { fetchDogWithShelter, rescueWasAlertedAboutDog } from '@/lib/data/dog-profile'
import { hasSpecialNeeds } from '@/lib/special-needs'
import { formatAge } from '@/lib/format-age'
import PageHeader from '@/components/ui/page-header'

interface Dog {
  id: string
  dogsrun_id: string | null
  name: string
  breed: string
  mix: boolean
  age_years: number | null
  weight_lbs: number
  sex: string
  color: string[] | null
  description: string
  photo_url: string
  status: string
  shelter_id: string
  euthanasia_date: string | null
  parvo: boolean
  tripod: boolean
  blind: boolean
  other_issues: boolean
  other_issues_notes: string
  organizations?: { id: string; name: string; email: string; city: string; state: string }
}

export default async function DogProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { org, isAdmin } = await requireAuthContext()


  const { data: dogData } = await fetchDogWithShelter(id)

  if (!dogData) notFound()
  const dog = dogData as unknown as Dog

  if (!org && !isAdmin) redirect('/dashboard')

  let canViewDog = isAdmin || (org?.type === 'shelter' && org.id === dog.shelter_id)

  if (!canViewDog && org?.type === 'rescue') {
    canViewDog = await rescueWasAlertedAboutDog(dog.id, org.id)
  }

  if (!canViewDog) notFound()

  const dogHasSpecialNeeds = hasSpecialNeeds(dog)

  return (
    <div className="min-h-screen">
      <PageHeader
        eyebrow={dog.dogsrun_id}
        title={dog.name}
        sub={`${dog.breed}${dog.mix ? ' mix' : ''}`}
        actions={<StatusBadge status={(dog.status as DogStatus) || 'available'} euthanasiaDate={dog.euthanasia_date} />}
      />

      <main className="max-w-7xl mx-auto py-8 px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-8">
            <div className="bg-card border-2 border-ink overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="aspect-square md:aspect-auto bg-card-alt border-r border-line/40 flex items-center justify-center relative overflow-hidden">
                  {dog.photo_url ? (
                    <Image src={dog.photo_url} alt={dog.name} fill className="object-cover" unoptimized />
                  ) : (
                    <div className="text-8xl font-[900] text-amber-text">{dog.name?.[0] || 'D'}</div>
                  )}
                </div>
                <div className="p-8 space-y-8">
                  <div className="grid grid-cols-2 gap-y-6 gap-x-8">
                    {[
                      { label: 'Age', value: formatAge(dog.age_years) },
                      { label: 'Sex', value: dog.sex || '—', capitalize: true },
                      { label: 'Weight', value: dog.weight_lbs ? `${dog.weight_lbs} lbs` : '—' },
                      { label: 'Color', value: dog.color?.length ? dog.color.join(', ') : '—', capitalize: true },
                    ].map(({ label, value, capitalize }) => (
                      <div key={label}>
                        <p className="text-[10px] font-bold text-muted uppercase tracking-widest mb-1">{label}</p>
                        <p className={`text-lg font-bold text-ink ${capitalize ? 'capitalize' : ''}`}>{value}</p>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h3 className="text-[10px] font-bold text-muted uppercase tracking-widest mb-2">Description / Notes</h3>
                    <p className="text-sm text-muted leading-relaxed italic">
                      &quot;{dog.description || 'No additional notes provided.'}&quot;
                    </p>
                    {dogHasSpecialNeeds && (
                      <div className="pt-6 border-t border-line/40 mt-6">
                        <h3 className="text-[10px] font-bold text-muted uppercase tracking-widest mb-3">Special Needs</h3>
                        <div className="flex flex-wrap gap-2">
                          {dog.parvo && <span className="px-2.5 py-1 bg-card-alt text-rust text-[10px] font-black uppercase tracking-wider rounded border border-rust">Parvo</span>}
                          {dog.tripod && <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-wider rounded border border-blue-100">Tripod / Amputee</span>}
                          {dog.blind && <span className="px-2.5 py-1 bg-purple-50 text-purple-700 text-[10px] font-black uppercase tracking-wider rounded border border-purple-100">Blind / Vision Impaired</span>}
                          {dog.other_issues && <span className="px-2.5 py-1 bg-card-alt text-ink text-[10px] font-black uppercase tracking-wider border border-line/40">Other Issues</span>}
                        </div>
                        {dog.other_issues && dog.other_issues_notes && (
                          <p className="text-xs text-muted mt-3 leading-relaxed italic">Note: {dog.other_issues_notes}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-6">
            {dog.euthanasia_date && <EuthanasiaCountdown euthanasiaDate={dog.euthanasia_date} />}
            <div className="bg-card p-6 border-2 border-ink">
              <h3 className="text-[10px] font-bold text-ink uppercase tracking-widest mb-4">Location</h3>
              <p className="font-bold text-ink mb-1">{dog.organizations?.name}</p>
              <p className="text-sm text-muted">{dog.organizations?.city}, {dog.organizations?.state}</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
