import Image from "next/image";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-server";
import { daysUntilEuthanasia, daysLeftLabel } from "@/lib/urgency";
import UrgentTicker from "@/components/urgent-ticker";
import { heroPhoto, rescuePhoto, NETWORK_STATS } from "@/lib/site-content";
import { PUBLIC_VISIBLE_STATUSES } from "@/lib/dog-status";

const dogPhotos = {
  hero: heroPhoto(1400),
  rescue: rescuePhoto(1400),
};

const steps = [
  {
    n: "01",
    title: "Intake",
    copy: "Shelters publish the essential context: behavior notes, timeline, size, medical flags, and transfer constraints.",
  },
  {
    n: "02",
    title: "Match",
    copy: "DOGSRUN compares each case against active rescue criteria and highlights the organizations most likely to say yes.",
  },
  {
    n: "03",
    title: "Move",
    copy: "Rescues receive a focused alert with one-click response links so urgent dogs can get out faster.",
  },
];

const eyebrow = "text-[11px] font-black uppercase tracking-[0.3em] text-amber-text";
const h2 = "mt-4 text-[clamp(2.25rem,5vw,4rem)] font-black uppercase leading-[0.92] tracking-tight text-ink-strong";
const btnAmber =
  "inline-flex min-h-12 items-center justify-center border-2 border-amber-text bg-amber px-8 py-3 text-sm font-black uppercase tracking-[0.16em] text-on-amber transition hover:brightness-95";
const btnOutline =
  "inline-flex min-h-12 items-center justify-center gap-3 border-2 border-rust px-8 py-3 text-sm font-black uppercase tracking-[0.16em] text-rust transition hover:bg-rust hover:text-white";

export default async function Home() {
  // Dogs on the clock: urgent status or a scheduled euthanasia date, soonest first.
  const { data } = await supabaseAdmin
    .from("dogs")
    .select("id, name, breed, photo_url, status, euthanasia_date")
    .in("status", PUBLIC_VISIBLE_STATUSES)
    .not("euthanasia_date", "is", null)
    .order("euthanasia_date", { ascending: true })
    .limit(8);

  const onTheClock = (data || [])
    .map((d) => ({ ...d, daysLeft: daysUntilEuthanasia(d.euthanasia_date) }))
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));

  return (
    <div className="bg-cream text-ink">
      {/* ── HERO: text beside the photo, never on it ── */}
      <section className="px-5 py-12 sm:px-10 sm:py-16 lg:px-16">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
          <div>
            <div className={`mb-6 flex flex-wrap items-center gap-3 ${eyebrow}`}>
              <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
              Live shelter-to-rescue matching
              {onTheClock.length > 0 && (
                <span className="border-2 border-rust px-2 py-1 text-rust">
                  {onTheClock.length} on the clock
                </span>
              )}
            </div>

            <h1 className="font-black uppercase leading-[0.88] tracking-tight">
              <span className="block text-[clamp(3rem,8vw,7rem)] text-ink-strong">Every</span>
              <span className="block text-[clamp(3rem,8vw,7rem)] text-amber-text">second</span>
              <span className="block text-[clamp(3rem,8vw,7rem)] text-ink-strong">counts.</span>
            </h1>

            <p className="mt-7 max-w-xl text-lg font-medium leading-8 text-ink sm:text-xl">
              A fast, high-signal matching platform that gets urgent dogs in front
              of the right rescue partners — before the clock runs out.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className={btnAmber}>
                Start matching
              </Link>
              <Link href="/dogs?urgency=urgent" className={btnOutline}>
                <span className="animate-pulse-dot h-2 w-2 rounded-full bg-current" />
                Dogs on the clock
              </Link>
            </div>
          </div>

          <div className="relative aspect-[4/3] overflow-hidden border-2 border-line bg-card-alt lg:aspect-[4/5]">
            <Image
              src={dogPhotos.hero}
              alt="Golden retriever rescue dog looking upward"
              fill
              className="object-cover object-top"
              sizes="(min-width: 1024px) 45vw, 100vw"
              unoptimized
              priority
            />
          </div>
        </div>
      </section>

      {/* ── URGENCY TICKER ── */}
      <UrgentTicker
        dogs={onTheClock.map((d) => ({
          id: d.id,
          name: d.name,
          daysLeft: daysLeftLabel(d.daysLeft),
        }))}
      />

      {/* ── MISSION ── */}
      <section className="px-5 py-20 sm:px-10 sm:py-28 lg:px-16">
        <div className="mx-auto max-w-4xl">
          <p className={`flex items-center gap-3 ${eyebrow}`}><span className="tick-diamond" />The mission</p>
          <blockquote className="mt-8">
            <p className="serif-pull text-[clamp(1.6rem,3.8vw,2.9rem)] leading-[1.4] text-ink-strong">
              &ldquo;Thousands of healthy, adoptable dogs are euthanized every year
              &mdash; not for lack of love, but for lack of a fast enough handoff.&rdquo;
            </p>
            <footer className="mt-6 flex items-center gap-4">
              <span className="block h-0.5 w-16 bg-line" aria-hidden />
              <cite className="text-xs font-bold uppercase tracking-[0.24em] text-muted not-italic">
                Why DOGSRUN exists
              </cite>
            </footer>
          </blockquote>
          <div className="mt-10 flex flex-wrap gap-x-12 gap-y-6">
            {NETWORK_STATS.map(([big, small]) => (
              <div key={small}>
                <p className="text-5xl font-black tracking-tight text-amber-text">{big}</p>
                <p className="mt-1 text-xs font-bold uppercase tracking-[0.22em] text-muted">{small}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="border-t-2 border-line px-5 py-20 sm:px-10 sm:py-24 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className={eyebrow}>How it works</p>
              <h2 className={h2}>
                Built for the<br />handoff <span className="text-amber-text">moment.</span>
              </h2>
            </div>
            <p className="max-w-xs text-sm leading-7 text-muted">
              Three moves. No spreadsheets, no phone tag — just the dog, the
              details, and the rescue most likely to say yes.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step) => (
              <div key={step.n} className="relative overflow-hidden border-2 border-line bg-card p-8">
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-2 -top-4 select-none text-[7rem] font-black leading-none text-card-alt"
                >
                  {step.n}
                </span>
                <p className="relative text-sm font-black uppercase tracking-[0.3em] text-amber-text">Step {step.n}</p>
                <h3 className="relative mt-4 text-4xl font-black uppercase tracking-tight text-ink-strong">{step.title}</h3>
                <p className="relative mt-5 text-base leading-8 text-ink">{step.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ON THE CLOCK: featured urgent dogs ── */}
      {onTheClock.length > 0 && (
        <section className="border-t-2 border-line px-5 py-20 sm:px-10 sm:py-24 lg:px-16">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-rust">
                  <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
                  On the clock
                </p>
                <h2 className={h2}>
                  Running out<br />of <span className="text-rust">time.</span>
                </h2>
              </div>
              <Link
                href="/dogs?urgency=urgent"
                className="border-b-2 border-amber-text py-2 text-sm font-black uppercase tracking-[0.18em] text-amber-text transition hover:text-ink-strong"
              >
                See all urgent dogs →
              </Link>
            </div>

            <ul className="mt-12 grid gap-6 md:grid-cols-3">
              {onTheClock.slice(0, 3).map((dog) => (
                <li key={dog.id}>
                  <Link
                    href={`/dogs/${dog.id}`}
                    className="group flex h-full flex-col border-2 border-rust bg-card transition hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-card-alt">
                      {dog.photo_url ? (
                        <Image
                          src={dog.photo_url}
                          alt={dog.name || "Dog photo"}
                          fill
                          className="object-cover object-top"
                          unoptimized
                          sizes="(min-width: 768px) 33vw, 100vw"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-8xl font-black text-muted">
                          {dog.name?.[0] || "D"}
                        </div>
                      )}
                      <span className="absolute left-3 top-3 flex items-center gap-2 bg-rust px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-white">
                        {daysLeftLabel(dog.daysLeft) || "Urgent"}
                      </span>
                    </div>
                    <div className="px-4 pb-4 pt-3">
                      <h3 className="text-3xl font-black uppercase tracking-tight text-ink-strong">{dog.name}</h3>
                      <p className="mt-1 text-sm text-muted">{dog.breed}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ── SHELTER / RESCUE ── */}
      <section className="border-t-2 border-line px-5 py-20 sm:px-10 sm:py-24 lg:px-16">
        <div className="mx-auto max-w-7xl">
          <p className={`flex items-center gap-3 ${eyebrow}`}><span className="tick-diamond" />Pick your side</p>
          <h2 className="mt-4 max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] font-black uppercase leading-[0.92] tracking-tight text-ink-strong">
            Two doors. <span className="text-amber-text">Same mission.</span>
          </h2>
          <div className="mt-12 grid gap-6 lg:grid-cols-2 lg:gap-8">
            <div className="border-2 border-line bg-card p-8 sm:p-10">
              <p className={eyebrow}>For shelters</p>
              <h3 className="mt-5 text-[clamp(1.5rem,3vw,2.25rem)] font-black uppercase leading-[0.95] tracking-tight text-ink-strong">
                Publish the case once. Reach the rescues that fit.
              </h3>
              <p className="mt-5 max-w-md text-base leading-7 text-ink">
                List urgent dogs, capture the details rescues need, and see who has
                responded — without managing another spreadsheet.
              </p>
              <Link href="/register?type=shelter" className={`mt-8 ${btnAmber}`}>
                Register shelter
              </Link>
            </div>
            <div className="border-2 border-line bg-card p-8 sm:p-10">
              <p className="text-[11px] font-black uppercase tracking-[0.3em] text-rust">For rescues</p>
              <h3 className="mt-5 text-[clamp(1.5rem,3vw,2.25rem)] font-black uppercase leading-[0.95] tracking-tight text-ink-strong">
                Set your criteria. Get the dogs you can actually pull.
              </h3>
              <p className="mt-5 max-w-md text-base leading-7 text-ink">
                Define geography, breed focus, weight, age, and capacity once.
                Receive urgent alerts that respect your mission and your limits.
              </p>
              <Link href="/register?type=rescue" className={`mt-8 ${btnOutline}`}>
                Register rescue
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── CLOSING: photo beside the line, not under it ── */}
      <section className="border-t-2 border-line px-5 py-20 sm:px-10 sm:py-24 lg:px-16">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-[clamp(2.5rem,6vw,5.5rem)] font-black uppercase leading-[0.88] tracking-tight text-ink-strong">
              Every dog deserves <span className="text-amber-text">a second run.</span>
            </h2>
            <Link
              href="/dogs"
              className="mt-8 inline-flex min-h-12 items-center text-sm font-black uppercase tracking-[0.2em] text-link underline underline-offset-8 hover:text-ink-strong"
            >
              Meet the dogs →
            </Link>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden border-2 border-line bg-card-alt">
            <Image
              src={dogPhotos.rescue}
              alt="Expressive close-up portrait of a rescue dog"
              fill
              className="object-cover object-top"
              sizes="(min-width: 1024px) 45vw, 100vw"
              unoptimized
            />
          </div>
        </div>
      </section>
    </div>
  );
}
