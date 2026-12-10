// DRAFT, needs owner review. Plain-English privacy policy drafted from a standard nonprofit-website template.
// Abel decides on legal review before this is relied on. Facts below were checked against the code on 2026-12-10.
import type { Metadata } from "next";
import Link from "next/link";
import Section from "@/components/ui/section";
import Card from "@/components/ui/card";
import { ADMIN_EMAIL } from "@/lib/constants";
import { ORG } from "@/lib/site-content";

export const metadata: Metadata = { title: "Privacy Policy | DOGSRUN" };

const UPDATED = "December 10, 2026";

const SECTIONS: Array<{ heading: string; body: React.ReactNode[] }> = [
  {
    heading: "What we collect",
    body: [
      <>
        <strong>Account details.</strong> When a shelter or rescue registers we collect the organization name, city and
        state, a work email address, and a password (stored hashed by our login provider; we never see it).
      </>,
      <>
        <strong>Verification documents.</strong> We ask for a copy of your 501(c)(3) determination letter or other tax
        document. It is kept in a private storage area and used only to confirm you are a real organization.
      </>,
      <>
        <strong>Dog listings.</strong> Shelters enter dog profiles: name, breed, age, weight, photos, health notes, and
        a euthanasia date where one applies. Listings marked public appear on the site without a login.
      </>,
      <>
        <strong>Rescue responses.</strong> When a rescue answers an alert (for example &ldquo;Interested&rdquo;), we
        record that response against the dog and tell the shelter by email. We count these responses.
      </>,
      <>
        <strong>Messages.</strong> If you use the contact form, your name, email address and message are emailed to us.
        We do not store them in a database, though they stay in our inbox until we delete them.
      </>,
      <>
        <strong>Technical data.</strong> Our servers and hosting provider log standard request details such as IP
        address and browser type. We use the IP address to rate-limit forms. If the site hits an error, our error
        monitoring service may receive the error details and a short, text-masked recording of that visit.
      </>,
    ],
  },
  {
    heading: "Scraped public shelter listings",
    body: [
      <>
        Some dog listings come from public adoption pages that shelters already publish elsewhere. We copy only what is
        shown publicly (dog details and photos, plus a link back to the shelter&rsquo;s own listing) and show it
        as an unclaimed profile. We do not collect private information about adopters or staff this way. If you run a
        shelter and want your listings changed, claimed, or removed, email us at the address below and we will act on it
        promptly.
      </>,
    ],
  },
  {
    heading: "Who sees it",
    body: [
      <>Public dog listings are visible to anyone. Registered rescues see alert details for dogs that match their criteria.</>,
      <>
        When a rescue answers &ldquo;Interested&rdquo;, we email the shelter the rescue&rsquo;s name and contact email so
        the shelter can follow up. Rescues see the shelter&rsquo;s name and location on a listing, not its email address.
        DOGSRUN administrators can see every organization&rsquo;s contact email.
      </>,
      <>Verification documents are visible only to DOGSRUN administrators.</>,
      <>
        We use a small set of service providers to run the site: Supabase (database, file storage and login), Vercel
        (hosting), Resend (sending email), Upstash (rate limiting) and Sentry (error monitoring). They process data on
        our behalf. We do not sell your information and do not run advertising.
      </>,
    ],
  },
  {
    heading: "Cookies",
    body: [
      <>
        We set cookies only to keep you signed in: the login session cookie from our authentication provider. There are
        no advertising or analytics cookies. Visitors who never sign in get no login cookie from us. Our error
        monitoring tool may use your browser&rsquo;s temporary storage while recording an error report.
      </>,
    ],
  },
  {
    heading: "How long we keep it",
    body: [
      <>
        Account details, listings and responses are kept while your organization is active and for a reasonable period
        afterward so we can keep records of placements. Dogs that are removed from public view are usually hidden
        rather than erased. Verification documents are kept as long as we need them for our approval records. Contact emails stay in our
        inbox until we clear them. Ask us if you want something removed sooner.
      </>,
    ],
  },
  {
    heading: "Your choices and deletion requests",
    body: [
      <>
        You can ask us to see, correct or delete the information we hold about you or your organization, or to take
        down a listing, by emailing{" "}
        <a href={`mailto:${ADMIN_EMAIL}`} className="font-black text-link underline hover:text-ink-strong">{ADMIN_EMAIL}</a>.
        We will confirm who you are first, then act within a reasonable time. Some records may have to stay if the law
        requires it or if deleting them would harm other organizations&rsquo; placement history.
      </>,
    ],
  },
  {
    heading: "Security",
    body: [
      <>
        We use encrypted connections, access rules in the database, and private storage for documents. No system is
        perfectly secure, so please tell us at once if you think your account has been misused.
      </>,
    ],
  },
  {
    heading: "Children",
    body: [<>DOGSRUN is for organizations and is not directed at children under 13. We do not knowingly collect their information.</>],
  },
  {
    heading: "Changes",
    body: [<>If we change this policy we will update the date above. Material changes will be announced to registered organizations by email.</>],
  },
];

export default function PrivacyPage() {
  return (
    <div className="bg-cream text-ink">
      <Section tone="page" first label="Legal" heading="Privacy Policy" level={1}>
        <p className="max-w-[65ch] text-lg font-medium leading-8 text-ink">
          This explains what {ORG.legalName}{" "}(&ldquo;DOGSRUN&rdquo;, &ldquo;we&rdquo;) collects through dogsrun.org, why,
          and what you can do about it. Last updated {UPDATED}. See also our <Link href="/terms" className="font-black text-link underline hover:text-ink-strong">Terms of Use</Link>.
        </p>
      </Section>
      <Section tone="band">
        <div className="mx-auto max-w-3xl space-y-6">
          {SECTIONS.map((s) => (
            <Card key={s.heading}>
              <h2 className="mb-4 text-[11px] font-black uppercase tracking-[0.24em] text-amber-text">{s.heading}</h2>
              <div className="space-y-4 text-base leading-8 text-ink">
                {s.body.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
