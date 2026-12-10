import ContactForm from './contact-form';
import { ADMIN_EMAIL } from '@/lib/constants'
import { ORG } from '@/lib/site-content'
import Section from '@/components/ui/section'
import Card from '@/components/ui/card'

// M-F10: server component for static hero + info rail; interactive form is a client island.
export default function ContactPage() {
  return (
    <div className="bg-cream text-ink">
      {/* ── HERO ── */}
      <Section tone="page" first>
        <div className="mb-6 flex items-center gap-3 text-[11px] font-black uppercase tracking-[0.3em] text-amber-text">
          <span className="animate-pulse-dot h-2.5 w-2.5 rounded-full bg-rust" />
          Get in touch
        </div>
        <h1 className="font-black uppercase leading-[0.82] tracking-tight">
          <span className="block text-[clamp(2.75rem,8vw,7rem)] text-green">Say it</span>
          <span className="block text-[clamp(2.75rem,8vw,7rem)] text-amber-text">fast.</span>
        </h1>
        <p className="mt-7 max-w-[65ch] text-lg font-medium leading-8 text-ink">
          Question, bug report, partnership, press — it lands in a human inbox.
          We reply as fast as we can.
        </p>
      </Section>

      {/* ── BODY ── */}
      <Section tone="band" label="Send a message">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Form (a card of its own) */}
          <div className="lg:col-span-2">
            <ContactForm />
          </div>

          {/* Info rail */}
          <aside className="lg:col-span-1">
            <Card padded={false} className="border-l-8 border-l-rust p-8 pt-12">
              <div className="space-y-8">
                <div>
                  <h3 className="mb-2 text-[11px] font-black uppercase tracking-[0.24em] text-amber-text">Email</h3>
                  <a href={`mailto:${ADMIN_EMAIL}`} className="break-all text-lg font-black text-link underline hover:text-ink-strong">
                    {ADMIN_EMAIL}
                  </a>
                </div>
                <div className="border-t-2 border-line pt-8">
                  <h3 className="mb-2 text-[11px] font-black uppercase tracking-[0.24em] text-amber-text">Phone</h3>
                  <a href={ORG.phoneHref} className="text-lg font-black text-link underline hover:text-ink-strong">
                    {ORG.phone}
                  </a>
                </div>
                <div className="border-t-2 border-line pt-8">
                  <h3 className="mb-2 text-[11px] font-black uppercase tracking-[0.24em] text-amber-text">Mailing address</h3>
                  <div className="text-sm leading-7 text-muted">
                    <p className="font-black text-ink-strong">{ORG.legalName}</p>
                    {ORG.addressLines.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </div>
                </div>
                <div className="border-t-2 border-line pt-6">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">
                    501(c)(3) nonprofit · EIN {ORG.ein}
                  </p>
                </div>
              </div>
            </Card>
          </aside>
        </div>
      </Section>
    </div>
  );
}
