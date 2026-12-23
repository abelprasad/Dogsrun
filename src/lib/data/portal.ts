/**
 * Dashboard reads that RLS cannot express: a rescue's matches include urgent dogs and owners' names, and a shelter's
 * dogs include the interest rescues showed. These use the service role, which sees everything, so EVERY query here
 * is filtered by the signed-in organization's id. Pass `org.id` from requireAuthContext(), never request input.
 */
import { supabaseAdmin } from '@/lib/supabase-server'
import { PUBLIC_VISIBLE_STATUSES, type DogStatus } from '@/lib/dog-status'
import { isOpenAlert } from '@/lib/alert-status'

const ALERT_PAGE = 1000
const ID_CHUNK = 100

export interface RescueAlert {
  id: string
  dog_id: string
  rescue_id: string
  status: string
  sent_at: string
  dogs: {
    id: string
    name: string
    breed: string
    age_years: number | null
    sex: string | null
    photo_url: string | null
    status: string | null
    euthanasia_date: string | null
    organizations: { name: string | null; city: string | null; state: string | null } | null
  } | null
}

type PublicDog = Omit<NonNullable<RescueAlert['dogs']>, 'organizations'> & {
  owner_name: string | null
  owner_city: string | null
  owner_state: string | null
}

/**
 * A rescue's alerts, newest first, each with its dog. Dogs come from public_dogs, which applies the publish rule
 * the service role would otherwise skip: hidden, opted-out and unapproved listings drop out. An unanswered alert
 * also drops out once its dog is no longer available or urgent.
 */
export async function getRescueAlerts(rescueId: string): Promise<RescueAlert[]> {
  const alerts: Omit<RescueAlert, 'dogs'>[] = []
  for (let from = 0; ; ) {
    const { data, error } = await supabaseAdmin
      .from('alerts')
      .select('id, dog_id, rescue_id, status, sent_at')
      .eq('rescue_id', rescueId)
      .order('sent_at', { ascending: false, nullsFirst: false })
      .order('id')
      .range(from, from + ALERT_PAGE - 1)
    if (error) throw new Error(`Could not read alerts: ${error.message}`)
    if (!data || data.length === 0) break
    alerts.push(...data)
    from += data.length
  }

  const dogs = new Map<string, PublicDog>()
  for (let i = 0; i < alerts.length; i += ID_CHUNK) {
    const { data, error } = await supabaseAdmin
      .from('public_dogs')
      .select('id, name, breed, age_years, sex, photo_url, status, euthanasia_date, owner_name, owner_city, owner_state')
      .in('id', alerts.slice(i, i + ID_CHUNK).map((a) => a.dog_id))
    if (error) throw new Error(`Could not read matched dogs: ${error.message}`)
    for (const dog of (data ?? []) as PublicDog[]) dogs.set(dog.id, dog)
  }

  return alerts.flatMap((alert) => {
    const found = dogs.get(alert.dog_id)
    if (!found) return []
    if (isOpenAlert(alert.status) && !PUBLIC_VISIBLE_STATUSES.includes(found.status as DogStatus)) return []
    const { owner_name, owner_city, owner_state, ...dog } = found
    return [{ ...alert, dogs: { ...dog, organizations: { name: owner_name, city: owner_city, state: owner_state } } }]
  })
}

/** One page of a shelter's own dogs, newest first, with the alert statuses behind the "interested" count. */
export async function getShelterDogs(shelterId: string, from: number, to: number) {
  return supabaseAdmin
    .from('dogs')
    .select('*, alerts(status)', { count: 'exact' })
    .eq('shelter_id', shelterId)
    .order('created_at', { ascending: false })
    .range(from, to)
}
