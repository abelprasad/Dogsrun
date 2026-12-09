import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { supabaseAdmin } from '@/lib/supabase-server'
import { daysUntilEuthanasia, daysLeftLabel, isDogUrgent, lastCheckedLabel } from '@/lib/urgency'
import { PUBLIC_VISIBLE_STATUSES } from '@/lib/dog-status'
import { formatAge } from '@/lib/format-age'

export default async function PublicDogProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  // public_dogs applies the publish rule (not hidden; active non-test organization or approved unclaimed shelter)
  const { data: dog } = await supabaseAdmin
    .from('public_dogs')
    .select('*')
    .eq('id', id)
    .in('status', PUBLIC_VISIBLE_STATUSES)
    .single()

  if (!dog) notFound()

  const cleanDescription = dog.description
    ? dog.description.replace(/\[pgeo:[A-Z0-9]+\]\s*/g, '').trim() || null
    : null

  const locationLine = (dog.owner_city && dog.owner_state)
    ? `${dog.owner_city}, ${dog.owner_state}`
    : null
  const ownerLine = [dog.owner_name, locationLine].filter(Boolean).join(' — ')

  // Dogs listed from a shelter's public page carry attribution (plan decisions 8 and 10).
  const sourceUrl = typeof dog.source_url === 'string' && /^https?:\/\//i.test(dog.source_url) ? dog.source_url : null
  const lastChecked = lastCheckedLabel(dog.last_checked_at)

  const urgent = isDogUrgent(dog.status, dog.euthanasia_date)
  const daysLeft = daysUntilEuthanasia(dog.euthanasia_date)
  const windowDays = Math.max(14, daysLeft ?? 0)
  const timePct = daysLeft === null ? null : Math.max(2, Math.min(100, (daysLeft / windowDays) * 100))
  const euthDateLabel = dog.euthanasia_date
    ? new Date(dog.euthanasia_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : null

  const facts: [string, string][] = [
    ['Age', formatAge(dog.age_years)],
    ['Sex', dog.sex || '—'],
    ['Weight', dog.weight_lbs ? `${dog.weight_lbs} lbs` : '—'],
    ['Color', Array.isArray(dog.color) ? dog.color.join(', ') : (dog.color || '—')],
  ]

  return (
    <div className="bg-cream text-ink">
      {/* ── TOP: the photo first and largest, the name and the action beside / under it. Nothing sits on the photo. ── */}
      <header className="mx-auto max-w-7xl px-5 pb-10 pt-6 sm:px-10 lg:px-16">
        <Link
          href="/dogs"
          className="inline-flex min-h-11 items-center text-xs font-black uppercase tracking-[0.18em] text-link hover:underline"
        >
          ← All dogs
        </Link>

        <div className="mt-2 grid gap-6 lg:grid-cols-5 lg:gap-10">
          {/* Photo: whole dog visible (object-contain) on the card-alt background, no overlay, no filter. */}
          <div className="relative aspect-square overflow-hidden border-2 border-line bg-card-alt sm:aspect-[4/3] lg:col-span-3 lg:aspect-auto lg:h-[620px]">
            {dog.photo_url ? (
              <Image src={dog.photo_url} alt={dog.name} fill className="object-contain" unoptimized priority />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-muted">
                <span className="text-[8rem] font-black leading-none">{dog.name?.[0] || 'D'}</span>
                <span className="text-xs font-black uppercase tracking-[0.2em]">No photo yet</span>
              </div>
            )}
          </div>

          <div className="flex flex-col lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-amber px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-on-amber">
                {dog.status === 'available' || urgent ? 'Available' : String(dog.status).replace(/_/g, ' ')}
              </span>
              {urgent && (
                <span className="bg-rust px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-white">
                  {daysLeftLabel(daysLeft) || 'Urgent'}
                </span>
              )}
            </div>

            <h1 className="mt-4 break-words text-[clamp(2.5rem,5.5vw,4.5rem)] font-black uppercase leading-[0.92] tracking-tight text-ink-strong">
              {dog.name}
            </h1>
            <p className="mt-3 text-sm font-black uppercase tracking-[0.2em] text-amber-text">
              {dog.breed}{dog.mix ? ' mix' : ''}
              {dog.dogsrun_id && <span className="ml-2 text-muted">· {dog.dogsrun_id}</span>}
            </p>

            <p className="mt-4 text-lg font-bold text-ink">
              {formatAge(dog.age_years)} · <span className="capitalize">{dog.sex || '—'}</span>
              {dog.weight_lbs ? ` · ${dog.weight_lbs} lbs` : ''}
            </p>
            {ownerLine && <p className="mt-1 text-sm text-muted">{ownerLine}</p>}

            <Link
              href="/register?type=rescue"
              className="mt-6 flex min-h-14 w-full items-center justify-center border-2 border-amber-text bg-amber px-4 py-4 text-center text-sm font-black uppercase tracking-[0.16em] text-on-amber transition hover:brightness-95"
            >
              I&apos;m interested in {dog.name || 'this dog'}
            </Link>
            <p className="mt-3 text-sm leading-6 text-muted">
              {dog.listed_from_public_info
                ? 'Approved rescues can ask the shelter about this dog. A request does not hold or reserve it.'
                : 'Rescues respond in one click. Shelters see your interest instantly.'}
            </p>
          </div>
        </div>
      </header>

      {/* ── URGENCY TIMELINE ── */}
      {urgent && timePct !== null && (
        <section className="border-y-2 border-rust bg-card-alt py-8">
          <div className="mx-auto max-w-7xl px-5 sm:px-10 lg:px-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-rust">
                  <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
                  Time remaining
                </p>
                <p className="mt-2 text-[clamp(2rem,5vw,3.5rem)] font-black uppercase leading-none tracking-tight text-ink-strong">
                  {daysLeftLabel(daysLeft)}
                </p>
              </div>
              {euthDateLabel && (
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-muted">
                  Scheduled {euthDateLabel}
                </p>
              )}
            </div>
            <div className="mt-5 h-4 w-full overflow-hidden border-2 border-line bg-card">
              <div
                className={`h-full transition-all ${daysLeft !== null && daysLeft <= 3 ? 'bg-rust' : 'bg-amber'}`}
                style={{ width: `${timePct}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[10px] font-black uppercase tracking-[0.22em] text-muted">
              <span>Now</span>
              <span>{windowDays}-day window</span>
            </div>
          </div>
        </section>
      )}

      {/* ── STORY + FACTS ── */}
      <main className="mx-auto max-w-7xl px-5 py-12 sm:px-10 lg:px-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-text">The story</h2>
            {cleanDescription ? (
              <blockquote className="serif-pull mt-6 border-l-4 border-amber-text pl-6 text-[clamp(1.2rem,2.4vw,1.75rem)] leading-[1.5] text-ink">
                &ldquo;{cleanDescription}&rdquo;
              </blockquote>
            ) : (
              <p className="mt-6 text-lg leading-8 text-muted">
                {dog.listed_from_public_info
                  ? 'This listing has no description yet. The shelter’s own page may have more.'
                  : `The shelter hasn't written ${dog.name ? `${dog.name}'s` : 'this dog\'s'} story yet — but the clock is still ticking. Reach out to learn more.`}
              </p>
            )}

            <div className="mt-12 border-2 border-line bg-card p-7">
              <h2 className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-text">Listed by</h2>
              <p className="mt-3 text-2xl font-black text-ink-strong">{dog.owner_name || 'Shelter partner'}</p>
              {locationLine && <p className="mt-1 text-sm uppercase tracking-[0.18em] text-muted">{locationLine}</p>}
              {dog.listed_from_public_info && (
                <div className="mt-5 border-t-2 border-line pt-5 text-sm leading-6 text-muted">
                  <p>
                    Listed from public information on {dog.owner_name ? `${dog.owner_name}’s` : 'the shelter’s'} website
                    {lastChecked ? `, last checked ${lastChecked}` : ''}. DOGSRUN does not hold or reserve dogs, and details may have changed.
                  </p>
                  {sourceUrl && (
                    <p className="mt-2">
                      <a href={sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="font-bold text-link underline">
                        See this dog on the shelter&apos;s site →
                      </a>
                    </p>
                  )}
                  <p className="mt-2">
                    Is this your shelter?{' '}
                    <Link href={`/dashboard/claim/${dog.unclaimed_shelter_id}`} className="font-bold text-link underline">Claim this listing</Link>
                    {' '}(sign in as a shelter, or <Link href="/register?type=shelter" className="text-link underline">register first</Link>)
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <h2 className="text-[11px] font-black uppercase tracking-[0.3em] text-amber-text">The facts</h2>
            <dl className="mt-6 divide-y-2 divide-line border-y-2 border-line">
              {facts.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-6 py-4">
                  <dt className="text-xs font-black uppercase tracking-[0.24em] text-muted">{label}</dt>
                  <dd className="text-right text-xl font-black capitalize text-ink-strong">{value}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-6 py-4">
                <dt className="text-xs font-black uppercase tracking-[0.24em] text-muted">Status</dt>
                <dd className={`text-right text-xl font-black uppercase ${urgent ? 'text-rust' : 'text-amber-text'}`}>
                  {urgent ? 'Urgent' : dog.status}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </main>
    </div>
  )
}
