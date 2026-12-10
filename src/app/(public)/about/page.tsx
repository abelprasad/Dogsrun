import Image from "next/image";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-server";
import { ORG } from "@/lib/site-content";
import { PUBLIC_VISIBLE_STATUSES } from "@/lib/dog-status";
import Section from "@/components/ui/section";
import Card from "@/components/ui/card";

const heroPhoto =
  "https://images.pexels.com/photos/1805164/pexels-photo-1805164.jpeg?auto=compress&cs=tinysrgb&w=1400";

const stripPhotos = [
  {
    src: "https://images.pexels.com/photos/1805164/pexels-photo-1805164.jpeg?auto=compress&cs=tinysrgb&w=800",
    alt: "Rescue puppy resting its head",
  },
  {
    src: "https://images.pexels.com/photos/2607544/pexels-photo-2607544.jpeg?auto=compress&cs=tinysrgb&w=800",
    alt: "Dog looking up at the camera",
  },
  {
    src: "https://images.pexels.com/photos/1108099/pexels-photo-1108099.jpeg?auto=compress&cs=tinysrgb&w=800",
    alt: "Two puppies playing together",
  },
];

const steps = [
  {
    n: "01",
    title: "Intake",
    copy: "Shelters publish the essential context: behavior notes, timeline, size, medical flags, and transfer constraints. One case, entered once, seen by every rescue that fits.",
  },
  {
    n: "02",
    title: "Match",
    copy: "DOGSRUN compares each case against active rescue criteria — breed, size, age, geography, capacity — and surfaces the organizations most likely to say yes.",
  },
  {
    n: "03",
    title: "Move",
    copy: "Rescues get a focused alert with one-click response links, and the shelter hears back fast. No spreadsheets, no phone tag — just the handoff, at speed.",
  },
];

const orgFacts: [string, string[]][] = [
  ["Organization", [ORG.legalName, "501(c)(3) Public Charity"]],
  ["Nonprofit ID", [`EIN ${ORG.ein}`]],
  ["Mailing Address", [...ORG.addressLines]],
  ["Phone", [ORG.phone]],
];

const tickerPhrases = ["Every second counts", "Shelter to rescue", "One click to respond"];

const eyebrow = "text-[11px] font-black uppercase tracking-[0.3em] text-amber-text";
const btnAmber =
  "btn-shadow inline-flex min-h-12 items-center justify-center border-2 border-amber-text bg-amber px-8 py-3 text-sm font-black uppercase tracking-[0.16em] text-on-amber transition hover:brightness-95";

export default async function AboutPage() {
  // Live count of dogs with a clock on them, for the hero badge + stats.
  const { count } = await supabaseAdmin
    .from("dogs")
    .select("id", { count: "exact", head: true })
    .in("status", PUBLIC_VISIBLE_STATUSES)
    .not("euthanasia_date", "is", null);

  const onTheClock = count ?? 0;

  return (
    <div className="bg-cream text-ink">
      {/* ── HERO: text beside the photo ── */}
      <Section tone="page" first>
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <div className={`mb-6 flex flex-wrap items-center gap-3 ${eyebrow}`}>
              <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
              Our mission
              {onTheClock > 0 && (
                <Link
                  href="/dogs?urgency=urgent"
                  className="border-2 border-rust px-2 py-1 text-rust transition hover:bg-rust hover:text-white"
                >
                  {onTheClock} on the clock right now
                </Link>
              )}
            </div>

            <h1 className="font-black uppercase leading-[0.9] tracking-tight">
              <span className="block text-[clamp(2.5rem,6.5vw,5.5rem)] text-green">Thousands die</span>
              <span className="block text-[clamp(2.5rem,6.5vw,5.5rem)] text-amber-text">waiting.</span>
              <span className="block text-[clamp(2.5rem,6.5vw,5.5rem)] text-green">We cut the wait.</span>
            </h1>

            <p className="mt-7 max-w-[65ch] text-lg font-medium leading-8 text-ink">
              DOGSRUN is the shelter-to-rescue handoff rebuilt for speed: real-time
              matching, one-click rescue response, and alerts that land before the
              clock runs out.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className={btnAmber}>
                Join the run
              </Link>
              <Link
                href="/dogs"
                className="inline-flex min-h-12 items-center justify-center border-2 border-ink px-8 py-3 text-sm font-black uppercase tracking-[0.16em] text-ink transition hover:bg-ink hover:text-cream"
              >
                Meet the dogs
              </Link>
            </div>
          </div>

          <div className="relative aspect-[4/3] overflow-hidden border-2 border-line bg-card-alt">
            <Image
              src={heroPhoto}
              alt="Rescue puppy looking up"
              fill
              className="object-cover object-center"
              sizes="(min-width: 1024px) 45vw, 100vw"
              unoptimized
              priority
            />
          </div>
        </div>
      </Section>

      {/* ── URGENCY MARQUEE ── */}
      <div className="relative overflow-hidden border-y-2 border-ink bg-rust py-3" aria-hidden>
        <div className="animate-marquee flex w-max items-center gap-10 pr-10">
          {[...tickerPhrases, ...tickerPhrases, ...tickerPhrases, ...tickerPhrases].map((p, i) => (
            <span
              key={i}
              className="flex shrink-0 items-center gap-10 whitespace-nowrap text-sm font-black uppercase tracking-[0.18em] text-white"
            >
              {p} <span>{'///'}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── MISSION ── */}
      <Section tone="band" label="Why we exist">
        <Card className="sm:p-10">
          <p className="max-w-5xl font-serif text-[clamp(1.6rem,4vw,3.25rem)] font-bold leading-[1.15] text-ink-strong">
            The dogs aren&apos;t the problem. <span className="text-amber-text">The handoff is.</span>{" "}
            Shelters are full, rescues are willing — and the gap between them is
            measured in days a dog doesn&apos;t have.
          </p>
        </Card>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <p className="max-w-[65ch] text-base leading-8 text-ink">
              At DOGSRUN, we bring dog shelters and rescue organizations together
              in one network. Shelters share detailed information about dogs in
              need; rescues receive timely notifications tailored to their
              adoption criteria. No more cases falling through the cracks of a
              shared inbox.
            </p>
          </Card>
          <Card>
            <p className="max-w-[65ch] text-base leading-8 text-ink">
              We are committed to improving the lives of shelter dogs by building
              the collaborative network that reduces overcrowding and gets more
              dogs into loving homes — faster than the clock allows for now.
            </p>
          </Card>
        </div>
        <div className="mt-6 grid gap-6 sm:grid-cols-3">
          {[
            [String(onTheClock), "dogs on the clock right now"],
            ["50+", "states in the network"],
            ["1-click", "rescue response"],
          ].map(([big, small]) => (
            <Card key={small} className="p-5 sm:p-6">
              <p className="text-4xl font-black tracking-tight text-amber-text sm:text-5xl">{big}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-[0.22em] text-muted">{small}</p>
            </Card>
          ))}
        </div>
      </Section>

      {/* ── HOW IT WORKS ── */}
      <Section
        tone="page"
        label="The playbook"
        heading={
          <>
            Three moves. Zero <span className="text-amber-text">dead time.</span>
          </>
        }
      >
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map((step) => (
            <Card as="li" key={step.n} className="relative overflow-hidden p-8">
              <span
                aria-hidden
                className="pointer-events-none absolute -right-2 -top-4 select-none text-[7rem] font-black leading-none text-card-alt"
              >
                {step.n}
              </span>
              <p className="relative text-sm font-black uppercase tracking-[0.3em] text-amber-text">Step {step.n}</p>
              <h3 className="relative mt-4 text-4xl font-black uppercase tracking-tight text-ink-strong">{step.title}</h3>
              <p className="relative mt-5 max-w-[65ch] text-base leading-8 text-ink">{step.copy}</p>
            </Card>
          ))}
        </ol>
      </Section>

      {/* ── PHOTO STRIP ── */}
      <Section tone="band" compact>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {stripPhotos.map((p, i) => (
            <div key={i} className="relative h-56 overflow-hidden border-2 border-line bg-card-alt sm:h-64">
              <Image src={p.src} alt={p.alt} fill className="object-cover" unoptimized sizes="(min-width: 768px) 33vw, 100vw" />
            </div>
          ))}
        </div>
      </Section>

      {/* ── NONPROFIT INFO ── */}
      <Section
        tone="page"
        label="The fine print"
        heading={
          <>
            Nonprofit. <span className="text-amber-text">For real.</span>
          </>
        }
      >
        <Card className="sm:p-10">
          <dl className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {orgFacts.map(([label, lines]) => (
              <div key={label}>
                <dt className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-muted">{label}</dt>
                <dd>
                  {lines.map((line, i) => (
                    <p key={i} className={`text-sm ${i === 0 ? "font-black text-ink-strong" : "text-muted"}`}>
                      {line}
                    </p>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </Section>

      {/* ── CLOSING CTA ── */}
      <Section tone="band" accent="rust" label="Pick your lane" heading={<>Ready to <span className="text-amber-text">move?</span></>}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/register?type=shelter" className={btnAmber}>
            Register shelter
          </Link>
          <Link
            href="/register?type=rescue"
            className="inline-flex min-h-12 items-center justify-center border-2 border-ink bg-rust px-8 py-3 text-sm font-black uppercase tracking-[0.16em] text-white transition hover:brightness-110"
          >
            Register rescue
          </Link>
        </div>
      </Section>
    </div>
  );
}
